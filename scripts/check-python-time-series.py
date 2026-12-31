"""Run python scripts/check-python-time-series.py with Python 3.11+ and Node."""

import json
import subprocess
import sys
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]

BUILD_EXAMPLES = """
import { getCountryDoc, getPolicyengineTimeSeriesExample } from './src/utils/countryDocs.js';

console.log(JSON.stringify(Object.fromEntries(
  ['us', 'uk'].map(id => [id, getPolicyengineTimeSeriesExample(getCountryDoc(id))]),
)));
"""


def fake_api(country, datasets):
    load = Mock(return_value=datasets)
    simulations = []
    aggregates = []

    def simulate(**kwargs):
        simulation = SimpleNamespace(**kwargs, ensure=Mock())
        simulations.append(simulation)
        return simulation

    def aggregate(**kwargs):
        change = SimpleNamespace(**kwargs)

        def run():
            change.result = change.baseline_simulation.dataset.amount

        change.run = Mock(side_effect=run)
        aggregates.append(change)
        return change

    policyengine = ModuleType('policyengine')
    setattr(policyengine, country, SimpleNamespace(ensure_datasets=load, model=object()))
    core = ModuleType('policyengine.core')
    core.Simulation = simulate
    outputs = ModuleType('policyengine.outputs')
    outputs.ChangeAggregate = aggregate
    outputs.ChangeAggregateType = SimpleNamespace(SUM='sum')
    return {
        'policyengine': policyengine,
        'policyengine.core': core,
        'policyengine.outputs': outputs,
    }, load, simulations, aggregates


class TimeSeriesYearsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.examples = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '-e', BUILD_EXAMPLES],
            cwd=ROOT,
            text=True,
        ))

    def test_complete_and_incomplete_windows(self):
        cases = [
            ('us', 2035, {'gov.irs.deductions.standard.amount.SINGLE': 30950}),
            ('uk', 2030, {'gov.hmrc.income_tax.allowances.personal_allowance.amount': 15000}),
        ]
        for country, last_year, policy in cases:
            with self.subTest(country=country):
                years = list(range(2026, last_year + 1))
                datasets = {
                    f'fixture-{index}': SimpleNamespace(year=year, amount=(year - 2025) * 10**9)
                    for index, year in enumerate(reversed(years))
                }
                by_year = {dataset.year: dataset for dataset in datasets.values()}
                modules, load, simulations, aggregates = fake_api(country, datasets)
                model = getattr(modules['policyengine'], country).model
                with patch.dict(sys.modules, modules), redirect_stdout(StringIO()) as output:
                    exec(self.examples[country], {})  # noqa: S102 - run the local guide snippet
                load.assert_called_once_with(years=years, data_folder='./data')
                self.assertEqual(len(simulations), 2 * len(years))
                for i, (year, change) in enumerate(zip(years, aggregates, strict=True)):
                    baseline, reform = simulations[2 * i:2 * i + 2]
                    for simulation in (baseline, reform):
                        self.assertIs(simulation.dataset, by_year[year])
                        self.assertIs(simulation.tax_benefit_model_version, model)
                        simulation.ensure.assert_called_once_with()
                    self.assertIs(change.baseline_simulation, baseline)
                    self.assertIs(change.reform_simulation, reform)
                    self.assertEqual(change.variable, 'household_net_income')
                    self.assertEqual(change.aggregate_type, 'sum')
                    change.run.assert_called_once_with()
                    self.assertIsNone(getattr(baseline, 'policy', None))
                    self.assertEqual(reform.policy, policy)

                symbol, unit = ('$', 'B') if country == 'us' else ('£', 'bn')
                expected = [
                    f'{year}: {symbol}{i}.0{unit}' for i, year in enumerate(years, 1)
                ]
                expected += (
                    ['10-year total: $55.0B', 'CAGR: 29.15%']
                    if country == 'us' else ['5-year total: £15.0bn', 'CAGR: 49.53%']
                )
                self.assertEqual(output.getvalue().splitlines(), expected)

                incomplete = {
                    key: dataset for key, dataset in datasets.items()
                    if dataset.year not in (2027, last_year)
                }
                for available, missing in [(incomplete, [2027, last_year]), ({}, years)]:
                    with self.subTest(missing=missing):
                        modules, _, simulations, _ = fake_api(country, available)
                        with (
                            patch.dict(sys.modules, modules),
                            redirect_stdout(StringIO()),
                            self.assertRaises(ValueError) as error,
                        ):
                            exec(self.examples[country], {})  # noqa: S102 - run the local guide snippet
                        self.assertEqual(
                            str(error.exception),
                            f'Missing datasets for requested years: {missing}',
                        )
                        self.assertEqual(simulations, [])


if __name__ == '__main__':
    unittest.main()
