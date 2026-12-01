#!/usr/bin/env python3
"""Check the Python guide's year selection using objects with only a year."""

import ast
import json
from pathlib import Path
import subprocess
from types import SimpleNamespace
import unittest

ROOT = Path(__file__).resolve().parents[1]

BUILD_EXAMPLES = """
import { getCountryDoc, getPolicyengineTimeSeriesExample } from './src/utils/countryDocs.js';

console.log(JSON.stringify(Object.fromEntries(
  ['us', 'uk'].map(id => [id, getPolicyengineTimeSeriesExample(getCountryDoc(id))]),
)));
"""


def assignment_index(statements, name):
    return next(
        index for index, node in enumerate(statements)
        if isinstance(node, ast.Assign)
        and isinstance(node.targets[0], ast.Name)
        and node.targets[0].id == name
    )


class TimeSeriesYearsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.examples = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '-e', BUILD_EXAMPLES],
            cwd=ROOT,
            text=True,
        ))

    def test_complete_and_incomplete_windows(self):
        for country, last_year in [('us', 2035), ('uk', 2030)]:
            with self.subTest(country=country):
                statements = ast.parse(self.examples[country]).body
                years_assignment = statements[assignment_index(statements, 'years')]
                start = assignment_index(statements, 'datasets_by_year')
                end = assignment_index(statements, 'annual_changes')
                # Execute only the requested years and the validation before
                # simulation. The dataset loader and simulation are excluded.
                validation = compile(
                    ast.Module(body=[years_assignment, *statements[start:end]], type_ignores=[]),
                    f'<{country} time-series year validation>',
                    'exec',
                )

                years = list(range(2026, last_year + 1))
                datasets = {
                    f'fixture-{index}': SimpleNamespace(year=year)
                    for index, year in enumerate(reversed(years))
                }
                scope = {'datasets': datasets}
                exec(validation, scope)
                self.assertEqual(scope['years'], years)
                self.assertEqual(
                    [scope['datasets_by_year'][year].year for year in years],
                    years,
                )

                incomplete = {
                    key: dataset for key, dataset in datasets.items()
                    if dataset.year not in (2027, last_year)
                }
                for available, missing in [(incomplete, [2027, last_year]), ({}, years)]:
                    with self.subTest(missing=missing):
                        with self.assertRaises(ValueError) as error:
                            exec(validation, {'datasets': available})
                        self.assertEqual(
                            str(error.exception),
                            f'Missing datasets for requested years: {missing}',
                        )


if __name__ == '__main__':
    unittest.main()
