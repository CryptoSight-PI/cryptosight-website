Quick, high-signal guidance for automated agents working on this repo.
Purpose
- Prevent obvious mistakes and save time: exact start commands, env behaviour, DB setup, and tool quirks.
Where to run
- The runnable project is in web-data-viz/ (entrypoint: web-data-viz/app.js). Run commands from that directory.
Start / dev commands (exact)
- Install deps: cd web-data-viz && npm install
- Start with Tailwind watching (recommended for local dev): npm run start
- This uses concurrently to run node app.js and the Tailwind CLI watcher.
- Run with automatic restarts only (nodemon, no Tailwind watch): npm run dev
Environment selection (important, non-obvious)
- The app decides which .env file to load based on a hard-coded variable at the top of app.js:
  - app.js contains a literal: var ambiente_processo = 'desenvolvimento'
  - If set to 'desenvolvimento' the code will try to load .env.dev; if 'producao' it will load .env
  - If .env.dev is missing the server will still run; app.js also attempts to load CHAVE_GEMINI from .env as a fallback when needed.
  - To switch environments change that literal in app.js.
- Note: config.js reads process.env.AMBIENTE_PROCESSO and expects exactly "desenvolvimento" or "producao"; if that value is missing or different the DB helper will reject.
- The .env and .env.dev files already contain AMBIENTE_PROCESSO and DB/APP settings. If your DB password contains special characters keep the quotes as in the provided files.
Database
- The project connects to MySQL using credentials from the chosen .env file (see src/database/config.js).
- Schema / table creation script: web-data-viz/src/database/script-tabelas.sql — run this on the target MySQL server before using the app.
- Typical quick local setup (example):
- Create a database matching DB_DATABASE and a user matching DB_USER/DB_PASSWORD in .env.dev, then import the SQL file.
Tailwind / CSS
- The start script runs @tailwindcss/cli to watch and compile public/css/style.css -> public/css/output.css. If you edit Tailwind sources, run npm run start (not npm run dev) to keep the watcher running.
Docker
- There is a Dockerfile at web-data-viz/Dockerfile. It uses node:22 and exposes port 3333. The container runs npm start.
- If you run the image, ensure the container environment and port match the .env (or modify app.js to load the desired .env file).
Runtime notes / gotchas
- Entrypoint: web-data-viz/app.js — static files are served from web-data-viz/public
- If you change the environment, confirm process.env.AMBIENTE_PROCESSO matches one of the accepted values ("desenvolvimento" or "producao"). The DB wrapper enforces that.
- start runs two processes (node + tailwind) using concurrently; logs will be interleaved.
- dev uses nodemon but does NOT start Tailwind watch; CSS changes won't be rebuilt unless you run the Tailwind CLI separately.
- Node version: Dockerfile targets Node 22 — use a similar major version locally to avoid runtime differences.
Where to look for more context
- Main app: web-data-viz/app.js
- DB helper and connection: web-data-viz/src/database/config.js
- SQL schema: web-data-viz/src/database/script-tabelas.sql
- Scripts & dependencies: web-data-viz/package.json
WebSocket support (optional)
- A new client skeleton exists at web-data-viz/public/js/noc-ws.js. It is a small wrapper that
  connects to a WebSocket endpoint (default ws://localhost:3333/ws) and emits messages
  received from the server. It is NOT enabled by default in the UI; the current dashboard
  continues to use polling. The WS client is provided so a future change can swap polling
  for push updates with minimal code changes.

How to enable WS later (notes for the next engineer)
- The WS client exposes window.nocWs.connectNocWebSocket({url, onMessage, onOpen, onClose}).
- The server should emit messages with a JSON payload containing a `type` field
  (e.g. 'kpi', 'eficiencia', 'medicao') and a `data` field with the same shape the
  polling endpoints currently return. Example payloads:
  - { type: 'kpi', data: { shares_aceitos: 123, pct_shares_rejeitados: 2.3, ... } }
  - { type: 'eficiencia', data: [ { timestamp_medicao: '...', hashrate: 12, ... }, ... ] }
  - { type: 'medicao', data: [ { timestamp_medicao: '...', latencia_pool: 120, ... }, ... ] }
- The client can call connectNocWebSocket and in onMessage update the charts/KPIs
  the same way the current polling code does. Because the polling remains active, the
  WS implementation can be deployed and tested independently.

BobIA / Gemini
- To enable BobIA (Gemini 2.5) place your API key in web-data-viz/.env or web-data-viz/.env.dev as:
  - CHAVE_GEMINI=SEU_TOKEN_GEMINI
  The server exposes a simple endpoint: POST /bobIA/perguntar which accepts JSON { pergunta: string }
  and forwards the question to the Google Generative Language API using the provided token.
- The frontend already calls this endpoint when the user clicks "Consultar Agente". If the token is not present
  the server will respond with a fallback message and the UI will show a local 3-step remediation plan.
If you need to change behaviour
- Prefer small edits: switch the ambiente_processo literal in app.js or make dotenv load a specific file via an environment variable wrapper. Keep changes minimal and document them here.
Database schema (used by the application)
