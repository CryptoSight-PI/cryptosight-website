#!/usr/bin/env bash
# Uso: coloque na pasta do Dockerfile do cryptosight-web e rode: bash subir-cryptosight.sh
# ATENÇÃO: este arquivo contém credenciais. Não faça commit dele.
set -euo pipefail
cd "$(dirname "$0")"

IMAGEM_WEB="cryptosight-web:latest"
IMAGEM_TS="${IMAGEM_TS:-imagem-ts}"   # nome de imagem Docker só aceita minúsculas
REDE="cryptosight-net"

# Impede que o "COPY . ." leve segredos para dentro da imagem
touch .dockerignore
for item in .env node_modules .git "$(basename "$0")"; do
  grep -qxF -e "$item" .dockerignore || printf '\n%s\n' "$item" >> .dockerignore
done

# Arquivos de ambiente temporários, apagados ao final
ENV_WEB="$(mktemp)"
ENV_TS="$(mktemp)"
trap 'rm -f "$ENV_WEB" "$ENV_TS"' EXIT

# Sem aspas nos valores: o --env-file do Docker as trataria como parte do valor
cat > "$ENV_WEB" <<'EOF'
AMBIENTE_PROCESSO=desenvolvimento
DB_HOST=host.docker.internal
DB_DATABASE=cryptosight
DB_USER=crypto_user
DB_PASSWORD=sptech
DB_PORT=3306
APP_PORT=3333
APP_HOST=0.0.0.0
URL_GOLD_env=url_gold
CHAVE_GEMINI=AIzaSyAv7RQtYT6_5QpOD_YmntGcOFaozvqoWE0
AWS_ACCESS_KEY_ID=ASIA5L5ULX2AE7FJ7LFC
AWS_SECRET_ACCESS_KEY=bfmaip1XVfXBLMMnRnttYuQR1fif1s/WeovB56NN
AWS_SESSION_TOKEN=IQoJb3JpZ2luX2VjEKT//////////wEaCXVzLXdlc3QtMiJIMEYCIQDTLFduN8YpqX/E4wH7bosFjWn4wCiPPnuUUfFc2Sd8SwIhAIKMFj971/KgQVeZ9Vc2PGS20lQbfd2LTotmyHOq5wSMKrcCCG0QARoMOTE4OTY0Mzg3NDU2IgxOb2URGzPIPHDcITYqlAJro+BWHNEfhI9iupoRDhJbTXzjqZtT4KJ0CqT1IUdL1BIQXRNtzJov+Uw8mn8PpbU9PzqJTe+IJzcb3qJKDO84f8xHa+cWYv5X/76zmV4HSq2agnk+I0wiJf8esoPwwRqFeL7rkAQiojFI0ySUkQFGgiOXLWLCBXmLS6KnIeTVm+NsEa99EKAhPdsQZL3JG0LvdD8TwqwQ3NouICNQfzOwuAU3qJkxavOyG2b2oAbaSsIYmEaW4HxoTEwd94+Qu5a4Jbr4FFmQilcjDVgur9DddDIZ1bxiYFsFC+gom9oF4U0YnAbQi7uwYcfaBC35sc+NrA40BoTFkGPcX0hRIzrlAvvHTaWbMwavx/XKzzyRk9Uq9SYw2YXH2AY6nAFVX3zNCahpRAhfdGrvzOSoSEhfixIvsiuS3JiRnRoRdOH7TglIROKOQFnCHBczjlEx7g3ybEL+LidgsUhFplGRleSs5RoEWggSdIvKSaTQLsdT+Y08PZHdIXd5JKUF0Zht6IMmvzqWGfFQ094aeMUiQeGO9k8uxTg0Ij1oK9J0hZBZRnBehYaUoXlP6hWmRB0fuAA9mRNEHMmeKNg=
AWS_DEFAULT_REGION=us-east-1
AWS_BUCKET_GOLD=cryptosight-s3-dev-curated
AWS_BUCKET_SILVER=cryptosight-s3-dev-trusted
AWS_BUCKET_BRONZE=cryptosight-s3-dev-raw
JAVA_URL=http://host.docker.internal:8080
REDIS_HOST=host.docker.internal
REDIS_PORT=6379
EOF

cat > "$ENV_TS" <<'EOF'
DB_HOST=host.docker.internal
DB_PORT=3306
DB_USER=crypto_user
DB_PASSWORD=sptech
DB_NAME=cryptosight
REDIS_HOST=host.docker.internal
REDIS_PORT=6379
TTL_ONLINE_SEGUNDOS=90
EOF

docker image inspect "$IMAGEM_TS" >/dev/null 2>&1 || {
  echo "Imagem '$IMAGEM_TS' não encontrada. Faça o build dela ou rode: IMAGEM_TS=nome bash $(basename "$0")"
  exit 1
}

echo ">> Build do $IMAGEM_WEB"
docker build -t "$IMAGEM_WEB" .

docker network inspect "$REDE" >/dev/null 2>&1 || docker network create "$REDE"
docker rm -f cryptosight-web cryptosight-ts >/dev/null 2>&1 || true

echo ">> Subindo cryptosight-ts"
docker run -d --name cryptosight-ts --network "$REDE" \
  --add-host=host.docker.internal:host-gateway \
  --env-file "$ENV_TS" -p 3000:3000 "$IMAGEM_TS"

echo ">> Subindo cryptosight-web"
docker run -d --name cryptosight-web --network "$REDE" \
  --add-host=host.docker.internal:host-gateway \
  --env-file "$ENV_WEB" -p 3333:3333 "$IMAGEM_WEB"

sleep 3
docker ps -a --filter "name=cryptosight-" --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
echo ">> Logs: docker logs -f cryptosight-web   |   docker logs -f cryptosight-ts"
