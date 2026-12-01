#!/usr/bin/env python3
"""Check the synthetic US example and axes against the pinned model.

Run with Node and Python with policyengine-us==2.153.8 and
policyengine-core==3.36.0 installed. The calculation uses no datasets.
"""

import json
from importlib.metadata import version
from itertools import product
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def examples():
    code = """
import {
  getCalculateRequestExamples,
  getCalculateResponseExamples,
  getCountryDoc,
} from './src/utils/countryDocs.js';

const country = getCountryDoc('us');
const requests = getCalculateRequestExamples(country);
const read = (items, id) => JSON.parse(items.find(item => item.id === id).code);
console.log(JSON.stringify({
  household: read(requests, 'household').household,
  axes: read(requests, 'axes').household.axes,
  response: read(getCalculateResponseExamples(country), '200-success'),
  target: country.primaryRequestResult,
}));
"""
    return json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', code], cwd=ROOT, text=True,
    ))


def disallow_network(event, args):
    if event in ('socket.connect', 'socket.getaddrinfo'):
        raise RuntimeError('The synthetic household check requires offline calculation')


def main():
    example = examples()
    response = example['response']
    model_version = response['policyengine_bundle']['model_version']
    assert version('policyengine-us') == model_version
    assert version('policyengine-core') == '3.36.0'

    sys.addaudithook(disallow_network)
    from policyengine_us import CountryTaxBenefitSystem, Simulation

    system = CountryTaxBenefitSystem()
    household = example['household']
    target = example['target']
    group, entity, variable = (target[key] for key in ('entityGroup', 'entityId', 'variable'))
    period, requested = next(iter(household[group][entity][variable].items()))
    assert requested is None
    simulation = Simulation(tax_benefit_system=system, situation=household)
    observed = float(str(simulation.calculate(variable, period)[0]))
    assert response['result'][group][entity][variable][period] == observed
    print(f'policyengine-us {model_version}: {period} {variable} = {observed}')

    income = {**example['axes'][0][0], 'count': 3}
    age = {'name': 'age', 'period': period, 'min': 30, 'max': 32, 'count': 3}
    incomes = [income['min'], (income['min'] + income['max']) / 2, income['max']]
    ages = [30, 31, 32]
    cases = [
        ([[income], [age]], set(product(incomes, ages))),
        ([[income, age]], set(zip(incomes, ages, strict=True))),
    ]
    for axes, expected in cases:
        simulation = Simulation(tax_benefit_system=system, situation={**household, 'axes': axes})
        pairs = list(zip(
            simulation.calculate(income['name'], period).tolist(),
            simulation.calculate(age['name'], period).tolist(),
            strict=True,
        ))
        assert len(pairs) == len(expected) and set(pairs) == expected
        print(f'{len(axes)} outer axes entries: {len(pairs)} combinations')


if __name__ == '__main__':
    main()
