# AGENTS.md

- A raiz não é um projeto npm: o único `package.json`/código está em `web-data-viz/`. Rode comandos npm dentro de `web-data-viz/`.
- O README descreve o sistema amplo (Python/Java/AWS); este repositório contém apenas o site Express + HTML estático.

## Setup e execução

- MySQL local é necessário para as rotas de API. Use `web-data-viz/.env.dev` (versionado) e o schema em `src/database/script-tabelas.sql`; o script começa com `create database cryptosight` (não idempotente) e semeia UFs + uma empresa, mas nenhum usuário.
- `npm start` é o comando de desenvolvimento completo: sobe o Express em `http://localhost:3333` e mantém o watcher do Tailwind v4. `npm run dev` só usa nodemon; não reconstrói CSS.
- CSS fonte é `public/css/style.css`; `public/css/output.css` é gerado e ignorado pelo git. Não edite `output.css`.
- `web-data-viz/package-lock.json` também é ignorado pelo git e pelo Docker; não presuma versões fixadas em um clone limpo.
- Não há scripts de teste, lint, typecheck ou bundler de front-end; `npm test` não existe.
- Para Docker, o build context deve ser `web-data-viz/` (o `Dockerfile` copia `package*.json`), não a raiz.

## Arquitetura e convenções

- `web-data-viz/app.js` é o único entrypoint: Express CommonJS, arquivos estáticos em `public/`, rotas em `src/routes/*` → controllers → models → `src/database/config.js`.
- Não há view engine: a home é o estático `public/index.html`; `src/routes/index.js` chama `res.render`, mas não é o caminho efetivo de `/`.
- O front-end é HTML estático com `fetch` inline; Chart.js, fontes e model-viewer vêm de CDN. Os arquivos em `public/js/` são auxiliares, não um bundle.
- O ambiente é escolhido manualmente em `app.js:2-5` via `dotenv.config({ path: ... })`: `.env.dev` por padrão, `.env` em produção. `NODE_ENV` não tem efeito.
- `src/S3config.js` e `src/teste.js` são ESM isolados, não importados pelo app CommonJS. O S3 lê o `.env` padrão (não `.env.dev`) e exige `AWS_DEFAULT_REGION`, `AWS_BUCKET_RAW`/`AWS_BUCKET_BRONZE`, `AWS_BUCKET_SILVER` e `AWS_BUCKET_GOLD`.