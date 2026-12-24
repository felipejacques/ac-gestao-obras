# Backup e restauração

## O que precisa de backup
1. **Banco PostgreSQL** (todos os cadastros, permissões, auditoria).
2. **Arquivos** do bucket `empresa` (logos; nas próximas fases, fotos, vídeos, PDFs e assinaturas).

## Backup automático (recomendado para produção)
* **Supabase Pro**: backups diários automáticos, retidos por 7 dias.
* **PITR (Point-in-Time Recovery)**, complemento pago: restauração para qualquer minuto.
* O plano **Free não tem backup automático**. Se usar o Free, faça o backup manual abaixo diariamente.

## Backup manual do banco
```bash
# string de conexão em: Supabase → Project Settings → Database → Connection string (URI)
pg_dump "postgresql://postgres:[SENHA]@db.[PROJETO].supabase.co:5432/postgres" \
  --schema=public --format=custom --file=backup-$(date +%Y%m%d).dump
```
Ou, com a CLI: `npx supabase db dump --data-only -f dados.sql` e `npx supabase db dump -f estrutura.sql`.

Guarde os arquivos fora do Supabase (ex.: Google Drive da empresa ou um disco externo), com pelo menos 30 dias de histórico.

## Backup dos arquivos
Pelo painel (Storage → empresa → baixar) ou com a API S3 compatível do Supabase Storage (Project Settings → Storage → S3 access keys) usando `aws s3 sync`.

## Restauração
1. Crie um projeto Supabase novo (ou use o de homologação para testar a restauração).
2. Aplique a estrutura: `npx supabase db push` (migrações deste repositório).
3. Restaure os dados: `pg_restore --data-only --disable-triggers -d "<URI do novo projeto>" backup-AAAAMMDD.dump`
   (`--disable-triggers` evita que a restauração gere auditoria nova ou renumere códigos).
4. Envie novamente os arquivos ao bucket `empresa`, mantendo os mesmos caminhos.
5. Atualize `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` do app, se o projeto mudou.

## Teste de restauração
Faça uma restauração completa em homologação **a cada 3 meses** e confira: login, lista de obras, dashboard e auditoria.

## Dados no dispositivo
O app guarda uma cópia local (IndexedDB) apenas para funcionar offline. Ela **não é backup**: é apagada ao sair da conta e reconstruída do servidor ao entrar.
