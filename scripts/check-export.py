#!/usr/bin/env python3
"""Check a Next.js static export (run from the repo root after bun run build)."""

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote, urljoin, urlsplit

ORIGIN = "https://export.invalid"
PUBLIC_ORIGIN = "https://www.policyengine.org"
VERCEL_INSIGHTS = "/_vercel/insights/script.js"
CSS_STRING = r"""(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')"""
CSS_TOKEN = re.compile(
    rf"""(?<![\w-])url\(\s*({CSS_STRING}|(?:\\.|[^\s"'()\\])*)\s*\)"""
    rf"""|@import(?:\s|/\*.*?\*/)+({CSS_STRING})|/\*.*?\*/|{CSS_STRING}""",
    re.I | re.S,
)
ROUTE_PARAM = re.compile(r":(\w+)(\*)?")


def css_escape(match):
    if not match[1]:
        return "" if match[2] in "\r\n\f" else match[2]
    codepoint = int(match[1], 16)
    if codepoint == 0 or codepoint > 0x10FFFF or 0xD800 <= codepoint <= 0xDFFF:
        return "\ufffd"
    return chr(codepoint)


def css_urls(css):
    for match in CSS_TOKEN.finditer(css):
        value = match[1] if match[1] is not None else match[2]
        if value is not None:
            if value.startswith(('"', "'")):
                value = value[1:-1]
            yield re.sub(r"\\(?:([0-9a-fA-F]{1,6})\s?|(\r\n|.))", css_escape, value, flags=re.S)


def srcset_urls(srcset):
    # Commas can be part of a URL (e.g. data: URLs) or a descriptor.
    while (srcset := srcset.lstrip(" ,\t\n\r\f")):
        url = re.match(r"\S+", srcset)[0]
        yield url.rstrip(",")
        srcset = srcset[len(url):]
        if not url.endswith(","):
            descriptors = re.match(r"(?:\([^)]*(?:\)|$)|[^,(])*", srcset)[0]
            srcset = srcset[len(descriptors) + 1:]


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.ids = Counter()
        self.refs = set()
        self.canonicals = []
        self.base = None
        self.refresh = None
        self.in_style = False
        self.feed(html)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if attrs.get("id"):
            self.ids[attrs["id"]] += 1
        if tag == "base" and self.base is None:
            self.base = attrs.get("href")
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonicals.append(attrs.get("href"))
        if tag == "meta" and attrs.get("property") == "og:url" and attrs.get("content"):
            self.refs.add(("meta[og:url]", attrs["content"]))
        if tag == "meta" and attrs.get("http-equiv", "").lower() == "refresh":
            if match := re.fullmatch(r"\s*(\d+)\s*;\s*url\s*=(.*)", attrs.get("content", ""), re.I):
                target = match[2].strip().strip("'\x22")
                self.refs.add(("meta[refresh]", target))
                if int(match[1]) == 0:
                    self.refresh = target
        self.in_style |= tag == "style"
        for name in ("href", "xlink:href", "src", "srcset", "imagesrcset", "style"):
            if attrs.get(name) is None:
                continue
            value = attrs[name]
            if name.endswith("srcset"):
                urls = srcset_urls(value)
            elif name == "style":
                urls = css_urls(value)
            else:
                urls = (value,)
            self.refs.update((f"{tag}[{name}]", url) for url in urls)

    def handle_endtag(self, tag):
        if tag == "style":
            self.in_style = False

    def handle_data(self, data):
        if self.in_style:
            self.refs.update(("style CSS", url) for url in css_urls(data))


def route_rule(rule):
    parts = []
    for segment in rule["source"].split("/")[1:]:
        match = ROUTE_PARAM.fullmatch(segment)
        if match and match[2]:
            parts.append(rf"(?:/(?P<{match[1]}>.*))?")
        elif match:
            parts.append(rf"/(?P<{match[1]}>[^/]+)")
        else:
            parts.append("/" + re.escape(segment))
    return re.compile("".join(parts)), rule["destination"]


def resolve(path, redirects, rewrites):
    seen = set()
    while path not in seen:
        seen.add(path)
        for pattern, destination in redirects + rewrites:
            if match := pattern.fullmatch(path):
                path = ROUTE_PARAM.sub(lambda m: match[m[1]] or "", destination)
                break
        else:
            return path
    raise ValueError(f"routing loop at {path}")


def export_file(out, path):
    # Vercel's default trailingSlash setting serves both directory URL forms.
    path = unquote(path).lstrip("/")
    candidates = (out / path, out / path / "index.html")
    return next((file for file in candidates
                 if file.is_file() and file.resolve().is_relative_to(out)), None)


def head_response(url):
    result = subprocess.run(
        ["curl", "--disable", "--globoff", "--head", "--location", "--silent", "--show-error",
         "--suppress-connect-headers", "--proto", "=http,https", "--proto-redir", "=http,https",
         "--max-time", "10", "--write-out", "%{content_type}\n", "--", url],
        capture_output=True, text=True,
    )
    statuses = re.findall(r"^HTTP/\S+ (\d{3})", result.stdout, re.M)
    if result.returncode and statuses:
        statuses.append("unchecked (incomplete HTTP response chain)")
    content_type = result.stdout.splitlines()[-1].partition(";")[0].strip().lower() if result.stdout else ""
    return " → ".join(statuses) or "unchecked (no HTTP response)", content_type


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("out"))
    parser.add_argument("--config", type=Path, default=Path("vercel.json"))
    parser.add_argument("--external", action="store_true", help="send HEAD requests")
    parser.add_argument("--vercel-origin", help="require Insights on every docs page and verify the hosted script")
    parser.add_argument("urls", nargs="*", help="additional paths to check after hydration")
    args = parser.parse_args()
    if args.vercel_origin:
        origin = urlsplit(args.vercel_origin)
        if (origin.scheme not in {"http", "https"} or not origin.hostname
                or origin.username is not None or origin.path not in {"", "/"}
                or origin.query or origin.fragment):
            parser.error("--vercel-origin must be an HTTP(S) origin without credentials")
    out = args.out.resolve()
    config = json.loads(args.config.read_text())
    redirects, rewrites = ([route_rule(rule) for rule in config.get(key, [])]
                           for key in ("redirects", "rewrites"))
    # Read the self-contained country definitions as an explicit ES module.
    country_source = Path("src/utils/countryDocs.js").read_text()
    countries = json.loads(subprocess.check_output(
        ["node", "--input-type=module"],
        input=country_source + "\nconsole.log(JSON.stringify(SUPPORTED_COUNTRY_IDS));",
        text=True,
    ))
    expected_canonicals = {
        out / country / suffix / "index.html": f"{PUBLIC_ORIGIN}/{country}/{canonical_suffix}"
        for country in countries
        for suffix, canonical_suffix in (
            ("", "api"), ("api", "api"), ("api/terms", "api/terms"), ("python", "python")
        )
    }
    expected = {out / "index.html", *expected_canonicals}
    expected_refreshes = {out / country / "index.html": f"/{country}/api/" for country in countries}
    pages = {file: Page(file.read_text()) for file in sorted(out.rglob("*.html"))}
    problems = {f"Missing page: {file.relative_to(out)}" for file in expected - pages.keys()}
    public_docs_paths = {(country, route) for country in countries for route in ("api", "python")}
    network_urls, unchecked_schemes = {}, set()
    insights_refs = set()
    fragments = 0
    checked_styles = set()

    def check(source, base, location, url):
        nonlocal fragments
        target = urljoin(base, url.strip())
        parsed = urlsplit(target)
        if parsed.scheme not in {"https", "http"}:
            if parsed.scheme not in {"data", "blob"}:
                unchecked_schemes.add(target)
            return
        origin = f"{parsed.scheme}://{parsed.netloc.lower()}"
        if origin != ORIGIN:
            path_prefix = tuple(unquote(parsed.path).strip("/").split("/")[:2])
            public_docs = origin == PUBLIC_ORIGIN and (
                path_prefix in public_docs_paths
                or path_prefix == ("_zones", "household-api-docs")
            )
            network_urls[target] = "Public docs" if public_docs else "External"
            if not public_docs:
                return
        if (args.vercel_origin and origin == ORIGIN and parsed.path == VERCEL_INSIGHTS
                and location == "script[src]"):
            insights_refs.add(source)
            return
        path = resolve(parsed.path, redirects, rewrites)
        file = export_file(out, path)
        label = f"{source} {location} {url}"
        if file is None:
            problems.add(f"Missing target: {label} → {path}")
        elif parsed.fragment and file in pages:
            fragments += 1
            if unquote(parsed.fragment) not in pages[file].ids:
                problems.add(f"Missing fragment: {label} → {file.relative_to(out)}")
        if file and file.suffix == ".css" and (source, target) not in checked_styles:
            checked_styles.add((source, target))
            for css_url in css_urls(file.read_text()):
                css_base = base if css_url.startswith("#") else target
                check(source, css_base, f"{parsed.path} CSS", css_url)

    for file, page in pages.items():
        name = file.relative_to(out).as_posix()
        path = "/" + name.removesuffix("index.html")
        page_url = ORIGIN + path
        base = urljoin(page_url, page.base or "")
        found_canonicals = ", ".join(str(value) for value in page.canonicals) or "none"
        print(f"Page {path} ({'expected' if file in expected else 'extra'}), "
              f"canonical {found_canonicals}")
        if (canonical := expected_canonicals.get(file)) and page.canonicals != [canonical]:
            problems.add(f"Invalid canonical: {path} expected {canonical}, found {found_canonicals}")
        if (refresh := expected_refreshes.get(file)) and page.refresh != refresh:
            problems.add(f"Invalid refresh: {path} expected immediate redirect to {refresh}")
        for identifier, count in page.ids.items():
            if count > 1:
                problems.add(f"Duplicate id: {path} #{identifier} ({count} times)")
        for location, url in sorted(page.refs):
            check(path, page_url if location == "base[href]" else base, location, url)
        if args.vercel_origin and file in expected and path not in insights_refs:
            problems.add(f"Missing Vercel Insights script reference: {path}")

    for url in args.urls:
        check("Extra probe", ORIGIN, "URL", url)
    if insights_refs:
        url = urljoin(args.vercel_origin, VERCEL_INSIGHTS)
        status, content_type = head_response(url)
        print(f"Vercel Web Analytics {url} — {status} ({content_type or 'unknown content type'})")
        if not re.search(r"(?:^| → )200$", status) or content_type not in {
            "application/javascript", "text/javascript"
        }:
            problems.update(f"Invalid hosted script: {path} → {url} ({status}, {content_type or 'no content type'})"
                            for path in insights_refs)
    for problem in sorted(problems):
        print(problem)
    print(f"{len(expected & pages.keys())}/{len(expected)} expected pages, {len(pages)} HTML files, "
          f"{fragments} HTML fragment references, {len(problems)} problems.")

    if args.external:
        with ThreadPoolExecutor(max_workers=4) as pool:
            urls = sorted(network_urls)
            for url, (status, _) in zip(urls, pool.map(head_response, urls)):
                print(f"{network_urls[url]} {url} — {status}")
    else:
        for url, label in sorted(network_urls.items()):
            print(f"{label} {url} — unchecked")
    for url in sorted(unchecked_schemes):
        print(f"External {url} — unchecked (non-HTTP)")
    return bool(problems)


if __name__ == "__main__":
    raise SystemExit(main())
