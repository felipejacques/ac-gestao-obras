# Fechamento da Fase 3 (planejamento, pessoas e suprimentos)

Data: 24/12/2026.

| Etapa | Entregue | Relatório |
|---|---|---|
| 3A | EAP, Gantt, dependências, caminho crítico, linha de base, curva S, % da obra pelo cronograma | `RELATORIO-DE-TESTES-FASE3A.md` |
| 3B | Colaboradores e qualificações, equipes, apontamento de jornada com aprovação, calendário consolidado com feriados | `RELATORIO-DE-TESTES-FASE3B.md` |
| 3C | Fornecedores, equipamentos com manutenção, estoque por obra, solicitações, compras com cotação e recebimento | `RELATORIO-DE-TESTES-FASE3C.md` |

**Situação dos testes no fechamento:** banco de dados com 8 conjuntos passando (Fase 1 a 3C); 79 testes de unidade; 9 testes de ponta a ponta no HTML de teste; 12 de ponta a ponta no servidor local.

## Riscos que continuam abertos (ordem de importância)
1. **Nada foi validado em Supabase de produção, em Apps Script publicado nem em celulares físicos.** Todos os testes rodam em PostgreSQL local, PGlite e Chromium. É o principal risco do projeto.
2. **Sincronização sem tempo real:** dois usuários editando o mesmo registro geram conflito, que é resolvido na tela "Envios pendentes". Com mais usuários em campo, haverá mais conflitos.
3. **Volume:** todas as tabelas são baixadas inteiras para o aparelho. Movimentos de estoque e apontamentos crescem rápido; acima de alguns milhares de linhas por tabela o primeiro acesso fica lento. A sincronização incremental está prevista na Fase 5.
4. **Jornada não é ponto eletrônico**, e o custo de mão de obra ainda não tem valor de hora.
5. **Cronograma em dias corridos:** os feriados do calendário ainda não afetam as datas.
6. **Compras sem alçada por valor.**
