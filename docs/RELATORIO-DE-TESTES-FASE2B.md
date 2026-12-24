# Relatório de testes — Fase 2B (ordens de serviço)

Data: 19/12/2026.

| Suíte | Resultado |
|---|---|
| Banco: O01–O17 (numeração, visibilidade por papel, colaborador fora da equipe, cliente, execução, horário do aparelho e recusa de horário futuro, tempo trabalhado, checklist, finalização, bloqueio, assinatura com hash, aprovação exige assinatura, reabrir/cancelar com motivo, arquivamento, sem DELETE, fotos, isolamento entre empresas) | passou |
| Banco: Fase 1 e RDO (regressão) | passou |
| Unidade (Vitest): regras da OS, tempo, importação no RDO, sequência offline na fila | 37 passaram |
| Ponta a ponta no HTML de teste: Fase 1, RDO e OS | 4 passaram |
| Ponta a ponta da Fase 1 contra Supabase local | 12 passaram |

O teste `e2e-html/os.spec.ts` abre a OS pela obra, executa **sem internet** (iniciar, marcar checklist, pausar com motivo, retomar, foto, relato, materiais, finalizar), reconecta e confere que os quatro eventos chegaram ao servidor na ordem, assina, aprova, baixa o PDF e importa a OS como atividade no RDO do dia.

Ajuste no motor de sincronização: mudanças de status agora vão como envios separados e ordenados (antes, várias mudanças feitas offline seriam somadas em uma só e o servidor recusaria a transição).
