# JobAgent

An AI-assisted job search app. You sign in with Google, upload your resume, say what role you want and where, and an agent goes off and finds openings that fit. It searches several job boards, removes duplicates, scores each job against your resume and shows you which ones are worth your time.

I built it because job hunting usually means opening the same five sites every morning, retyping the same search and skimming through dozens of postings that are obviously wrong. I wanted something that does the boring part and tells me *why* a job is or isn't a good match.

It never applies to anything on your behalf. It finds and ranks jobs, and you always apply yourself on the original posting.

## What it does

- **Reads your resume.** Upload a PDF and it pulls out your skills, years of experience and past roles. You can edit any of it if it got something wrong.
- **Searches for you.** Give it a role, one to three locations and your experience. Remote jobs are always searched too. The agent (Gemini) decides which searches to run, for example "Full Stack Developer", "MERN Developer" and "React Node.js Developer", and widens the search if it doesn't find enough good matches.
- **Shows its work live.** While a search runs you can watch each step as it happens: which query it ran, how many jobs came back, how many duplicates it dropped.
- **Scores every job.** Each job gets a match score out of 100, a short reason, and a list of the skills you have and the ones you're missing.
- **Filters and sorting.** You can filter by minimum score, location and whether the salary is listed, and sort by match or by date. Filters are kept in the URL, so a reload doesn't lose them.
- **My jobs board.** Save jobs and move them through Saved, Applied, Interview and Rejected, with your own notes on each one.
- **Cover letters.** Drafts a letter for a specific job using only what's actually in your resume. You can edit it, copy it, or export it straight to Google Docs.
- **History.** Every past search is kept, so you can reopen its results or its activity log without searching again.

## Tech stack

**Frontend:** React 19, Vite, React Router, SCSS modules

**Backend:** Node.js, Express 5 in an MVC structure, MongoDB with Mongoose

**Auth:** Google OAuth through Passport, with sessions stored in MongoDB

**AI:** Google Gemini, using function calling for the agent and structured output for scoring

**Job data:** JSearch on RapidAPI, behind a small MCP server

**Other services:** Cloudinary for resume PDFs, the Google Drive API for Docs export

## How the search agent works

The interesting part of the project is how the agent gets its data. Job search is exposed as a tool through an **MCP server** (`server/src/mcp-servers/job-search`). The agent never talks to the job API directly. It only sees the tools the MCP server offers (`search_jobs` and `get_job_details`) and decides when and how to call them.

A typical run goes like this:

1. Gemini gets your target role, your locations and resume summary, and plans searches for every location plus remote jobs. If the first plan leaves a location (or remote) out, the backend sends it back to be planned again.
2. Each search goes through the MCP server, which calls JSearch and returns cleaned-up results.
3. The backend validates the results, drops duplicates, scores the jobs in small batches and saves them. Gemini doesn't get the raw job list back, only a short summary such as "9 new jobs, 3 strong matches, AWS is a common missing skill".
4. If there are fewer than 5 strong matches, the agent tries broader queries, for up to 3 rounds.
5. Every step is streamed to the browser over Server-Sent Events.

The backend enforces hard limits: 3 rounds per search, plus a tool-call and time budget that grows with the number of locations (from 18 calls and 2.5 minutes for one location up to 26 calls and 4 minutes for three). You can also cancel a search at any time, and everything found up to that point is kept.

Because the MCP server is a separate package with no backend imports, you can also plug it into other MCP clients such as Claude Desktop or Cursor (see its own README).

## Project structure

```
job-agent/
├── client/                  React app
│   └── src/
│       ├── api/             API calls, one file per resource
│       ├── components/      UI grouped by feature (jobs, search, resume, ...)
│       ├── pages/           one file per route
│       ├── hooks/           auth, resume, live search stream, filters
│       └── styles/          design tokens and base styles
└── server/                  Express API
    ├── src/
    │   ├── config/          env validation, database, sessions, passport
    │   ├── models/          Mongoose schemas
    │   ├── controllers/     request handling
    │   ├── services/        business logic, Gemini, Cloudinary, Google Docs
    │   ├── routes/
    │   ├── middlewares/     auth, CSRF, validation, rate limits, errors
    │   ├── agent/           the agent loop, prompts and MCP client
    │   └── mcp-servers/
    │       └── job-search/  the MCP server
    ├── scripts/seed.js      demo data
    └── tests/
```

## Running it locally

### What you need

- Node.js 22 or newer
- MongoDB, either installed locally or a free Atlas cluster
- API keys for:
  - Google Cloud (OAuth client)
  - Google AI Studio (Gemini)
  - Cloudinary
  - RapidAPI (subscribe to JSearch; the free tier is fine for trying it out)

### 1. Install dependencies

```bash
cd server
npm install
cd ../client
npm install
```

### 2. Set up Google OAuth

In the Google Cloud Console:

1. Create a project, then set up the **OAuth consent screen** (External). Add yourself as a test user and add the scopes `openid`, `email`, `profile` and `https://www.googleapis.com/auth/drive.file`.
2. Enable the **Google Drive API**. Docs export needs it.
3. Create an **OAuth client ID** of type Web application:
   - Authorized JavaScript origin: `http://localhost:5173`
   - Redirect URIs: `http://localhost:5173/auth/google/callback` and `http://localhost:5173/auth/google/docs/callback`

The redirect URIs point at the Vite dev server on purpose. Vite proxies `/auth` and `/api` to the backend, so the login cookie stays on one origin.

### 3. Environment variables

Create a `.env` file in `server/` and another in `client/`, and fill them in as shown below. Both are gitignored, so your keys are never committed.

In `server/.env`:

```
NODE_ENV=development
PORT=4000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/job-agent

SESSION_SECRET=            # any random string, 32+ characters
TOKEN_ENCRYPTION_KEY=      # exactly 64 hex characters, different from the session secret

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:5173/auth/google/callback
GOOGLE_DOCS_CALLBACK_URL=http://localhost:5173/auth/google/docs/callback

GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

RAPIDAPI_KEY=
RAPIDAPI_JSEARCH_HOST=jsearch.p.rapidapi.com
```

To generate the two secrets, run this twice:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

In `client/.env`:

```
VITE_API_BASE_URL=http://localhost:4000
```

If anything is missing or in the wrong format, the server won't start. It tells you which variable is the problem (never the value).

### 4. Start it

Open two terminals:

```bash
# terminal 1
cd server
npm run dev
```

```bash
# terminal 2
cd client
npm run dev
```

Then go to http://localhost:5173 and sign in.

### Useful commands

Run these from the `server` folder:

| Command | What it does |
| --- | --- |
| `npm test` | Runs the unit and security tests. They need no database or keys. |
| `npm run seed -- --email you@gmail.com` | Fills your account with demo searches, jobs and a cover letter. Sign in once first. |
| `npm run seed -- --email you@gmail.com --reset` | Removes the demo data again. |
| `npm run mcp:job-search` | Opens the MCP Inspector so you can try the job search tool on its own. |

## Security

I wanted this to be safe to actually use with a real resume and a real Google account, so a fair amount of effort went here:

- Sessions are stored server-side, in `httpOnly` cookies that are `secure` in production. The session is regenerated on every login.
- Every request that changes data checks the request origin and a CSRF token.
- All input is validated with zod, and request bodies are sanitized against NoSQL injection.
- Every database query is scoped to the signed-in user. Asking for someone else's data gets a 404.
- Resume uploads must be real PDFs: the mimetype, the extension and the file's first bytes are all checked, with a 5 MB limit. They're stored as private files and opened through short-lived signed links.
- Google Docs tokens are encrypted at rest (AES-256-GCM) and never sent to the browser. The app only asks for access to files it creates.
- Resume text and job descriptions are treated as untrusted when sent to Gemini, so text inside a job posting can't steer the agent. Everything the model returns is validated before it's used.
- There are rate limits on login, searches, AI drafts, uploads and exports, and only one search can run per user at a time.
- Tokens, cookies and resume text are never written to the logs.

## Running with Docker

The repo includes a Docker setup for the whole app:

| File | What it does |
| --- | --- |
| `server/Dockerfile` | Node API image. The MCP job-search server runs inside it as a child process. |
| `client/Dockerfile` | Builds the React app and serves it with nginx. |
| `client/nginx.conf.template` | Serves the app and forwards `/api` and `/auth` to the API, so everything is on one origin. |
| `docker-compose.yml` | Runs MongoDB, the API and the client together. |
| `server/.dockerignore`, `client/.dockerignore` | Keep `.env` files and `node_modules` out of the images. |

Your `.env` files are **never copied into the images**. Compose reads `server/.env` when the container starts, so images you push to Docker Hub contain no secrets.

### Start it

With Docker Desktop running, from the `job-agent` folder:

```bash
docker compose up -d --build
```

Then open http://localhost:5173. It uses the same port as `npm run dev`, so your `CLIENT_URL` and Google OAuth redirect URIs work unchanged. Stop the Vite dev server first, because both use port 5173.

- Compose starts its own MongoDB and points the API at it. To use Atlas instead, set `MONGODB_URI_DOCKER` to your Atlas URI before starting.
- Logs: `docker compose logs -f server`
- Demo data: `docker compose exec server node scripts/seed.js --email you@gmail.com`
- Stop: `docker compose down` (add `-v` to also delete the database volume)

Keep `NODE_ENV=development` in `server/.env` when running on plain `http://localhost`. With `production`, cookies are marked secure and are only sent over HTTPS, so login would not work without HTTPS.

### Push the images to Docker Hub

1. Create the repositories `job-agent-server` and `job-agent-client` on Docker Hub, or let the first push create them.
2. Log in, then build and push. Replace `your-username` with your Docker Hub username.

```bash
docker login
```

PowerShell:

```powershell
$env:DOCKERHUB_USERNAME = "your-username"
$env:TAG = "1.0.0"
docker compose build server client
docker compose push server client
```

Bash:

```bash
export DOCKERHUB_USERNAME=your-username TAG=1.0.0
docker compose build server client
docker compose push server client
```

This pushes `your-username/job-agent-server:1.0.0` and `your-username/job-agent-client:1.0.0`. Leave out `TAG` to push `latest`. Push only `server` and `client`, because `mongo` is the official image.

To run the pushed images on another machine, copy `docker-compose.yml` and a `server/.env` there, set the same `DOCKERHUB_USERNAME` and `TAG`, then run `docker compose pull` and `docker compose up -d`.

## Deploying

The app deploys as **one service**: the root `Dockerfile` builds the React app and the Node API serves it (`server/src/frontend.js`), so the page, `/api` and `/auth` share one origin, which the login cookie relies on.

### Render

`render.yaml` is a Render Blueprint for that single web service. In the Render dashboard choose **New → Blueprint**, pick this repo and fill in the secrets it asks for (the same values as `server/.env`). `CLIENT_URL` and the Google callback URLs default to the service's own Render URL, so they don't need to be set. Then add that URL to the Google OAuth client: JavaScript origin `https://<service>.onrender.com`, redirect URIs `https://<service>.onrender.com/auth/google/callback` and `https://<service>.onrender.com/auth/google/docs/callback`. MongoDB Atlas must allow connections from anywhere (`0.0.0.0/0`), because Render has no fixed IP.

### Anywhere else

- Build and run the root `Dockerfile` (`docker build -t job-agent .`) with the variables from `server/.env` and `NODE_ENV=production`, behind HTTPS.
- Set `CLIENT_URL` to the public URL; the Google callback URLs default to `<CLIENT_URL>/auth/google/callback` and `<CLIENT_URL>/auth/google/docs/callback`.
- Run a single instance. Live search updates are held in memory, so several instances would need a shared message queue first.

## Common problems

**"Invalid environment configuration" on startup:** a variable in `server/.env` is missing or malformed. The error lists which ones.

**`redirect_uri_mismatch` from Google:** the callback URLs in `.env` have to match the ones in the Google Cloud Console exactly.

**Searches fail straight away:** check your RapidAPI key and that you're subscribed to JSearch. `npm run mcp:job-search` is a quick way to test it on its own.

**"Resume unreadable":** the PDF is a scanned image with no text in it. Export it again from Word or Google Docs as a normal PDF.

**Docs export says the Drive API isn't enabled:** enable it in the same Google Cloud project as your OAuth client.

## What I'd add next

- Email alerts when a saved search finds new strong matches
- More job sources as extra MCP servers. The agent already discovers tools from `mcp.config.json`.
- Interview prep notes generated from the job description