# Relatório de testes — Fase 2A (RDO)

Data: 19/12/2026.

| Suíte | Resultado |
|---|---|
| Banco (PostgreSQL 16): Fase 1 + RDO, ~45 verificações R01–R19 (RLS, transições, bloqueio, assinatura, revisão, arquivos, Storage) | passou |
| Unidade (Vitest): clima/WMO, totais HH, validação, regras de status por papel, fotos, motor de sincronização | 31 passaram |
| Ponta a ponta do HTML de teste (Playwright + banco local com as migrações reais) | 3 passaram |
| Ponta a ponta da Fase 1 contra Supabase local (GoTrue + PostgREST) | 12 passaram |
| Build de produção sem o banco local; jsPDF carregado só ao gerar PDF | ok |

O teste `e2e-html/rdo.spec.ts` cobre: RDO pela aba da obra, clima (resposta simulada no formato da Open-Meteo), mão de obra com HH, atividade, ocorrência, número gerado pelo servidor, foto com legenda, bloqueio de RDO duplicado, revisão → assinatura (desenhada) → cliente → aprovado, hash SHA-256, PDF baixado e válido, nova revisão com fotos copiadas, RDO criado offline e numerado ao reconectar.

Correção encontrada nos testes: uma alteração feita enquanto a sincronização anterior ainda estava em envio podia ser descartada. O motor agora mantém essas alterações na fila e as envia na mesma rodada (teste de regressão no Vitest).

Pendentes de homologação real: Storage do Supabase hospedado (fotos), consulta real à Open-Meteo a partir do celular, assinatura com dedo em aparelhos físicos.
