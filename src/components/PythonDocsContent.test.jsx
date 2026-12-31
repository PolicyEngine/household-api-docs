import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCountryDoc, PYTHON_GUIDE_VERSION, SUPPORTED_COUNTRY_IDS } from '../utils/countryDocs';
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
      if (id === 'uk' && title === 'Structural reform escape hatch (country package)') {
        expect(block).toBeUndefined();
        continue;
      }
      expect(block?.code, title).toMatch(/\S/);
      expect(block.output, title).toBeUndefined();
      expect(block.outputImage, title).toBeUndefined();
    }
  });
});

describe.each(SUPPORTED_COUNTRY_IDS)('%s guide regression', (id) => {
  function render(impact = 'impact', setup = 'setup', bundle = 'bundle') {
    CodeBlock.mockClear();
    Object.assign(topics, { impact, setup, bundle });
    const html = renderToStaticMarkup(<PythonDocsContent country={getCountryDoc(id)} />);
    const blocks = CodeBlock.mock.calls.map(([props]) => props);
    return { html, blocks };
  }

  it('keeps obsolete text out of every panel and example', () => {
    const households = ['impact', 'axes', 'outputs', 'variation', 'programmatic', 'reforms', 'trace', 'chart'];
    const analysis = ['setup', 'outputs', 'metrics', 'reforms', 'regions', 'visualization'];
    const repro = ['bundle', 'manifests', 'trace'];
    households.forEach((topic, i) => {
      const page = render(topic, analysis[i], repro[i]);
      expect(JSON.stringify(page)).not.toMatch(/v4|6\.20\.3|enhanced_cps|data manifest unavailable/i);
    });
  });

  it('describes the datasets each country loads', () => {
    const { html, blocks } = render('impact', 'setup', 'manifests');
    const page = html + blocks.map(block => block.code).join('');
    expect(/download|hugging ?face/i.test(page)).toBe(id === 'us');
  });

  it('places aggregation after simulation setup only in population outputs', () => {
    const title = 'map_to_entity aggregation rules';
    expect(render('outputs').blocks.some(block => block.title === title)).toBe(false);
    const { blocks } = render('impact', 'outputs');
    const mapping = blocks.findIndex(block => block.title === title);
    expect(mapping).toBeGreaterThan(0);
    expect(blocks.slice(0, mapping).some(block =>
      block.code.includes('simulation = Simulation(') && block.code.includes('simulation.ensure()')
    )).toBe(true);
  });

  it('describes the reform calculations shown for each country', () => {
    const { html } = render('impact', 'reforms');
    if (id === 'us') {
      expect(html).toContain('program totals, and Gini indices');
      expect(html.replace('SPM poverty unit', '')).not.toMatch(/economic_impact_analysis|poverty/i);
    } else {
      expect(html).toContain('pe.uk.economic_impact_analysis()');
      expect(html).toContain('poverty');
    }
  });

  it('says what net income counts beside the US household example only', () => {
    const { html } = render();
    expect(html.includes('of premium tax credit for Marketplace health coverage')).toBe(id === 'us');
  });

  it('keeps wide code inside its column on a phone', () => {
    const { html } = render('impact', 'setup', 'trace');
    const grids = html.match(/class="mt-8 grid [^"]*"/g);
    expect(grids).toHaveLength(4);
    grids.forEach(grid => expect(grid).toContain('grid-cols-1 '));
    expect(html.match(/<dl class="[^"]*"/g)).toEqual([expect.stringContaining('grid-cols-1 ')]);
    expect(html.match(/scroll-mt-20 break-words/g)).toHaveLength(3);
  });

  it('documents an unpinned install and the release used for outputs', () => {
    const { html, blocks } = render();
    expect(blocks[0].code).toBe(`pip install "policyengine[${id}]"`);
    expect(html).toContain(`policyengine ${PYTHON_GUIDE_VERSION}, and newer releases`);
    const pin = blocks.find(block => block.title === 'Pin the release and capture the bundle');
    expect(pin.code).toContain(`==${PYTHON_GUIDE_VERSION}`);
    expect(pin.output).toContain(`${id}-${PYTHON_GUIDE_VERSION}`);
  });

  it('describes reading manifests and distinguishes TRACE hash inputs', () => {
    const manifests = render('impact', 'setup', 'manifests');
    expect(manifests.blocks.map(block => block.title)).toContain('Read both manifests');
    const { html } = render('impact', 'setup', 'trace');
    expect(html).toContain('as canonical JSON');
    expect(html).toContain('Dataset and model wheel hashes cover the file bytes');
    expect(html).toContain('source bytes when available');
  });
});
