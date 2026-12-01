#!/usr/bin/env python3
"""Verify both simulated TRACE exports offline with policyengine==6.20.3."""

from contextlib import chdir
from importlib.resources import files
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]

BUILD_EXAMPLES = """
import { getCountryDoc, getPolicyengineSimulationTroExample } from './src/utils/countryDocs.js';

console.log(JSON.stringify(Object.fromEntries(
  ['us', 'uk'].map(id => [id, getPolicyengineSimulationTroExample(getCountryDoc(id))]),
)));
"""


def disallow_network(event, args):
    if event in ('socket.connect', 'socket.getaddrinfo'):
        raise RuntimeError('The simulation TRO check requires offline execution')


def main():
    examples = json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', BUILD_EXAMPLES],
        cwd=ROOT,
        text=True,
    ))
    # This check needs the bundled TROs and verifier, with no country models.
    os.environ['POLICYENGINE_SKIP_COUNTRY_IMPORTS'] = '1'
    sys.addaudithook(disallow_network)
    from policyengine.provenance.verify import verify_trace_tro_path

    with TemporaryDirectory() as work, chdir(work):
        for country, code in examples.items():
            exec(code, {})

        for country in examples:
            output = Path('outputs') / f'{country}-simulation-tro'
            bundle = files('policyengine').joinpath('data', 'bundle', f'{country}.trace.tro.jsonld')

            def fetch_bundle(url):
                assert url.endswith(f'/{bundle.name}'), url
                return bundle.read_bytes()

            report = verify_trace_tro_path(
                output / f'{country}.simulation.trace.tro.jsonld',
                fetch=fetch_bundle,
            )
            assert report.ok, report
            assert {artifact.artifact_id: artifact.status for artifact in report.artifacts} == {
                'bundle_tro': 'ok', 'reform': 'ok', 'results': 'ok',
            }, report
            assert json.loads((output / 'results.json').read_text()) == {
                'example': 'Synthetic results',
            }
            print(f'{country}: all three simulation TRO artifacts verified')


if __name__ == '__main__':
    main()
