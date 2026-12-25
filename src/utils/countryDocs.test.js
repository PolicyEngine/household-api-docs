import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { generateStaticParams as apiParams } from '../app/[countryId]/api/page.jsx';
import { generateStaticParams as pythonParams } from '../app/[countryId]/python/page.jsx';
import * as docs from './countryDocs';

vi.mock('@/components/Header', () => ({ default: () => null }));
vi.mock('@/components/HeroSection', () => ({ default: () => null }));
vi.mock('@/components/ApiDocsContent', () => ({ default: () => null }));
vi.mock('@/components/PythonHeroSection', () => ({ default: () => null }));
vi.mock('@/components/PythonDocsContent', () => ({ default: () => null }));
vi.mock('@/utils/countryDocs', () => vi.importActual('./countryDocs'));

const { COUNTRY_SELECTOR_OPTIONS, SUPPORTED_COUNTRY_IDS, getCountryDoc } = docs;
const invalidInterpolation = /undefined|\[object Object\]|NaN/;
const periodKey = /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/;
const pythonTokens = /"(?:\\.|[^"\\])*"|\b(None|True|False|null|true|false)\b|,\s*(?=[}\]])/g;
const jsonTokens = { None: 'null', True: 'true', False: 'false' };

function curlPayload(code) {
  const match = code.match(/--data\s+'([^']+)'(?=\s|$)/);
  expect(match, code).not.toBeNull();
  return JSON.parse(match[1]);
}

function pythonHousehold(code) {
  const literal = code.match(/^(?:household|situation) = (\{\n[\s\S]*?^\})/m)?.[1];
  expect(literal).toBeDefined();
  return JSON.parse(literal.replace(pythonTokens, (token, keyword) => {
    if (token.startsWith(',')) return '';
    return jsonTokens[keyword] ?? token;
  }));
}

function expectHousehold(household, groups, label) {
  const { axes = [], ...entities } = household;
  expect.soft(Object.keys(entities).sort(), label).toEqual(groups);
  const people = Object.keys(entities.people ?? {}).sort();
  const periods = [];

  for (const parallelAxes of axes) {
    expect(Array.isArray(parallelAxes), label).toBe(true);
    expect(parallelAxes.length, label).toBeGreaterThan(0);
    for (const { name, min, max, count, period } of parallelAxes) {
      expect(name, label).toMatch(/\S/);
      expect([min, max].every(Number.isFinite), label).toBe(true);
      expect(min, label).toBeLessThan(max);
      expect(Number.isInteger(count), label).toBe(true);
      expect(count, label).toBeGreaterThan(0);
      periods.push(period);
    }
  }

  for (const [group, instances] of Object.entries(entities)) {
    if (group !== 'people') {
      const members = Object.values(instances).flatMap((entity) => {
        expect.soft(Array.isArray(entity.members), label + ' / ' + group).toBe(true);
        return entity.members;
      });
      expect.soft(members.sort(), label + ' / ' + group).toEqual(people);
    }
    for (const entity of Object.values(instances)) {
      for (const [variable, values] of Object.entries(entity)) {
        if (variable !== 'members') periods.push(...Object.keys(values));
      }
    }
  }

  for (const period of periods) expect.soft(period, label).toMatch(periodKey);
  expect.soft(new Set(periods).size, label).toBeLessThanOrEqual(1);
}

function expectRequestedOutputs(household, variables, label) {
  const { axes, ...groups } = household;
  const entities = Object.values(groups).flatMap((group) => Object.values(group));

  for (const variable of variables) {
    const periods = entities.filter((entity) => Object.hasOwn(entity, variable));
    expect.soft(periods.length, label + ' / ' + variable).toBeGreaterThan(0);
    for (const entity of periods) {
      expect.soft(Object.values(entity[variable]), label + ' / ' + variable).toEqual([null]);
    }
  }
}

function expectEchoWithComputedOutputs(household, result, label) {
  const echoed = structuredClone(result);
  let requestedOutputs = 0;

  for (const [group, entities] of Object.entries(household)) {
    for (const [entity, variables] of Object.entries(entities)) {
      for (const [variable, periods] of Object.entries(variables)) {
        if (variable === 'members') continue;
        for (const [period, value] of Object.entries(periods)) {
          if (value === null) {
            expect(echoed[group]?.[entity]?.[variable]?.[period], label).toEqual(expect.any(Number));
            echoed[group][entity][variable][period] = null;
            requestedOutputs += 1;
          }
        }
      }
    }
  }

  expect(requestedOutputs, label).toBeGreaterThan(0);
  expect(echoed, label).toEqual(household);
}

it('documents the same country fields, with UK-only checked recipe fixtures', () => {
  const us = getCountryDoc('us');
  const uk = getCountryDoc('uk');
  const sharedKeys = Object.keys(us).sort();
  expect(Object.keys(uk).sort()).toEqual([...sharedKeys, 'apiRecipes'].sort());
});

it('offers exactly the supported country ids on the API page, Python page and selector', () => {
  const expected = SUPPORTED_COUNTRY_IDS.map((countryId) => ({ countryId }));
  expect(apiParams()).toEqual(expected);
  expect(pythonParams()).toEqual(expected);
  expect(COUNTRY_SELECTOR_OPTIONS.map(({ id }) => id).sort()).toEqual([...SUPPORTED_COUNTRY_IDS].sort());
});

it('keeps old example output out of the UK Python guide', () => {
  const [guide, examples] = ['../components/PythonDocsContent.jsx', './countryDocs.js']
    .map((path) => readFileSync(new URL(path, import.meta.url), 'utf8'));
  for (const source of [guide, examples]) expect(source).not.toContain('enhanced_frs_2023_24');

  // Each step's output is written as `isUS ? <US literal> : <UK literal>`.
  const countryOutputs = /\boutput(?:: |=\{)isUS\s*\?\s*(?:`[^`]*`|'[^'\n]*')\s*:\s*(`[^`]*`|'[^'\n]*')/g;
  const ukOutputs = [...guide.matchAll(countryOutputs)]
    .map(([, literal]) => literal.slice(1, -1).replaceAll('\\n', '\n'));
  expect(ukOutputs.length).toBeGreaterThan(0);
  for (const output of ukOutputs) expect(output).not.toMatch(/^[ \w]*weight\b/m);
});

describe.each(SUPPORTED_COUNTRY_IDS)('%s examples', (id) => {
  const country = getCountryDoc(id);
  const groups = country.entityGroups.map(([group]) => group).sort();

  it('uses absolute HTTPS URLs and local Docker URLs', () => {
    for (const [key, value] of Object.entries(country)) {
      if (!/url$/i.test(key)) continue;
      const url = new URL(value);
      if (/docker/i.test(key)) {
        expect(value, key).toMatch(/^https?:\/\//);
        expect(url.hostname, key).toBe('localhost');
      } else {
        expect(value, key).toMatch(/^https:\/\//);
        expect(url.protocol, key).toBe('https:');
      }
    }
  });

  it('builds non-empty examples without malformed interpolations', () => {
    for (const [name, build] of Object.entries(docs)) {
      if (typeof build !== 'function' || build === getCountryDoc) continue;
      let inputs = [[country]];
      if (name === 'formatHouseholdJson') {
        inputs = [[country.step3Household]];
      } else if (name === 'getFullExampleTitle') {
        inputs = ['rest', 'docker', 'python'].map((mode) => [country, mode]);
      } else if (name === 'getApiRecipeExamples') {
        inputs.push([{ ...country, apiRecipes: [] }]);
      }

      for (const args of inputs) {
        const example = build(...args);
        expect(typeof example === 'string' || Array.isArray(example), name).toBe(true);
        expect.soft(example.length, name).toBeGreaterThan(0);
        expect.soft(typeof example === 'string' ? example : JSON.stringify(example), name)
          .not.toMatch(invalidInterpolation);
      }
    }
  });

  it('parses every JSON example shown in the docs', () => {
    const json = [
      ...[country.step1Skeleton, country.step2Household, country.step3Household].map(docs.formatHouseholdJson),
      ...docs.getCalculateRequestExamples(country).map(({ code }) => code),
      ...docs.getCalculateResponseExamples(country).map(({ code }) => code),
      ...docs.getApiRecipeExamples(country).flatMap(({ requestCode, responseCode }) => [requestCode, responseCode]),
      docs.getTokenResponseExample(),
    ];
    for (const code of json) expect(() => JSON.parse(code), code).not.toThrow();
  });

  it('parses cURL data and sends Bearer auth only to the hosted calculation endpoint', () => {
    const hosted = docs.getHostedCurlRequest(country);
    const docker = docs.getDockerCurlRequest(country);
    expect(curlPayload(hosted).household).toEqual(country.apiRequestHousehold);
    expect(curlPayload(docker).household).toEqual(country.apiRequestHousehold);
    expect(curlPayload(docs.getHostedTokenCurlExample()).grant_type).toBe('client_credentials');
    expect(docs.getDockerSmokeTestExample()).not.toMatch(/--data\b/);
    expect(hosted).toMatch(/(?:--header|-H)\s+['"]Authorization:\s+Bearer\s+\S+/i);
    expect(docker).not.toMatch(/(?:--header|-H)\s+['"]Authorization:/i);
  });

  it('uses complete groups, assigns each person once per group and uses consistent periods', () => {
    const households = Object.entries(country).filter(([key]) => /(?:Household|Skeleton)$/.test(key));
    for (const { id, code } of docs.getCalculateRequestExamples(country)) {
      const { household } = JSON.parse(code);
      if (id === 'axes') expect(household.axes.length).toBeGreaterThan(0);
      households.push([id, household]);
    }
    for (const recipe of docs.getApiRecipeExamples(country)) {
      households.push([recipe.id, JSON.parse(recipe.requestCode).household]);
    }
    for (const build of [docs.getFullRestExample, docs.getFullDockerExample, docs.getPolicyengineTraceExample]) {
      households.push([build.name, pythonHousehold(build(country))]);
    }
    for (const [label, household] of households) expectHousehold(household, groups, label);
  });

  it('explains crossed and together axes in the request reference', () => {
    const { notes } = docs.getCalculateRequestExamples(country).find(({ id }) => id === 'axes');
    expect(notes.join(' ')).toMatch(/two three-step axes in separate entries give nine combinations/i);
    expect(notes.join(' ')).toMatch(/two three-step axes in one inner array give three combinations/i);
  });

  it('requests outputs with null in the API payloads', () => {
    expectRequestedOutputs(country.apiRequestHousehold, country.requestResults.map(([, variable]) => variable), 'API request');
    expectRequestedOutputs(country.fullApiHousehold, [country.fullExampleVariable], 'full API example');
    for (const { id, code } of docs.getCalculateRequestExamples(country)) {
      expectRequestedOutputs(JSON.parse(code).household, [country.primaryRequestResult.variable], id);
    }
    for (const recipe of docs.getApiRecipeExamples(country)) {
      const { household } = JSON.parse(recipe.requestCode);
      const { result } = JSON.parse(recipe.responseCode);
      expectEchoWithComputedOutputs(household, result, recipe.id);
    }
  });

  it('uses Python None for requested outputs in the full HTTP examples', () => {
    for (const build of [docs.getFullRestExample, docs.getFullDockerExample]) {
      const code = build(country);
      const tokens = [...code.matchAll(pythonTokens)].map(([, keyword]) => keyword).filter(Boolean);
      expect.soft(tokens, build.name).toContain('None');
      expect.soft(tokens, build.name).not.toContain('null');
      const household = pythonHousehold(code);
      expect.soft(household, build.name).toEqual(country.fullApiHousehold);
      expectRequestedOutputs(household, [country.fullExampleVariable], build.name);
    }
  });

  it('uses distinct ids and numeric string statuses for the response examples', () => {
    const responses = docs.getCalculateResponseExamples(country);
    expect(new Set(responses.map(({ id }) => id)).size).toBe(responses.length);
    for (const { status } of responses) expect(status).toMatch(/^\d{3}$/);
  });

  it('returns the same group, entity, variable and period requested in the household example', () => {
    const { code: request } = docs.getCalculateRequestExamples(country).find(({ id }) => id === 'household');
    const { code: success } = docs.getCalculateResponseExamples(country).find(({ id }) => id === '200-success');
    const { household } = JSON.parse(request);
    const { result } = JSON.parse(success);
    expectEchoWithComputedOutputs(household, result, id);
    const { entityGroup, entityId, variable } = country.primaryRequestResult;
    const periods = result[entityGroup][entityId][variable];
    expect(Object.keys(periods).length).toBeGreaterThan(0);
    for (const period of Object.keys(periods)) {
      expect(household[entityGroup]?.[entityId]?.[variable]?.[period]).toBeNull();
    }
  });

  it('shows a frontier version later than the current version in the 422 response', () => {
    const { code } = docs.getCalculateResponseExamples(country).find(({ status }) => status === '422');
    const { available_versions: { frontier, current } } = JSON.parse(code);
    for (const version of [frontier, current]) expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(frontier.localeCompare(current, 'en', { numeric: true })).toBeGreaterThan(0);
  });
});
