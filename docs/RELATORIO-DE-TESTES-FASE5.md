# Relatório de testes — Fase 5 (notificações, assistente, ditado e desempenho)

Data: 24/12/2026

| Camada | Resultado |
|---|---|
| Banco — 11 baterias (fases 1 a 5A) | 11/11 passaram |
| Unidade (Vitest) | 104/104 |
| Ponta a ponta no HTML de teste | 14/14 (inclui 5A e 5B) |
| Ponta a ponta com o servidor | 12/12 |
| Tipagem (tsc) e lint (oxlint) | sem erros |

## Banco (tests/fase5a_notificacoes.sql)
| Teste | O que comprova |
|---|---|
| N01 | A atribuição notifica só o responsável. Quem atribuiu não recebe |
| N02 | Quem não tem acesso à obra não é notificado |
| N03 | O destinatário não cria nem altera notificações, só marca como lida (o horário é o do servidor). Ninguém vê as notificações dos outros |
| N04 | Reatribuir reabre a notificação lida, sem duplicar |
| N05 | Solicitação aberta avisa o aprovador |
| N06 | Medição enviada avisa o cliente. Quem não tem acesso ao módulo de medições não recebe |
| N07 | A aprovação do cliente avisa o autor |
| N08 | As funções internas de notificação não podem ser chamadas por usuários |

## Unidade
- Sincronização incremental: baixa só o que mudou, com folga de 2 min; o cursor vem do relógio do servidor; a leitura incremental não remove nada, e a completa remove; obras sempre são lidas por completo.
- Assistente: dias úteis sem RDO (ignora fim de semana e o dia de hoje); serviço sem efetivo; jornada acima de 12 h; medição à frente do físico; conta vencida; **sem registros problemáticos, nenhum ponto é inventado**; resumo semanal soma só o que foi registrado.
- Ditado: pontuação falada e unidades (m², m³, %), maiúsculas.

## Ponta a ponta
- **5A:** o cliente se cadastra; o admin envia a medição; o cliente vê o sino com "1 não lida", abre a notificação, é levado às medições e aprova; o admin recebe "Medição nº 1 aprovada" e marca tudo como lido. Captura: `capturas/97-notificacoes.png`.
- **5B:** obra em andamento há 14 dias sem diário, com medição de 40% e avanço físico de 10%. O assistente aponta os dias sem RDO e a medição à frente do físico, o resumo diz "Nenhum diário de obra registrado no período", o PDF é baixado e o link do ponto leva às medições. Captura: `capturas/98-assistente.png`.

## Não testado
- Ditado por voz real: navegador automatizado não tem microfone. Só a padronização do texto foi testada.
- Avisos do sistema operacional: o navegador de teste não exibe notificações do sistema. A lógica de "o que avisar" foi testada em unidade.
- Compartilhamento pelo WhatsApp: depende do aparelho.
