'use client';

import CodeBlock from './CodeBlock';
import { getAccessModeOption } from './accessModes';
import {
  getDockerCurlRequest,
  getHostedCurlRequest,
} from '@/utils/countryDocs';

export default function RequestSection({ country, accessMode }) {
  const selectedMode = getAccessModeOption(accessMode, country);

  return (
    <section id="making-requests" className="py-16 border-b border-border-light">
      <div className="max-w-4xl mx-auto px-6">
        <h2 className="text-3xl font-bold text-text-primary mb-6">Running a calculation</h2>
        <p className="text-text-secondary mb-4 text-lg">
          Both API paths expect a JSON object with a <code className="bg-gray-100 px-1.5 py-0.5 rounded text-sm">household</code>{' '}
          field. Set each requested output to <code className="bg-gray-100 px-1.5 py-0.5 rounded text-sm">null</code> for its period.
          The top-level <code className="bg-gray-100 px-1.5 py-0.5 rounded text-sm">result</code> field echoes
          the household with those outputs filled in when the model can calculate them.
        </p>
        <p className="text-sm text-text-tertiary mb-6">
          Current access path:{' '}
          <span className="inline-flex items-center rounded-full bg-primary-50 px-2.5 py-1 font-medium text-primary-700">
            {selectedMode.label}
          </span>
        </p>

        {accessMode === 'rest' ? (
          <>
            <p className="text-text-secondary mb-4">
              Send a POST request to the hosted calculate endpoint with your household object and a bearer token.
            </p>
            <div className="p-4 rounded-lg bg-primary-50 border border-primary-200 mb-6">
              <code className="text-sm font-mono font-semibold text-primary-800">
                POST {country.hostedCalculateUrl}
              </code>
            </div>
            <CodeBlock code={getHostedCurlRequest(country)} language="curl" title="Hosted API request" />
          </>
        ) : accessMode === 'docker' ? (
          <>
            <p className="text-text-secondary mb-4">
              Send the same POST request to your local or self-hosted container. The public Docker image does not
              require authentication by default.
            </p>
            <div className="p-4 rounded-lg bg-primary-50 border border-primary-200 mb-6">
              <code className="text-sm font-mono font-semibold text-primary-800">
                POST {country.dockerCalculateUrl}
              </code>
            </div>
            <CodeBlock code={getDockerCurlRequest(country)} language="curl" title="Docker request" />
          </>
        ) : null}
      </div>
    </section>
  );
}
