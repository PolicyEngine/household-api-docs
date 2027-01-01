'use client';

import { Fragment, useCallback, useRef, useState } from 'react';
import CodeBlock from './CodeBlock';
import {
  getPolicyengineAggregateExample,
  getPolicyengineAxisExample,
  getPolicyengineDatasetExample,
  getPolicyengineEconomicImpactExample,
  getPolicyengineHouseholdAxisExample,
  getPolicyengineHouseholdImpactExample,
  getPolicyengineHouseholdOutputExample,
  getPolicyengineHouseholdReformExample,
  getPolicyengineHouseholdVariationExample,
  getPolicyengineEnrollmentExample,
  getPolicyengineManifestExample,
  getPolicyengineMapToAggregationExample,
  getPolicyengineMicrosimAlignmentExample,
  getPolicyengineMappingExample,
  getPolicyengineMicrosimVisualizationExample,
  getPolicyenginePandasExample,
  getPolicyenginePinBundleExample,
  getPolicyengineProgramExample,
  getPolicyengineProgrammaticSituationExample,
  getPolicyengineRegionalExample,
  getPolicyengineReleaseBundleExample,
  getPolicyengineSimulationTroExample,
  getPolicyengineStructuralReformExample,
  getPolicyengineTimeSeriesExample,
  getPolicyengineTraceCliExample,
  getPolicyengineTraceExample,
  getPolicyengineTraceExportExample,
  getPolicyengineVisualizationExample,
  getPolicyengineWeightingExample,
  getPythonInstallExample,
  PYTHON_GUIDE_VERSION,
} from '@/utils/countryDocs';

const HOUSEHOLD_TOPICS = [
  { id: 'impact', label: 'Household impact' },
  { id: 'axes', label: 'Household axes' },
  { id: 'outputs', label: 'Entity outputs' },
  { id: 'variation', label: 'Variation grids' },
  { id: 'programmatic', label: 'Building situations' },
  { id: 'reforms', label: 'Household reforms' },
  { id: 'trace', label: 'Tracing calculations' },
  { id: 'chart', label: 'Charting a household' },
];

const ANALYSIS_TOPICS = [
  { id: 'setup', label: 'Datasets and setup' },
  { id: 'outputs', label: 'Entity outputs' },
  { id: 'metrics', label: 'Weights and totals' },
  { id: 'reforms', label: 'Baseline vs reform' },
  { id: 'regions', label: 'Regions and years' },
  { id: 'visualization', label: 'Decile impact chart' },
];

const REPRODUCIBILITY_TOPICS = [
  { id: 'bundle', label: 'Pin the bundle' },
  { id: 'manifests', label: 'Two-manifest architecture' },
  { id: 'trace', label: 'TRACE export' },
];

const US_ENTITY_ROWS = [
  { entity: 'person', scope: 'Individual', examples: 'employment_income, age, is_disabled, rent' },
  { entity: 'marital_unit', scope: 'Married couple or unmarried person', examples: 'joint return grouping' },
  { entity: 'tax_unit', scope: 'Tax filing unit', examples: 'income_tax, ctc_value, eitc' },
  { entity: 'spm_unit', scope: 'SPM poverty unit', examples: 'snap, housing_assistance' },
  { entity: 'family', scope: 'Related-by-blood grouping', examples: 'family-level programs' },
  { entity: 'household', scope: 'All people at one address', examples: 'household_net_income, state_fips' },
];

const UK_ENTITY_ROWS = [
  { entity: 'person', scope: 'Individual', examples: 'employment_income, age, is_disabled_for_benefits' },
  { entity: 'benunit', scope: 'Benefit unit (adult(s) + dependent children)', examples: 'universal_credit, child_benefit' },
  { entity: 'household', scope: 'All people at one address', examples: 'household_net_income, region, council_tax' },
];

const getParameterRows = (isUS) => [
  {
    kind: 'Single value',
    example: isUS
      ? 'gov.irs.credits.ctc.amount.base[0].amount'
      : 'gov.hmrc.income_tax.allowances.personal_allowance.amount',
    description: 'A scalar amount, rate, or threshold. Set a new value for a date range.',
  },
  {
    kind: 'List',
    example: isUS ? 'gov.irs.credits.refundable' : 'gov.hmrc.income_tax.adjusted_net_income_components',
    description: 'A list of values, often names of variables that qualify for a rule.',
  },
  {
    kind: 'Scale',
    example: isUS ? 'gov.irs.credits.eitc.phase_out.rate' : 'gov.hmrc.income_tax.rates.uk',
    description: 'Graduated thresholds and rates. Access via .thresholds, .rates, .amounts.',
  },
  {
    kind: 'Breakdown',
    example: isUS
      ? 'gov.irs.credits.ctc.phase_out.threshold.JOINT'
      : 'gov.dwp.universal_credit.standard_allowance.amount.SINGLE_YOUNG',
    description: 'Parameter broken down by an enum (filing status, age band, region).',
  },
];

function TopicSidebar({ items, selected, onChange }) {
  return (
    <aside className="self-start rounded-2xl border border-border-light bg-white p-4 shadow-[0_12px_28px_rgba(15,23,42,0.06)] md:sticky md:top-[calc(var(--pe-spacing-header)+1.5rem)]">
      <div className="space-y-2">
        {items.map((item, index) => {
          const isActive = item.id === selected;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors ${
                isActive
                  ? 'border-primary-600 bg-primary-600 text-white'
                  : 'border-border-light bg-bg-secondary text-text-primary hover:bg-primary-50'
              }`}
            >
              <span
                className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                  isActive ? 'bg-primary-700 text-white' : 'bg-white text-primary-700'
                }`}
              >
                {index + 1}
              </span>
              <span className="text-sm font-medium">{item.label}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

function SummaryCard({ eyebrow, title, body }) {
  return (
    <div className="rounded-2xl border border-border-light bg-bg-secondary p-5">
      <div className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-700">{eyebrow}</div>
      <h3 className="mt-2 text-xl font-semibold text-text-primary">{title}</h3>
      <p className="mt-3 text-sm text-text-secondary">{body}</p>
    </div>
  );
}

function TopicSection({
  items,
  selected,
  onChange,
  panels,
}) {
  const panel = panels[selected];
  const selectedIndex = items.findIndex((item) => item.id === selected);
  const nextItem = selectedIndex >= 0 ? items[selectedIndex + 1] : null;
  const contentRef = useRef(null);

  const handleChange = useCallback((id) => {
    onChange(id);
    requestAnimationFrame(() => {
      contentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [onChange]);

  return (
    <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-[260px_minmax(0,1fr)]">
      <TopicSidebar
        items={items}
        selected={selected}
        onChange={handleChange}
      />

      <div ref={contentRef} className="scroll-mt-20 break-words rounded-2xl border border-border-light bg-white p-6 shadow-[0_12px_28px_rgba(15,23,42,0.06)]">
        <div className="rounded-2xl border border-border-light bg-bg-secondary p-5">
          <h3 className="text-2xl font-semibold text-text-primary">{panel.title}</h3>
          <p className="mt-3 text-sm text-text-secondary">{panel.body}</p>
          {panel.reference && (
            <dl className="mt-4 grid grid-cols-1 gap-2 text-sm sm:grid-cols-[max-content_1fr] sm:gap-x-4">
              {panel.reference.map(({ term, definition }) => (
                <div key={term} className="contents">
                  <dt className="font-mono text-xs text-text-primary sm:pt-0.5">{term}</dt>
                  <dd className="text-text-secondary">{definition}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <div className="mt-6">
          {panel.blocks.map((block) => (
            <Fragment key={block.title}>
              <CodeBlock
                code={block.code}
                language={block.language}
                title={block.title}
                output={block.output}
                outputImage={block.outputImage}
                outputImageAlt={block.outputImageAlt}
              />
              {block.note && <p className="mt-2 text-sm text-text-secondary">{block.note}</p>}
            </Fragment>
          ))}
        </div>

        {nextItem && (
          <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-primary-200 bg-primary-50 p-4">
            <div className="text-sm text-text-secondary">
              Next step: {nextItem.label}
            </div>
            <button
              type="button"
              onClick={() => handleChange(nextItem.id)}
              className="inline-flex rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-700"
            >
              Continue to {nextItem.label}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function SectionHeader({ eyebrow, title, subtitle }) {
  return (
    <div className="mx-auto max-w-6xl px-6 pt-6 pb-4">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary-700">
        {eyebrow}
      </p>
      <h2 className="mt-2 text-3xl font-semibold text-text-primary">{title}</h2>
      {subtitle && (
        <p className="mt-3 max-w-3xl text-sm text-text-secondary">{subtitle}</p>
      )}
    </div>
  );
}

function ReferenceTable({ columns, rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-left text-sm">
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                className="sticky top-0 border-b border-border-light bg-bg-secondary px-4 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-secondary"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="align-top">
              {row.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className="border-b border-border-light px-4 py-3 text-text-primary"
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PythonDocsContent({ country }) {
  const isUS = country.id === 'us';
  const bundleId = `${country.id}-${PYTHON_GUIDE_VERSION}`;
  const modelVersion = isUS ? '2.230.2' : '3.11.1';
  const dataset = isUS ? 'microcosm_us_2024' : 'microcosm_uk_2024_25';
  const buildId = isUS
    ? 'populace-us-2024-3b3de63-5f8ee819d241-20261216T170247Z'
    : 'uk-frs-calibration-attempt-20261219T200441Z-ec078bb0';
  const [householdTopic, setHouseholdTopic] = useState('impact');
  const [analysisTopic, setAnalysisTopic] = useState('setup');
  const [reproTopic, setReproTopic] = useState('bundle');

  const entityRows = (isUS ? US_ENTITY_ROWS : UK_ENTITY_ROWS).map((row) => [
    <code key="entity" className="rounded bg-bg-secondary px-1.5 py-0.5 text-xs">{row.entity}</code>,
    row.scope,
    <code key="examples" className="text-xs text-text-secondary">{row.examples}</code>,
  ]);

  const householdPanels = {
    impact: {
      title: `Start with pe.${country.id}.calculate_household()`,
      body:
        'For one explicit family or household, call calculate_household with plain Python dicts. No wrapper class, no situation dictionary - keyword args for people and each entity, plus a year. The result is a typed object with one attribute per entity section.',
      blocks: [
        {
          title: `Install ${country.pythonGuidePackage} for ${country.adjective}`,
          language: 'bash',
          code: getPythonInstallExample(country),
          note: `The outputs on this page come from policyengine ${PYTHON_GUIDE_VERSION}, and newer releases may give different numbers.`,
        },
        {
          title: `${country.adjective} household impact`,
          language: 'python',
          code: getPolicyengineHouseholdImpactExample(country),
          output: isUS
            ? 'Net income: $65,249\nEITC: $5,454\nSNAP: $3,213'
            : 'HBAI net income: £42,621\nChild benefit: £2,337\nUniversal credit: £14,662',
          note: isUS
            ? 'Net income counts refundable credits, here including $14,003 of premium tax credit for Marketplace health coverage. It doesn’t subtract the premium.'
            : 'HBAI net income uses its own list of income and deductions and sets negative totals to zero, while household_net_income adds benefits to market income and subtracts taxes and pension contributions.',
        },
      ],
    },
    axes: {
      title: 'Each entity is a section of the result',
      body:
        isUS
          ? 'The result has one attribute per entity. result.person always gives a list. Pass one dict for a group entity and its section is one object. Pass a list of groups with members for marital_unit, family, spm_unit, or tax_unit and that section is a list. Give a household with children or other adults its marital units this way, because rules for couples read them.'
          : 'The result has one attribute per entity. result.person gives a list with one entry per person. The benefit unit and the household are single objects.',
      blocks: [
        {
          title: 'See which sections are lists',
          language: 'python',
          code: getPolicyengineHouseholdAxisExample(country),
          output: isUS
            ? 'people: 4\nmarital units: 3\n40000.0\n5454.2958984375\n65249.171875'
            : 'people: 4\n30000.0\n14662.0205078125\n42291.01953125',
        },
      ],
    },
    outputs: {
      title: 'Read results as attributes',
      body:
        `Outputs come back as a typed result with attribute access: result.person[0].age, ${isUS ? 'result.tax_unit.income_tax' : 'result.person[0].income_tax'}, result.household.household_net_income. Unknown variables raise with a suggested fix; misplaced inputs raise with entity hints.`,
      blocks: [
        {
          title: 'Inspect entity-level results',
          language: 'python',
          code: getPolicyengineHouseholdOutputExample(country),
          output: isUS
            ? '50000.0\n3820.0\n5914.6513671875'
            : '3486.0\n6283.021484375\n31322.62109375',
        },
      ],
    },
    variation: {
      title: 'Variation is just a loop over calculate_household',
      body:
        'Loop over input values, call calculate_household each time, and collect the entity fields you need in a DataFrame.',
      blocks: [
        {
          title: 'Vary one household template across employment-income levels',
          language: 'python',
          code: getPolicyengineHouseholdVariationExample(country),
          output: isUS
            ? ` employment_income  household_net_income        eitc   snap
                 0          23582.361328    0.000000 6015.0
             20000          43035.183594 7316.000000 3135.0
             40000          51662.859375 3923.233887  642.0
             60000          59478.546875    0.000000    0.0
             80000          79428.515625    0.000000    0.0`
            : ` employment_income  hbai_household_net_income  universal_credit  child_benefit
                 0               25573.000000      22985.599609    2337.399902
             10000               34298.957031      21711.558594    2337.399902
             20000               37862.777344      17355.781250    2337.399902
             30000               41102.777344      13395.780273    2337.399902
             40000               44342.777344       9435.780273    2337.399902`,
        },
      ],
    },
    programmatic: {
      title: 'Build household inputs programmatically',
      body:
        'The calculate_household kwargs are plain Python dicts and lists, so you can build them from a function or loop.',
      blocks: [
        {
          title: `Sweep ${isUS ? 'CTC' : 'child benefit'} over family size`,
          language: 'python',
          code: getPolicyengineProgrammaticSituationExample(country),
          output: isUS
            ? '0 children: CTC = $0\n2 children: CTC = $4,400\n4 children: CTC = $8,800'
            : '0 children: child benefit = £0\n2 children: child benefit = £2,337\n4 children: child benefit = £4,199',
        },
      ],
    },
    reforms: {
      title: 'Reforms are plain dicts: {parameter_path: value}',
      body:
        'For a parametric reform, pass a dict of parameter paths and values as reform= for calculate_household or policy= for a Simulation. Scale parameters use bracket indexing ("gov.x.rate[0]"). For structural reforms (formula swaps), use the country package\'s Microsimulation and pin the country package version yourself.',
      blocks: [
        {
          title: 'Baseline vs reform for one household (parameter-level)',
          language: 'python',
          code: getPolicyengineHouseholdReformExample(country),
          output: isUS ? 'Change in net income: $1,782' : 'Change in net income: £486',
        },
        ...(isUS ? [{
          title: 'Structural reform escape hatch (country package)',
          language: 'python',
          code: getPolicyengineStructuralReformExample(),
        }] : []),
      ],
    },
    trace: {
      title: 'Tracing calculations: drop to the country package',
      body:
        'Reach for trace when a variable came out differently than you expected and the short explanation is "because of some other variable" - the tracer walks the dependency tree down to the input leaves. policyengine.py does not expose the tracer; run the same situation through the country package\'s Simulation, set sim.trace = True before calculating, then print the computation log. Each line has the same shape:',
      reference: [
        {
          term: 'variable<period, branch> = [array]',
          definition:
            'variable name / year / simulation branch / computed values, one per entity. Indentation is dependency depth. In a full tree each branch ends in an input. A tree cut off by max_depth can end in a computed value.',
        },
        {
          term: '(default)',
          definition:
            'The active simulation branch. Stays (default) on baseline runs. Under a reform, calculations that touched the reform show up on a non-default branch, which is how you compare baseline vs. reform trees side by side.',
        },
        {
          term: 'max_depth=N',
          definition:
            'Caps how far down the tree the log prints. max_depth=1 shows only the variable you asked for; max_depth=None prints the full tree. Start shallow and widen when a specific subtree looks wrong.',
        },
      ],
      blocks: [
        {
          title: `Trace ${isUS ? 'EITC' : 'Universal Credit'} for one household`,
          language: 'python',
          code: getPolicyengineTraceExample(country),
          output: isUS
            ? `  eitc<2026, (default)> = [0.]
    eitc_eligible<2026, (default)> = [ True]
      eitc_investment_income_eligible<2026, (default)> = [ True]
      eitc_demographic_eligible<2026, (default)> = [ True]
      filer_meets_eitc_identification_requirements<2026, (default)> = [ True]
      foreign_earned_income_exclusion<2026, (default)> = [0.]
      foreign_earned_income_exclusion_gross<2026, (default)> = [0.]
      section_911_excluded_income<2026, (default)> = [0.]
      foreign_earned_income_exclusion_amount<2026, (default)> = [0.]
      foreign_housing_exclusion<2026, (default)> = [0.]
      foreign_earned_income_exclusion_allocable_deductions<2026, (default)> = [0.]
      foreign_housing_deduction<2026, (default)> = [0.]
      foreign_earned_income_exclusion_disallowed_deductions<2026, (default)> = [0.]
      eitc_marital_eligible<2026, (default)> = [ True]
    takes_up_eitc<2026, (default)> = [ True]
    eitc_maximum<2026, (default)> = [664.]
      eitc_child_count<2026, (default)> = [0]
    eitc_phased_in<2026, (default)> = [664.]
      eitc_maximum<2026, (default)> = [664.]
      eitc_phase_in_rate<2026, (default)> = [0.0765]
      eitc_earned_income<2026, (default)> = [50000.]
    eitc_reduction<2026, (default)> = [2994.21]
      eitc_earned_income<2026, (default)> = [50000.]
      adjusted_gross_income<2026, (default)> = [50000.]
      eitc_phase_out_start<2026, (default)> = [10860.]
      eitc_phase_out_rate<2026, (default)> = [0.0765]
    tax_unit_is_required_to_file<2026, (default)> = [ True]
    ...`
            : `  universal_credit<2026, (default)> = [0.]
    claims_universal_credit<2026, (default)> = [ True]
      would_claim_uc<2026, (default)> = [ True]
      claims_uc_at_legacy_closure<2026, (default)> = [False]
    universal_credit_pre_benefit_cap<2026, (default)> = [0.]
      claims_universal_credit<2026, (default)> = [ True]
      uc_maximum_amount<2026, (default)> = [5098.8]
      uc_income_reduction<2026, (default)> = [5098.8]
      forgoes_universal_credit_for_tax_free_childcare<2026, (default)> = [False]
    ...`,
        },
      ],
    },
    chart: {
      title: 'Chart a household across earnings',
      body:
        'Once you have a variation grid, dropping it into Plotly produces the sort of marginal-tax / budget-set chart used to teach how a program behaves across the earnings range. This example plots household net income and one benefit on the same axes.',
      blocks: [
        {
          title: isUS
            ? 'Household net income and EITC by employment income'
            : 'Household net income and universal credit by employment income',
          language: 'python',
          code: getPolicyengineVisualizationExample(country),
        },
      ],
    },
  };

  const analysisPanels = {
    setup: {
      title: 'Run a simulation on a representative dataset',
      body:
        `For population analysis, use a Simulation with a dataset. pe.${country.id}.ensure_datasets() is the entry point: it ${isUS ? 'reuses a cached HDF5 file for each year if the format is current and the source matches, otherwise it downloads and uprates the data' : 'returns one dataset for each year you request'}. Simulation.ensure() loads a cached result if available, otherwise runs and caches. pe.${country.id}.model supplies the pinned TaxBenefitModelVersion.${isUS ? ' In our tests, running one policy for one year on the whole US file took 20 to 25 minutes and about 15 GB of RAM, reaching 17 GB including swap. Comparing two policies used up to 30 GB including swap. A laptop with 16 GB may need swap even for one policy.' : ''}`,
      blocks: [
        {
          title: `${country.adjective} dataset-backed simulation`,
          language: 'python',
          code: getPolicyengineDatasetExample(country),
        },
        {
          title: 'From the country package to policyengine.py',
          language: 'python',
          code: getPolicyengineMicrosimAlignmentExample(country),
          output: `${bundleId}\nMicroDataFrame`,
        },
      ],
    },
    outputs: {
      title: 'Each entity has a table of outputs',
      body:
        'Variables live on one table per entity, each a MicroDataFrame with its weights attached. map_to_entity moves columns between entities.',
      blocks: [
        {
          title: 'Set up the population simulation',
          language: 'python',
          code: getPolicyengineDatasetExample(country),
        },
        {
          title: 'Inspect entity axes in the output dataset',
          language: 'python',
          code: getPolicyengineAxisExample(country),
        },
        {
          title: 'map_to_entity aggregation rules',
          language: 'python',
          code: getPolicyengineMapToAggregationExample(country),
        },
        {
          title: 'Map outputs between entities',
          language: 'python',
          code: getPolicyengineMappingExample(country),
        },
        {
          title: 'Work with tabular outputs and plain pandas',
          language: 'python',
          code: getPolicyenginePandasExample(country),
        },
      ],
    },
    metrics: {
      title: 'Aggregate, ChangeAggregate, and MicroSeries handle the weighted analysis layer',
      body:
        'Output columns are MicroSeries, so weighted sums and means stay attached to the data. Aggregate is the cleanest path for one top-line number; ChangeAggregate does the baseline-vs-reform version. Person-level enrollment questions are just weighted counts on the person table.',
      blocks: [
        {
          title: 'Set up the population simulation',
          language: 'python',
          code: getPolicyengineDatasetExample(country),
        },
        {
          title: 'Weighted sums and means',
          language: 'python',
          code: getPolicyengineWeightingExample(country),
        },
        {
          title: 'Compute a top-line aggregate',
          language: 'python',
          code: getPolicyengineAggregateExample(country),
        },
        {
          title: 'Person-level program enrollment',
          language: 'python',
          code: getPolicyengineEnrollmentExample(country),
        },
      ],
    },
    reforms: {
      title: isUS
        ? 'Compare income deciles, program totals, and Gini indices'
        : 'pe.uk.economic_impact_analysis() is the full reform-analysis workflow',
      body: isUS
        ? 'Use calculate_decile_impacts to compare net income by decile, ProgramStatistics to measure changes in selected taxes and benefits, and Inequality to calculate the Gini index before and after reform.'
        : 'Call pe.uk.economic_impact_analysis() to calculate decile impacts, programme statistics, poverty, and inequality in one call.',
      blocks: [
        {
          title: isUS ? 'Deciles, program totals, and Gini index' : 'Full reform analysis workflow',
          language: 'python',
          code: getPolicyengineEconomicImpactExample(country),
        },
        ...(isUS ? [] : [{
          title: 'Inspect program statistics',
          language: 'python',
          code: getPolicyengineProgramExample(),
        }]),
      ],
    },
    regions: {
      title: 'Compare regions and years',
      body: isUS
        ? 'Use filter_variable and filter_variable_eq on an Aggregate or ChangeAggregate to compare regions. state_code is an Enum variable on every household. Use ChangeAggregate in a year loop to see a reform’s effect on household net income in each year. The regional example filters the national dataset; the release also names a separate dataset for US states.'
        : 'Use filter_variable and filter_variable_eq on an Aggregate or ChangeAggregate to compare regions. region is an Enum variable on every UK household. Use ChangeAggregate in a year loop to see a reform’s effect on household net income in each year through 2030.',
      blocks: [
        {
          title: `${country.adjective} regional analysis`,
          language: 'python',
          code: getPolicyengineRegionalExample(country),
        },
        {
          title: `Effect of a reform on household net income, ${isUS ? '2026 to 2035' : '2026 to 2030'}`,
          language: 'python',
          code: getPolicyengineTimeSeriesExample(country),
        },
      ],
    },
    visualization: {
      title: 'Chart the distributional impact',
      body:
        'Plot the mean change in household net income by income decile using the baseline and reform simulations.',
      blocks: [
        {
          title: 'Decile impact chart (mean change in household net income)',
          language: 'python',
          code: getPolicyengineMicrosimVisualizationExample(country),
        },
      ],
    },
  };

  const reproPanels = {
    bundle: {
      title: 'Pin the bundle and save it next to every output',
      body:
        'The certified runtime bundle ties a policyengine release to a country model and dataset. At import time, the installed country package must match the bundled manifest. Pin policyengine in your requirements and save simulation.release_bundle alongside the results you publish.',
      blocks: [
        {
          title: 'Pin the release and capture the bundle',
          language: 'python',
          code: getPolicyenginePinBundleExample(country),
          output: `bundle_id: ${bundleId}
country: ${country.id}
model: policyengine-${country.id} ${modelVersion}
data: microcosm-data 0.1.0
dataset: ./data/${dataset}_year_2026.h5`,
        },
      ],
    },
    manifests: {
      title: 'Two manifest layers: data build and certified runtime',
      body:
        'Read the bundled manifest to see which model and dataset the release supports together. The data build manifest describes how the dataset was produced. The example prints fields from each manifest when available.',
      blocks: [
        {
          title: 'Read both manifests',
          language: 'python',
          code: getPolicyengineManifestExample(country),
          output: `runtime bundle: ${bundleId}
certified dataset: ${dataset}
certified model version: ${modelVersion}
data build_id: ${buildId}
compatibility basis: compatibility_checked_exact_pair${isUS ? `
data manifest build_id: ${buildId}
built with model: 2.145.3` : ''}`,
          note: !isUS && 'The data build manifest adds two lines when it’s available.',
        },
      ],
    },
    trace: {
      title: 'Emit and validate TRACE Transparent Research Objects',
      body:
        'TRACE describes analytical artifacts in JSON-LD. Simulation TROs hash the bundle TRO, reform, results, and any input, request, or runtime payloads as canonical JSON using policyengine.provenance.trace.canonical_json_bytes. Dataset and model wheel hashes cover the file bytes, as recorded in the manifest, or on PyPI for the wheel. Bundle and data release manifests use the recorded SHA-256 of their source bytes when available and canonical JSON otherwise.',
      reference: [
        {
          term: 'Bundle TRO',
          definition:
            'The composition pins the bundle manifest and certified dataset by SHA-256. It includes the data release manifest and country model wheel hashes when available.',
        },
        {
          term: 'Simulation TRO',
          definition:
            'The composition pins the bundle TRO and the results by SHA-256, plus the reform and any input, request, or runtime payload you pass. Records pe:bundleFingerprint and an optional pe:bundleTroUrl anchor so verifiers can cross-check the bundle bytes at a canonical location. Use to cite one specific run.',
        },
        {
          term: 'pe:* namespace',
          definition:
            'PolicyEngine-specific metadata on the Performance node: pe:certifiedForModelVersion, pe:compatibilityBasis (compatibility_checked_exact_pair in this release), pe:builtWithModelVersion, pe:dataBuildId, pe:certifiedBy. pe:emittedIn is "local" or "github-actions"; CI runs additionally carry pe:ciRunUrl, pe:ciGitSha, pe:ciGitRef.',
        },
        {
          term: 'TROv vocabulary',
          definition:
            'The standards-based core (https://w3id.org/trace/trov/0.1#) - TransparentResearchObject, ArtifactComposition, CompositionFingerprint, ArtifactArrangement, TransparentResearchPerformance. PolicyEngine-specific fields live under the pe: namespace so SHACL validation against the TROv shapes is unaffected.',
        },
      ],
      blocks: [
        {
          title: 'Emit a bundle TRO from Python (with graceful fallback)',
          language: 'python',
          code: getPolicyengineTraceExportExample(country),
          output: `wrote TRO to outputs/trace.tro.jsonld
country: ${country.id}`,
        },
        {
          title: 'CLI one-liners',
          language: 'bash',
          code: getPolicyengineTraceCliExample(country),
          output: isUS
            ? `# policyengine release-manifest us (excerpt)
{
  "bundle_id": "${bundleId}",
  "certification": {
    "built_with_model_git_sha": null,
    "built_with_model_version": "2.145.3",
    ...

# policyengine trace-tro us --out us.trace.tro.jsonld writes the file.
# policyengine trace-tro-validate us.trace.tro.jsonld
ok: us.trace.tro.jsonld`
            : `# policyengine release-manifest uk (excerpt)
{
  "bundle_id": "${bundleId}",
  "certification": {
    "built_with_model_git_sha": null,
    "built_with_model_version": "2.180.0",
    ...

# policyengine trace-tro uk --out uk.trace.tro.jsonld writes the file.
# policyengine trace-tro-validate uk.trace.tro.jsonld
ok: uk.trace.tro.jsonld`,
        },
        {
          title: 'Chain a simulation TRO onto a bundle TRO',
          language: 'python',
          code: getPolicyengineSimulationTroExample(country),
          output: `bundle fingerprint: ${isUS ? 'e4cffb0f201ea691' : 'aea6d1662ffb35a9'} ...
policyengine version: ${PYTHON_GUIDE_VERSION}
wrote simulation TRO to outputs/${country.id}-simulation-tro/${country.id}.simulation.trace.tro.jsonld`,
        },
      ],
    },
  };

  return (
    <>
      <section className="px-6 pb-8">
        <div className="mx-auto max-w-6xl rounded-3xl border border-border-light bg-white p-6 shadow-[0_16px_40px_rgba(15,23,42,0.08)] md:p-8">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary-700">
            Core concepts
          </p>
          <p className="mt-3 text-lg text-text-secondary">
            The Python guide follows the unified <code className="rounded bg-bg-secondary px-1.5 py-0.5 text-base">{country.pythonGuidePackage}</code>{' '}
            package. Four concepts show up throughout the workflow:
          </p>

          <div className="mt-6 grid gap-4 break-words sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border-light bg-bg-secondary p-5">
              <h3 className="text-lg font-semibold text-text-primary">Household calculator</h3>
              <p className="mt-2 text-sm text-text-secondary">
                Call <code className="rounded bg-white px-1 py-0.5 text-xs">pe.{country.id}.calculate_household(...)</code>{' '}
                with plain Python dicts. The typed result holds each entity’s main variables, and <code className="rounded bg-white px-1 py-0.5 text-xs">extra_variables</code> adds any others you name.
              </p>
            </div>
            <div className="rounded-2xl border border-border-light bg-bg-secondary p-5">
              <h3 className="text-lg font-semibold text-text-primary">Datasets</h3>
              <p className="mt-2 text-sm text-text-secondary">
                Use <code className="rounded bg-white px-1 py-0.5 text-xs">pe.{country.id}.ensure_datasets()</code>{' '}
                to load representative microdata, then feed it into <code className="rounded bg-white px-1 py-0.5 text-xs">Simulation</code>.
              </p>
            </div>
            <div className="rounded-2xl border border-border-light bg-bg-secondary p-5">
              <h3 className="text-lg font-semibold text-text-primary">Reforms as dicts</h3>
              <p className="mt-2 text-sm text-text-secondary">
                A reform is a <code className="rounded bg-white px-1 py-0.5 text-xs">{`{"param.path": value}`}</code>{' '}
                dict. Same shape for <code className="rounded bg-white px-1 py-0.5 text-xs">reform=</code>{' '}
                (household) and <code className="rounded bg-white px-1 py-0.5 text-xs">policy=</code>{' '}
                (microsim).
              </p>
            </div>
            <div className="rounded-2xl border border-border-light bg-bg-secondary p-5">
              <h3 className="text-lg font-semibold text-text-primary">Outputs</h3>
              <p className="mt-2 text-sm text-text-secondary">
                <code className="rounded bg-white px-1 py-0.5 text-xs">Aggregate</code>,{' '}
                <code className="rounded bg-white px-1 py-0.5 text-xs">ChangeAggregate</code>, and{' '}
                <code className="rounded bg-white px-1 py-0.5 text-xs">
                  {isUS ? 'calculate_decile_impacts()' : 'pe.uk.economic_impact_analysis()'}
                </code>{' '}
                turn simulations into analysis.
              </p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-lg font-semibold text-text-primary">{country.adjective} entity hierarchy</h3>
              <p className="mt-2 text-sm text-text-secondary">
                Outputs come back at the entity level where a variable is defined. Everything else is a mapping operation.
              </p>
              <div className="mt-3 overflow-hidden rounded-2xl border border-border-light">
                <ReferenceTable
                  columns={['Entity', 'Scope', 'Example variables']}
                  rows={entityRows}
                />
              </div>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-text-primary">Parameter types</h3>
              <p className="mt-2 text-sm text-text-secondary">
                Every reform target is a parameter. Knowing which shape a parameter has tells you how to reference it in a <code className="rounded bg-bg-secondary px-1 py-0.5 text-xs">Policy</code>.
              </p>
              <div className="mt-3 space-y-3">
                {getParameterRows(isUS).map((row) => (
                  <div
                    key={row.kind}
                    className="rounded-2xl border border-border-light bg-bg-secondary p-4"
                  >
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="text-sm font-semibold text-text-primary">{row.kind}</span>
                      <code className="break-all rounded bg-white px-1.5 py-0.5 text-xs text-text-secondary">
                        {row.example}
                      </code>
                    </div>
                    <p className="mt-2 text-sm text-text-secondary">{row.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="household-analysis" className="px-6 pb-10">
        <SectionHeader
          eyebrow="Simulation"
          title="Household-level analysis"
          subtitle={`Per-household calculations with pe.${country.id}.calculate_household: reforms, variation grids, programmatic builders, tracing, and charts.`}
        />
        <div className="mx-auto max-w-6xl">
          <TopicSection
            items={HOUSEHOLD_TOPICS}
            selected={householdTopic}
            onChange={setHouseholdTopic}
            panels={householdPanels}
          />
        </div>
      </section>

      <section id="microsimulation-analysis" className="px-6 pb-10">
        <SectionHeader
          eyebrow="Microsimulation"
          title="Population-level analysis"
          subtitle="Aggregate estimates over calibrated microdata: weighted totals, baseline-vs-reform impacts, regional slices, and distributional charts."
        />
        <div className="mx-auto max-w-6xl">
          <TopicSection
            items={ANALYSIS_TOPICS}
            selected={analysisTopic}
            onChange={setAnalysisTopic}
            panels={analysisPanels}
          />
        </div>
      </section>

      <section id="reproducibility" className="px-6 pb-10">
        <SectionHeader
          eyebrow="Reproducibility"
          title="Pin, verify, export"
          subtitle="A policyengine.py release pins a country model to an exact certified data artifact. Pin the bundle in requirements, verify the two manifest layers, and emit a TRACE TRO for citations."
        />
        <div className="mx-auto max-w-6xl">
          <TopicSection
            items={REPRODUCIBILITY_TOPICS}
            selected={reproTopic}
            onChange={setReproTopic}
            panels={reproPanels}
          />
        </div>
      </section>

      <section id="advanced-notes" className="px-6 pb-16">
        <div className="mx-auto max-w-4xl rounded-3xl border border-border-light bg-white p-6 shadow-[0_16px_40px_rgba(15,23,42,0.08)] md:p-8">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary-700">
            References
          </p>
          <h2 className="mt-2 text-3xl font-semibold text-text-primary">
            Where to go after the walkthrough
          </h2>
          <p className="mt-3 text-sm text-text-secondary">
            The model explorer, the policyengine.py repo, and the release-bundle docs are the three sources of truth. Use the quick-reference block below to check the bundle attached to any simulation you have already run.
          </p>
          <div className="mt-6">
            <CodeBlock
              code={getPolicyengineReleaseBundleExample()}
              language="python"
              title="Inspect the certified runtime bundle"
              output={`{'bundle_id': '${bundleId}', 'country_id': '${country.id}', 'policyengine_version': '${PYTHON_GUIDE_VERSION}', 'model_package': 'policyengine-${country.id}', 'model_version': '${modelVersion}', 'data_package': 'microcosm-data', 'data_version': '0.1.0', 'certified_data_build_id': '${buildId}', 'compatibility_basis': 'compatibility_checked_exact_pair', ...}`}
            />
          </div>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            <SummaryCard
              eyebrow="Model explorer"
              title="Variables and parameters"
              body="Use the model explorer after the walkthrough when you need exact variable names or parameter paths."
            />
            <SummaryCard
              eyebrow="Reproducibility"
              title="Release bundles"
              body="The release-bundles doc describes the two-manifest layer, the fingerprint compatibility rule, and artifact states."
            />
            <SummaryCard
              eyebrow="Examples"
              title="Working scripts"
              body="The checked-in examples in policyengine.py are the best place to look when you need a longer end-to-end pattern or paper-style reproduction."
            />
          </div>

          <div className="mt-8 flex flex-wrap gap-4">
            <a
              href={country.modelParametersUrl}
              className="inline-flex rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white"
            >
              Explore variables and parameters
            </a>
            <a
              href={country.pythonGuideRepoUrl}
              className="inline-flex rounded-lg bg-text-primary px-4 py-2 text-sm font-medium text-white"
            >
              Open {country.pythonGuidePackage}
            </a>
            <a
              href={country.pythonGuideReleaseBundlesUrl}
              className="inline-flex rounded-lg border border-border-light px-4 py-2 text-sm font-medium text-text-primary"
            >
              Open release-bundle docs
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
