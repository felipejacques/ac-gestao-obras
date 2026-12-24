#!/usr/bin/env bash
# Executa os testes de segurança (RLS) da Fase 1 em um PostgreSQL limpo.
# Uso: PGURL=postgres://postgres:postgres@127.0.0.1:54322/postgres bash supabase/tests/rodar_testes_banco.sh
# Com o Supabase local (npx supabase start), o banco de teste é criado à parte e removido no fim.
set -euo pipefail
cd "$(dirname "$0")/.."
BASE="${PGURL:-postgres://postgres:postgres@127.0.0.1:54322/postgres}"
DB="teste_fase1_$$"
psql "$BASE" -q -c "create database $DB" >/dev/null
URL="${BASE%/*}/$DB"
trap 'psql "$BASE" -q -c "drop database if exists $DB" >/dev/null' EXIT
psql "$URL" -q -v ON_ERROR_STOP=1 -f tests/shim_supabase.sql >/dev/null
for f in migrations/*.sql; do psql "$URL" -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>&1 || { echo "Falha ao aplicar $f"; exit 1; }; done
for t in tests/fase*.sql; do psql "$URL" -q -v ON_ERROR_STOP=1 -f "$t" 2>&1 | grep -E "PASSARAM|OK|ERROR|FALHOU" ; done
