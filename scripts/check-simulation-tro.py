"""Run python scripts/check-simulation-tro.py with Node and the guide's policyengine release."""

import json
import os
import subprocess
import sys
from contextlib import chdir
from importlib.metadata import version
from importlib.resources import files
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]

BUILD_EXAMPLES = """
import { getCountryDoc, getPolicyengineSimulationTroExample, PYTHON_GUIDE_VERSION } from './src/utils/countryDocs.js';

console.log(JSON.stringify([PYTHON_GUIDE_VERSION, Object.fromEntries(
  ['us', 'uk'].map(id => [id, getPolicyengineSimulationTroExample(getCountryDoc(id))]),
)]));
"""


def disallow_network(event, args):
    if event in ('socket.connect', 'socket.getaddrinfo'):
        raise RuntimeError('The simulation TRO check requires offline execution')


def main():
    guide_version, examples = json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', BUILD_EXAMPLES],
        cwd=ROOT,
        text=True,
    ))
    installed = version('policyengine')
    assert installed == guide_version, (installed, guide_version)
    # This check needs the bundled TROs and verifier, with no country models.
    os.environ['POLICYENGINE_SKIP_COUNTRY_IMPORTS'] = '1'
    sys.addaudithook(disallow_network)
    from policyengine.provenance.verify import verify_trace_tro_path

    with TemporaryDirectory() as work, chdir(work):
        for country, code in examples.items():
            exec(code, {})  # noqa: S102 - run the local guide snippet offline

        for country in examples:
            output = Path('outputs') / f'{country}-simulation-tro'
            bundle = files('policyengine').joinpath('data', 'bundle', f'{country}.trace.tro.jsonld')

            def fetch_bundle(url, bundle=bundle):
                expected = (
                    'https://raw.githubusercontent.com/PolicyEngine/policyengine.py/'
                    f'{guide_version}/src/policyengine/data/bundle/{bundle.name}'
                )
                assert url == expected, (url, expected)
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
