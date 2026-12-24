# Relatório de testes: Fase 3B (equipes, jornada e calendário)

Data: 24/12/2026.

| Conjunto | Resultado |
|---|---|
| Banco: `supabase/tests/fase3b_equipes.sql` | Passou (J01 a J07) |
| Banco: regressão (Fase 1, 2A, 2B, 2C, 3A) | Passou |
| Unidade (Vitest) | 72 de 72 (6 novos: horas, CPF, qualificações, feriados, grade e agenda) |
| Ponta a ponta no HTML de teste | 8 de 8 (novo: `equipes3b.spec.ts`) |
| Ponta a ponta Fase 1 no servidor local com a migração 3B | 12 de 12 |
| TypeScript | Sem erros |

## O que os testes de banco garantem
| Teste | O que verifica |
|---|---|
| J01 | CPF é gravado só com dígitos. CPF com dígito errado e CPF repetido na empresa são recusados. Validade de qualificação fora do formato AAAA-MM-DD é recusada. |
| J02 | Equipe com integrante inexistente é recusada. |
| J03 | O servidor calcula as horas (07:00 a 17:48 com 60 min de intervalo dá 9,8 h e 1,8 h extra). São recusados: data futura, segundo apontamento no mesmo dia e obra, trabalho sem horário e mais de 16 h. Atestado zera horas e horários. A virada da meia-noite é aceita (22:00 a 05:00 com 30 min dá 6,5 h). |
| J04 | O colaborador aponta só a própria jornada e só em obra a que está vinculado. Vê apenas o próprio apontamento e o próprio cadastro, não vê equipes e não aprova. |
| J05 | O encarregado aponta para a equipe e vê os colaboradores, mas não cadastra colaborador. Reprovar sem motivo é recusado. A aprovação registra quem aprovou. Aprovado não pode ser alterado. Reabrir exige motivo novo e, depois disso, a correção recalcula as horas. |
| J06 | Evento com fim antes do início é recusado. O cliente não vê jornada nem colaboradores. O colaborador vê os eventos gerais e os das suas obras, mas não cria evento. |
| J07 | Um usuário de outra empresa não vê nada. |

## Ponta a ponta (HTML de teste)
1. Cadastro com CPF inválido recusado na tela. Qualificação NR-35 vencendo em 10 dias gera aviso. Terceirizado sem empresa é recusado.
2. Equipe com encarregado. O encarregado entra como integrante automaticamente.
3. Apontamento em lote de 2 pessoas (9,80 h e 1,80 h extra calculados na tela e confirmados pelo servidor), depois aprovação do dia.
4. Reabertura: o botão fica desabilitado sem motivo. A correção da saída gera 9,00 h após sincronizar.
5. Sem internet: falta justificada apontada no dia anterior e enviada ao reconectar.
6. Resumo do período: total de 18,80 h.
7. Calendário: evento com fim antes do início é recusado. O evento aparece na grade com horário. O Natal aparece em dezembro e o vencimento da NR-35 aparece na agenda, também no celular (390 px).
8. Nenhum erro de JavaScript durante o teste.

Capturas: `docs/capturas/60-equipes.png`, `61-jornada-resumo.png`, `62-calendario.png`, `63-agenda-celular.png`.

## Avaliação crítica
- **Não é ponto eletrônico.** Se a empresa usar estas horas para folha de pagamento sem um sistema de ponto homologado, assume risco trabalhista. O aviso está na tela e no manual.
- **A tela do colaborador não teve teste de ponta a ponta.** O teste com login de colaborador apontando a própria jornada não foi feito no navegador. A regra está garantida no banco (J04), mas a tela "Minha jornada" e o bloco em "Meu dia" foram verificados só por compilação e revisão.
- **Localização no apontamento:** é opcional e depende da permissão do navegador. Sem permissão, grava sem coordenadas e não avisa. É indício, não prova.
- **Custo de mão de obra:** ainda não há valor de hora por colaborador. O custo realizado entra na Fase 4 (financeiro), usando estas horas.
- **Calendário sem dias úteis no cronograma:** o CPM continua em dias corridos. Os feriados aparecem no calendário, mas não empurram as datas das tarefas.
- **Feriados estaduais e municipais** não são automáticos.
