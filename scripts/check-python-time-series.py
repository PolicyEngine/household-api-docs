#!/usr/bin/env python3
"""Check the Python guide's time-series routing with stand-ins for model APIs."""

from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
import subprocess
import sys
from types import ModuleType, SimpleNamespace
import unittest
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
    simulate = Mock(side_effect=lambda **kwargs: SimpleNamespace(**kwargs, ensure=Mock()))
    aggregate = Mock()
    aggregate.return_value.result = 1e9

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
    }, load, simulate, aggregate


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
                    f'fixture-{index}': SimpleNamespace(year=year)
                    for index, year in enumerate(reversed(years))
                }
                modules, load, simulate, aggregate = fake_api(country, datasets)
                with patch.dict(sys.modules, modules), redirect_stdout(StringIO()):
                    exec(self.examples[country], {})
                load.assert_called_once_with(years=years, data_folder='./data')
                self.assertEqual(
                    [call.kwargs['dataset'].year for call in simulate.call_args_list],
                    [year for year in years for _ in range(2)],
                )

                for year, call in zip(years, aggregate.call_args_list, strict=True):
                    baseline = call.kwargs['baseline_simulation']
                    reform = call.kwargs['reform_simulation']
                    self.assertIsNot(baseline, reform)
                    self.assertEqual(baseline.dataset.year, year)
                    self.assertEqual(reform.dataset.year, year)
                    self.assertIsNone(getattr(baseline, 'policy', None))
                    self.assertEqual(reform.policy, policy)

                incomplete = {
                    key: dataset for key, dataset in datasets.items()
                    if dataset.year not in (2027, last_year)
                }
                for available, missing in [(incomplete, [2027, last_year]), ({}, years)]:
                    with self.subTest(missing=missing):
                        modules, _, simulate, _ = fake_api(country, available)
                        with patch.dict(sys.modules, modules), redirect_stdout(StringIO()):
                            with self.assertRaises(ValueError) as error:
                                exec(self.examples[country], {})
                        self.assertEqual(
                            str(error.exception),
                            f'Missing datasets for requested years: {missing}',
                        )
                        simulate.assert_not_called()


if __name__ == '__main__':
    unittest.main()
