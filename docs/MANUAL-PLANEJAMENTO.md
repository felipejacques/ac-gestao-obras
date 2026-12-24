# Manual: planejamento e cronograma (Fase 3A)

**Onde:**
- No menu **Planejamento e cronograma**. Sem obra escolhida, a tela mostra o resumo de todas as obras.
- Na aba **Cronograma** de cada obra.

**Quem usa:**

| Perfil | O que pode fazer |
|---|---|
| Interno com permissão de criar/editar (engenheiro, gestor, administrador) | Monta e atualiza o cronograma das obras que vê. |
| Quem tem a permissão **aprovar** | Salva a linha de base. |
| Cliente e fiscal | Só consultam. |
| Colaborador | Não vê o cronograma. |

## Montar a EAP
1. **Novo grupo:** cria as etapas da obra (ex.: Fundações, Estrutura, Alvenaria). Grupos podem ficar dentro de outros grupos.
2. **Nova tarefa:** informe o nome, o grupo, o início e a duração (ou o término), o peso e o responsável.
   - A duração é contada em **dias corridos**.
   - O **peso** define quanto a tarefa conta no avanço da obra. Pode ser o custo previsto, as horas ou simplesmente 1.
3. **Novo marco:** um evento sem duração (ex.: "Estrutura concluída").
4. A numeração da EAP (1, 1.1, 1.2…) é automática e segue a ordem da árvore.
5. **Organizar a árvore:** ao abrir um item você pode:
   - **Subir** ou **Descer** entre os irmãos.
   - **Recuar**, para colocar o item dentro do grupo de cima.
   - **Avançar nível**, para tirar o item do grupo.
   - **Incluir tarefa no grupo**.
   - **Arquivar**, com justificativa.

## Dependências e caminho crítico
- Em cada tarefa, adicione as **predecessoras**:

  | Tipo | Quando a tarefa pode começar |
  |---|---|
  | **Término → início** | Depois que a predecessora termina. |
  | **Início → início** | Junto com o início da predecessora. |

- A **defasagem** soma ou tira dias corridos (negativa antecipa).
- **Validações:**
  - O app e o servidor recusam dependência circular, dependência de outra obra e grupo como predecessora.
  - Uma tarefa da qual outras dependem não pode ser arquivada até a dependência ser retirada.
- **Aplicar dependências:** quando as datas não respeitam as predecessoras, aparece este botão. Ele mostra as mudanças antes de aplicar e mantém a duração de cada tarefa. Tarefas sem predecessoras não mudam.
- **Caminho crítico:** as tarefas sem folga aparecem com contorno vermelho no Gantt. Passe o dedo ou o mouse sobre a barra para ver a folga das demais.

## Avanço físico
- Abra a tarefa e ajuste o **Avanço físico** (%). Nos marcos, marque **Marco atingido**.
- O servidor guarda **um registro por dia** de cada mudança. É esse histórico que desenha a curva S realizada.
- O **percentual de conclusão da obra** passa a ser calculado pelo cronograma: a média das tarefas e marcos, ponderada pelo peso. O campo da obra fica bloqueado para edição manual enquanto houver cronograma.
- Funciona sem internet: a atualização fica no aparelho e é enviada na sincronização.

## Linha de base
- **Salvar linha de base** congela as datas e pesos atuais.
  - Precisa de internet e da permissão aprovar.
  - Não deixa salvar com alterações do cronograma ainda não enviadas.
- No Gantt, a linha de base aparece como um traço cinza sob cada barra. O indicador **Término previsto** compara o término atual com o da linha de base.
- Uma nova linha de base substitui a anterior no Gantt e na curva S. Todas ficam no histórico, com data e autor.

## Indicadores e curva S
- **Indicadores no topo:**
  - avanço realizado
  - previsto para hoje
  - desvio, em pontos percentuais (vermelho abaixo de −5 p.p.)
  - tarefas atrasadas (término passado e menos de 100%)
  - itens no caminho crítico
  - término previsto
- **Curva S:** avanço acumulado semanal, com três linhas:
  - **Previsto (atual):** linha contínua cinza.
  - **Linha de base:** linha tracejada.
  - **Realizado:** linha dourada com pontos.
- O botão **Tabela** mostra os mesmos números.

## Limitações
- **Calendário:** dias corridos. Ainda não há calendário de trabalho com fins de semana e feriados (previsto para a Fase 3B).
- **Tipos de dependência:** só término→início e início→início. Término→término e início→término não estão disponíveis.
- **Gantt:** não desenha as setas de dependência. As predecessoras aparecem na coluna "Predec." (ex.: 1.1TI+2).
- **Avanço pelo RDO:** o avanço das tarefas não vem automaticamente do RDO. O engenheiro informa o avanço físico no cronograma.
