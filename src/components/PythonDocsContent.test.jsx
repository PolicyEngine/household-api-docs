import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCountryDoc, SUPPORTED_COUNTRY_IDS } from '../utils/countryDocs';
import CodeBlock from './CodeBlock';
import PythonDocsContent from './PythonDocsContent';

const topics = vi.hoisted(() => ({}));

vi.mock('react', async (importOriginal) => {
  const react = await importOriginal();
  return { ...react, useState: (initial) => react.useState(topics[initial] ?? initial) };
});
vi.mock('./CodeBlock', () => ({ default: vi.fn(() => null) }));
vi.mock('@/utils/countryDocs', () => vi.importActual('../utils/countryDocs'));

beforeEach(() => {
  vi.stubGlobal('React', React);
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each(SUPPORTED_COUNTRY_IDS)('%s Python guide', (id) => {
  const country = getCountryDoc(id);
  const panels = [
    ['impact', 'setup', [`${country.adjective} dataset-backed simulation`]],
    ['outputs', 'outputs', [
      'map_to_entity aggregation rules',
      'Inspect entity axes in the output dataset',
      'Map outputs between entities',
      'Work with tabular outputs and plain pandas',
    ]],
    ['impact', 'metrics', [
      'Weighted sums and means',
      'Compute a top-line aggregate',
      'Person-level program enrollment',
    ]],
    ['reforms', 'reforms', [
      'Structural reform escape hatch (country package)',
      'Full reform analysis workflow',
      'Inspect program statistics',
    ]],
    ['impact', 'regions', [
      `${country.adjective} regional analysis`,
      id === 'us' ? 'Ten-year change in household net income' : 'Five-year change in household net income',
    ]],
    ['chart', 'setup', [
      id === 'us'
        ? 'Household net income and EITC by employment income'
        : 'Household net income and universal credit by employment income',
    ]],
    ['impact', 'visualization', ['Decile impact chart (mean change in household net income)']],
  ];

  it.each(panels)('renders code without stale example output (%s, %s)', (householdTopic, analysisTopic, titles) => {
    topics.impact = householdTopic;
    topics.setup = analysisTopic;
    renderToStaticMarkup(<PythonDocsContent country={country} />);

    const blocks = new Map(
      CodeBlock.mock.calls.map(([props]) => [props.title, props]),
    );
    for (const title of titles) {
      const block = blocks.get(title);
      expect(block?.code, title).toMatch(/\S/);
      expect(block.output, title).toBeUndefined();
      expect(block.outputImage, title).toBeUndefined();
    }
  });
});
