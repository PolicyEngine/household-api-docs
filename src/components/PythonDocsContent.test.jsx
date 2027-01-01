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
      'Set up the population simulation',
      'Weighted sums and means',
      'Compute a top-line aggregate',
      'Person-level program enrollment',
    ]],
    ['reforms', 'reforms', [
      'Structural reform escape hatch (country package)',
      ...(id === 'us' ? ['Deciles, program totals, and Gini index'] : ['Full reform analysis workflow', 'Inspect program statistics']),
    ]],
    ['impact', 'regions', [
      `${country.adjective} regional analysis`,
      `Effect of a reform on household net income, ${id === 'us' ? '2026 to 2035' : '2026 to 2030'}`,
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
      expect(JSON.stringify(page)).not.toMatch(
        /v4|\b4\.0\.0\b|6\.20\.3|enhanced_cps|enhanced_frs|policyengine-u[sk]-data|data manifest unavailable|previously the guide|mental model/i,
      );
    });
  });

  it('describes the datasets each country loads', () => {
    const { html, blocks } = render('impact', 'setup', 'manifests');
    const page = html + blocks.map(block => block.code).join('');
    expect(/download|hugging ?face/i.test(page)).toBe(id === 'us');
  });

  it('shows aggregation among the population outputs only', () => {
    const title = 'map_to_entity aggregation rules';
    expect(render('outputs').blocks.some(block => block.title === title)).toBe(false);
    expect(render('impact', 'outputs').blocks.some(block => block.title === title)).toBe(true);
  });

  it('sets up a simulation before the first example that uses one', () => {
    for (const topic of ['setup', 'outputs', 'metrics', 'reforms', 'regions', 'visualization']) {
      let ready = false;
      for (const { title, code } of render('impact', topic).blocks) {
        const makes = code.search(/^simulation = Simulation\(/m);
        const uses = code.search(/^(?!\s*#).*\bsimulation(\.|=simulation\b)/m);
        if (uses >= 0) expect(ready || (makes >= 0 && makes < uses), `${topic}: ${title}`).toBe(true);
        ready ||= makes >= 0;
      }
    }
  });

  it('gives each US family its marital units', () => {
    const families = ['impact', 'axes', 'variation', 'programmatic'].map(topic => render(topic).blocks.at(topic === 'impact' ? 1 : 0).code);
    families.forEach(code => expect(code.includes('marital_unit=[')).toBe(id === 'us'));
  });

  it('shows the release\'s own model, data and compatibility basis', () => {
    const release = {
      us: ['2.230.2', 'microcosm_us_2024', 'populace-us-2024-3b3de63-5f8ee819d241-20261216T170247Z'],
      uk: ['3.11.1', 'microcosm_uk_2024_25', 'uk-frs-calibration-attempt-20261219T200441Z-ec078bb0'],
    }[id];
    // From the bundle manifest of this release. A new release needs new values here and on the page.
    expect(PYTHON_GUIDE_VERSION).toBe('6.31.6');
    const { blocks } = render('impact', 'setup', 'manifests');
    const { output } = blocks.find(block => block.title === 'Read both manifests');
    release.forEach(value => expect(output).toContain(value));
    const { html } = render('impact', 'setup', 'trace');
    expect(output).toContain('compatibility basis: compatibility_checked_exact_pair');
    expect(html).toContain('pe:compatibilityBasis (compatibility_checked_exact_pair in this release)');
  });

  it('names parameters of the country the page is about', () => {
    const { html } = render();
    expect(html.includes('gov.irs.')).toBe(id === 'us');
    expect(html.includes('gov.hmrc.')).toBe(id === 'uk');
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

  describe('guide details', () => {
    if (id === 'us') {
      const couple = 'marital_unit=[{"members": [0, 1]}, {"members": [2]}, {"members": [3]}]';
      it.each([
        ['impact', couple],
        ['axes', couple],
        ['variation', 'marital_unit=[{"members": [0]}, {"members": [1]}, {"members": [2]}]'],
        ['programmatic', 'marital_unit=[{"members": [0, 1]}, *children]'],
      ])('keeps marital unit membership and order in %s', (topic, units) => {
        const { code } = render(topic).blocks[topic === 'impact' ? 1 : 0];
        expect(code).toContain(units);
        if (topic === 'programmatic') {
          expect(code).toContain('children = [{"members": [2 + i]} for i in range(num_children)]');
        }
      });
    }

    it('shows the household labels and amounts', () => {
      expect(render().blocks[1].output).toBe(id === 'us'
        ? 'Net income: $65,249\nEITC: $5,454\nSNAP: $3,213'
        : 'HBAI net income: £42,621\nChild benefit: £2,337\nUniversal credit: £14,662');
      expect(render('axes').blocks[0].output).toBe(id === 'us'
        ? 'people: 4\nmarital units: 3\n40000.0\n5454.2958984375\n65249.171875'
        : 'people: 4\n30000.0\n14662.0205078125\n42291.01953125');
      expect(render('outputs').blocks[0].output).toBe(id === 'us'
        ? '50000.0\n3820.0\n5914.6513671875'
        : '3486.0\n6283.021484375\n31322.62109375');
      expect(render('programmatic').blocks[0].output).toBe(id === 'us'
        ? '0 children: CTC = $0\n2 children: CTC = $4,400\n4 children: CTC = $8,800'
        : '0 children: child benefit = £0\n2 children: child benefit = £2,337\n4 children: child benefit = £4,199');
      expect(render('reforms').blocks[0].output).toBe(id === 'us'
        ? 'Change in net income: $1,782' : 'Change in net income: £486');
    });

    it('shows the earnings grid in order', () => {
      const rows = render('variation').blocks[0].output.trim().split('\n');
      expect(rows.map(row => row.trim().replace(/\s+/g, ' '))).toEqual(id === 'us' ? [
        'employment_income household_net_income eitc snap',
        '0 23582.361328 0.000000 6015.0',
        '20000 43035.183594 7316.000000 3135.0',
        '40000 51662.859375 3923.233887 642.0',
        '60000 59478.546875 0.000000 0.0',
        '80000 79428.515625 0.000000 0.0',
      ] : [
        'employment_income hbai_household_net_income universal_credit child_benefit',
        '0 25573.000000 22985.599609 2337.399902',
        '10000 34298.957031 21711.558594 2337.399902',
        '20000 37862.777344 17355.781250 2337.399902',
        '30000 41102.777344 13395.780273 2337.399902',
        '40000 44342.777344 9435.780273 2337.399902',
      ]);
    });

    it('projects enrollment from the correct unit onto people', () => {
      const { blocks } = render('impact', 'metrics');
      const { code } = blocks.find(block => block.title === 'Person-level program enrollment');
      const call = code.match(/map_to_entity\(([\s\S]*?)\n\)/)[1];
      expect(call.trim().split(/,\s+/)).toEqual([
        id === 'us' ? 'source_entity="spm_unit"' : 'source_entity="benunit"',
        'target_entity="person"',
        id === 'us' ? 'columns=["snap"]' : 'values=data.benunit["universal_credit"].to_numpy()',
        'how="project",',
      ]);
      if (id === 'uk') {
        expect(code).toContain('plain["universal_credit"] = data.map_to_entity(');
        expect(code).toContain('People in benefit units receiving UC: {uc_people:,.0f}');
        expect(code).toContain('Children in benefit units receiving UC: {uc_children:,.0f}');
      } else {
        expect(code).toContain('SNAP recipients: {snap_people:,.0f}');
        expect(code).toContain('Children in SNAP units: {snap_children:,.0f}');
      }
    });

    it('keeps the income notes beside the examples', () => {
      expect(render().html).toContain(id === 'us'
        ? 'Net income counts refundable credits, here including $14,003 of premium tax credit for Marketplace health coverage. It doesn’t subtract the premium.'
        : 'HBAI net income uses its own list of income and deductions and sets negative totals to zero, while household_net_income adds benefits to market income and subtracts taxes and pension contributions.');
    });

    it('says what a population run needs before its first example', () => {
      const { html } = render();
      const end = `pe.${id}.model supplies the pinned TaxBenefitModelVersion.`;
      expect(html).toContain(id === 'us' ? `${end} In our tests, running one policy for one year on the whole US file took 20 to 25 minutes and about 15 GB of RAM, reaching 17 GB including swap. Comparing two policies used up to 30 GB including swap. A laptop with 16 GB may need swap even for one policy.</p>` : `${end}</p>`);
      if (id !== 'us') expect(html).not.toMatch(/GB of RAM|swap/);
    });

    it('names the result attributes and setup example', () => {
      expect(render('axes').html).toContain('result.person');
      expect(render('outputs').html).toContain(id === 'us'
        ? 'result.tax_unit.income_tax' : 'result.person[0].income_tax');
      const { html, blocks } = render();
      const bundle = blocks.find(block => block.title === 'Inspect the certified runtime bundle');
      expect(bundle.code).toContain('dataset-backed simulation example in Datasets and setup');
      if (id === 'us') {
        expect(html).toContain('Married couple or unmarried person');
        expect(html).toContain('employment_income, age, is_disabled, rent');
        expect(html).not.toContain('state_fips, rent');
        expect(html).toContain('the format is current and the source matches');
      }
    });
  });
});
