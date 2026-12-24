# Relatório de testes: Fase 3A (planejamento e cronograma)

Data: 24/12/2026.

| Conjunto | Resultado |
|---|---|
| Banco: `supabase/tests/fase3a_cronograma.sql` | Passou (P01 a P07) |
| Banco: regressão (Fase 1, demonstração, 2A, 2B, 2C) | Passou |
| Unidade (Vitest) | 66 de 66 (8 novos do cronograma) |
| Ponta a ponta no HTML de teste | 7 de 7 (novo: cronograma) |
| Ponta a ponta Fase 1 no servidor local com a migração 3A | 12 de 12 |

## O que os testes de banco garantem
| Teste | O que verifica |
|---|---|
| P01 | Término não pode ser antes do início. Tarefa precisa de datas. Só grupo contém itens. Grupo de outra obra é recusado. Marco tem uma data só e é 0% ou 100%. |
| P02 | Predecessora não pode ser de outra obra, a própria tarefa ou um grupo. Formato inválido é recusado. Ciclo indireto é recusado (t1→t2→marco→t1). |
| P03 | Um ponto de histórico por dia, com o último valor do dia. A obra recebe a média ponderada (32% no teste). O percentual manual da obra é ignorado quando há cronograma. O histórico é imutável. |
| P04 | A linha de base só é gravada pela função, que exige permissão de aprovar. A linha de base é preservada quando a data muda. O histórico das linhas de base fica guardado. |
| P05 | Não arquiva grupo com itens, nem tarefa com dependentes. Item arquivado sai do cálculo da obra e não pode mais ser alterado. |
| P06 | Engenheiro edita só obras vinculadas. Colaborador não vê o cronograma. Cliente vê o cronograma, mas não altera nem salva linha de base. |
| P07 | Usuário de outra empresa não vê nem cria nada. |

## Unidade
- **EAP:** numeração e consolidação de grupos, com peso e subgrupos.
- **Caminho crítico:** término→início, início→início com defasagem e folga de 10 dias no ramo paralelo.
- **Reprogramação** pelas dependências.
- **Curva S:** previsto, linha de base e realizado pelo histórico.
- **Indicadores:** desvio, atrasadas e término.
- **Validações da tela:** ciclo e descendentes de um grupo.

## Ponta a ponta (HTML)
1. Monta a EAP: um grupo, duas tarefas e um marco. A duração calcula o término.
2. Uma dependência circular é recusada na tela.
3. "Aplicar dependências" reprograma 2 itens.
4. Com o avanço lançado, o realizado vai a 50% e a obra a 50%.
5. A linha de base é salva e aparece no Gantt e na curva S, com a coluna na tabela.
6. Sem internet, o avanço é atualizado e enviado depois. O realizado vai a 80%.
7. O campo de percentual da obra fica bloqueado e mostra 80.
8. O resumo de todas as obras e o celular funcionam.

## Defeitos encontrados e corrigidos
| Defeito | Correção |
|---|---|
| **Gantt e curva S sem cor:** as cores dos gráficos estavam definidas só dentro do Dashboard. | As cores passaram a ser globais (tema claro e escuro). |
| **Sincronizações sobrepostas:** um pedido de sincronização feito durante outra em curso atualizava a cópia local no meio dos envios. Isso podia mostrar um valor antigo por alguns segundos. | O segundo pedido agora espera a sincronização que já está em curso. |
