# job-search MCP server

A standalone [Model Context Protocol](https://modelcontextprotocol.io) server that searches
live job openings and returns them in one normalized, de-duplicated shape. It works with any
MCP client (this project's Gemini agent, Claude Desktop, Cursor, MCP Inspector).

- Transport: stdio
- Data source: [JSearch](https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch) on RapidAPI
  (aggregates LinkedIn, Indeed, Glassdoor, Naukri, company career pages and more)
- No database, no user data, no imports from the parent project

## Setup

1. Subscribe to JSearch on RapidAPI (a free tier exists) and copy your key.
2. Set the two variables below in a `.env` file:

```
RAPIDAPI_KEY=<your RapidAPI key>
RAPIDAPI_JSEARCH_HOST=jsearch.p.rapidapi.com
```

Inside this project they are already in `server/.env`, so nothing extra is needed: the backend
passes them to the server, and `npm run mcp:job-search` (run from `server/`) reads `server/.env`.
Only when using this server on its own, outside the project, run `npm install` here and create a
`.env` next to `server.js`.

Requires Node.js 20.12+ (uses `process.loadEnvFile`, which reads `.env` from the current working
directory). Environment variables passed by the client take precedence over `.env`.

## Test with MCP Inspector

Inside this project, run this from the `server/` folder (it uses `server/.env`):

```bash
npm run mcp:job-search
```

When using the server on its own, run `npm run inspect` in this folder instead (it uses the `.env` here).

Open the URL it prints, click **Connect**, then **Tools → List Tools**. Run `search_jobs` with
e.g. `{ "query": "Node.js Developer", "location": "Bangalore", "country": "in" }`.

## Tools

### `search_jobs`

| Argument | Type | Notes |
|---|---|---|
| `query` | string (required) | Job title/keywords, without the location |
| `location` | string | City/region or "Remote" |
| `country` | string | ISO 2-letter code (`in`, `us`, `gb`, ...). Defaults to `us` at the API |
| `experienceYears` | number | Filters by level; omit to broaden |
| `page` | integer 1-5 | Next page of the same query |
| `remoteOnly` | boolean | Remote jobs only |
| `datePosted` | `all` \| `today` \| `3days` \| `week` \| `month` | Recency filter |

Returns `{ query, location, page, count, duplicatesRemoved, sources, jobs }`. Descriptions are
capped at 1,500 characters.

### `get_job_details`

`{ externalId }` (as returned by `search_jobs`, e.g. `"jsearch:abc123"`) → `{ job }` with the
full description.

### Job shape

```json
{
  "externalId": "jsearch:abc123",
  "title": "Node.js Developer",
  "company": "Acme",
  "companyLogo": "https://…",
  "location": "Bengaluru, Karnataka, IN",
  "isRemote": false,
  "postedAt": "2026-12-01T08:00:00.000Z",
  "salary": "INR 1.2M–1.8M / year",
  "employmentType": "FULLTIME",
  "source": { "name": "LinkedIn", "domain": "linkedin.com" },
  "applyUrl": "https://…",
  "description": "…",
  "descriptionTruncated": true,
  "dedupeKey": "acme|node js developer|bengaluru karnataka in"
}
```

`salary` is `null` when the listing does not disclose it.

### Errors

Problems are returned as MCP tool errors (`isError: true`) with JSON text
`{ "error": "...", "retryable": true|false }`, for example quota exceeded, invalid key or
timeout. The server never crashes on an API failure.

## Use from Claude Desktop or Cursor

Claude Desktop (`claude_desktop_config.json`) and Cursor (`.cursor/mcp.json`) use the same format:

```json
{
  "mcpServers": {
    "job-search": {
      "command": "node",
      "args": ["/absolute/path/to/job-search/server.js"],
      "env": {
        "RAPIDAPI_KEY": "<your key>",
        "RAPIDAPI_JSEARCH_HOST": "jsearch.p.rapidapi.com"
      }
    }
  }
}
```

## Adding another job source

Create `adapters/<source>.adapter.js` exporting `SOURCE_ID`, `searchJobs(params)` and
`getJobDetails(id)` that return the normalized job shape (helpers in `adapters/normalize.js`),
then register it in `SOURCES` in `server.js`. Tool names and arguments do not change; results
from all sources are merged and de-duplicated.
