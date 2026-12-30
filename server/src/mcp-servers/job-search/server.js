#!/usr/bin/env node
// job-search MCP server (stdio). Standalone: no imports from the rest of the backend,
// no database, no user data. Needs only RAPIDAPI_KEY and RAPIDAPI_JSEARCH_HOST.
//
// IMPORTANT: stdout carries the MCP protocol. Log with console.error only.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import * as jsearch from './adapters/jsearch.adapter.js';
import { DESCRIPTION_LIMIT, SourceError, dedupeJobs } from './adapters/normalize.js';

// Allow `npm start` / MCP Inspector to pick up a local .env; explicit env vars win.
if (!process.env.RAPIDAPI_KEY) {
  try {
    process.loadEnvFile();
  } catch {
    /* no .env file: rely on the environment */
  }
}

// Job sources. Add a new adapter here (same normalized Job shape) and the tools stay unchanged.
const SOURCES = { [jsearch.SOURCE_ID]: jsearch };

const server = new McpServer({ name: 'job-search', version: '1.0.0' });

const ok = (payload) => ({ content: [{ type: 'text', text: JSON.stringify(payload) }] });

function toolError(err) {
  const known = err instanceof SourceError;
  if (!known) console.error('[job-search] unexpected error:', err?.message);
  const payload = {
    error: known ? err.message : 'Unexpected error in the job-search server.',
    retryable: known ? err.retryable : false,
  };
  return { isError: true, content: [{ type: 'text', text: JSON.stringify(payload) }] };
}

server.registerTool(
  'search_jobs',
  {
    title: 'Search job openings',
    description:
      'Searches live job openings from job boards (LinkedIn, Indeed, Glassdoor, Naukri, company sites and more). ' +
      'Returns up to ~10 jobs per page with title, company, location, salary, posting date, source, apply link and a ' +
      `description trimmed to ${DESCRIPTION_LIMIT} characters. Duplicates (same company, title and location) are removed. ` +
      'Use a short, specific job-title style query such as "Node.js Developer" or "Backend Engineer"; put the city in ' +
      '`location`, not in `query`. Always set `country` to match the location, otherwise results default to the USA. ' +
      'Omit `experienceYears` to broaden a search that returns too few jobs.',
    inputSchema: {
      query: z.string().trim().min(2).max(120).describe('Job title or keywords, e.g. "React Developer". Do not include the location.'),
      location: z.string().trim().min(2).max(100).optional().describe('City or region, e.g. "Bangalore". Leave out for remote searches.'),
      country: z
        .string()
        .regex(/^[A-Za-z]{2}$/)
        .optional()
        .describe('ISO 3166-1 alpha-2 country code of the location, e.g. "in" for India, "us", "gb", "de". Defaults to "us".'),
      experienceYears: z
        .number()
        .min(0)
        .max(60)
        .optional()
        .describe('Candidate years of experience; filters to roles of that level. Leave out to include all levels.'),
      page: z.number().int().min(1).max(5).optional().describe('Results page, 1-5. Use page 2+ for more results of the same query.'),
      remoteOnly: z.boolean().optional().describe('Only remote jobs.'),
      datePosted: z.enum(['all', 'today', '3days', 'week', 'month']).optional().describe('Only jobs posted within this period.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async (args) => {
    try {
      const page = args.page ?? 1;
      const results = await Promise.all(
        Object.values(SOURCES).map((source) => source.searchJobs({ ...args, page, descriptionLimit: DESCRIPTION_LIMIT })),
      );
      const { jobs, duplicatesRemoved } = dedupeJobs(results.flat());
      return ok({
        query: args.query,
        location: args.location ?? null,
        page,
        count: jobs.length,
        duplicatesRemoved,
        sources: [...new Set(jobs.map((j) => j.source.name))],
        jobs,
      });
    } catch (err) {
      return toolError(err);
    }
  },
);

server.registerTool(
  'get_job_details',
  {
    title: 'Get job details',
    description:
      'Returns the full details of one job, including the complete (untrimmed) description. ' +
      'Pass the `externalId` exactly as returned by search_jobs (e.g. "jsearch:abc123").',
    inputSchema: {
      externalId: z.string().trim().min(3).max(1000).describe('The job externalId from search_jobs.'),
      country: z.string().regex(/^[A-Za-z]{2}$/).optional().describe('Country code used in the original search.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ externalId, country }) => {
    try {
      const separator = externalId.indexOf(':');
      const source = SOURCES[externalId.slice(0, separator)];
      if (separator < 1 || !source) throw new SourceError(`Unknown job id "${externalId}". Use an externalId returned by search_jobs.`);

      const job = await source.getJobDetails(externalId.slice(separator + 1), { country });
      if (!job) throw new SourceError('This job was not found. It may have been removed by the employer.');
      return ok({ job });
    } catch (err) {
      return toolError(err);
    }
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('[job-search] MCP server running on stdio');

const shutdown = async () => {
  await server.close().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.stdin.on('close', shutdown); // parent process went away
