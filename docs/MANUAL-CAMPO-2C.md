# Manual: atividades, ocorrências, galeria e documentos (Fase 2C)

## Atividades (Kanban)
**Onde:** menu **Atividades (Kanban)** ou aba **Atividades** da obra.

- **Colunas:** A fazer → Em andamento → Em revisão → Concluída. As canceladas aparecem quando você marca "Mostrar canceladas".
- **Criar:** botão **Nova atividade**. Só usuários internos com permissão de criar. Campos: título, descrição, prioridade, etiquetas, responsável, equipe, início, término previsto e checklist.
- **Mover:**
  - No computador, arraste o cartão para outra coluna ou reordene dentro da mesma coluna.
  - No celular, use o seletor **Mover para…** do cartão.
  - O servidor confere cada mudança. Uma mudança não permitida é recusada e o motivo aparece na tela.
- **Regras:**

  | Situação | Regra |
  |---|---|
  | Colaborador | Só vê as atividades em que é responsável ou está na equipe. Inicia, volta para "A fazer" e envia para revisão. Não conclui. |
  | Concluir | Exige o checklist completo e marca 100%. |
  | Devolver da revisão | Exige motivo. |
  | Reabrir uma concluída | Exige a permissão **aprovar** e motivo. |
  | Cancelar | Exige a permissão **cancelar** e motivo. |
  | Arquivar | Só atividade a fazer, concluída ou cancelada, com justificativa. Nada é excluído. |

- **Andamento:** o percentual é ajustado pelo controle deslizante ou marcando itens do checklist. Os 100% só existem ao concluir.
- **Fotos:** podem ter a etapa antes, durante ou depois.
- **Histórico de etapas:** registra quem fez, quando e o motivo de cada mudança.

## Ocorrências
**Onde:** menu **Ocorrências**, aba **Ocorrências** da obra ou ação rápida **Registrar ocorrência**.

- **Registrar:** título, descrição, tipo (segurança, acidente, quase acidente, não conformidade, qualidade, clima, material etc.), gravidade, data e hora, local e ação imediata. Pode ser vinculada a um RDO, uma OS ou uma atividade da mesma obra. A localização do aparelho é registrada se for permitida.
- **Quem registra sem permissão de editar** (colaborador, encarregado): pode corrigir o próprio registro enquanto estiver "Aberta". Não define tratativa nem a visibilidade ao cliente: o servidor ignora esses campos.
- **Tratativa** (quem tem a permissão editar): responsável, prazo, causa e ação corretiva.
- **Fluxo:** Aberta → Em tratativa → Resolvida → Encerrada.
  - Resolver exige a ação corretiva.
  - Encerrar e reabrir exigem a permissão **aprovar**. Reabrir exige motivo.
  - Cancelar exige motivo.
- **Cliente:** só vê as ocorrências marcadas como **Visível para o cliente**.

## Galeria de fotos e vídeos
**Onde:** menu **Galeria de fotos**, aba **Fotos** da obra ou ação rápida **Fotografar serviço**.

- Reúne as fotos da obra e as de RDOs, OS, atividades e ocorrências. Cada foto segue a visibilidade do registro de origem.
- **Enviar:**
  - Escolha a obra, a etapa (antes, durante ou depois) e o álbum. Depois toque em **Fotografar / enviar**.
  - Fotos são reduzidas no aparelho para no máximo 1600 px.
  - Vídeos são aceitos até 50 MB, sem conversão.
- **Filtros:** origem, etapa, álbum e período.
- **Comparar antes/depois:** toque em **Comparar** e escolha duas fotos.
- **Marcar na foto:** desenhe setas e círculos em vermelho, amarelo ou branco. A marcação gera uma **nova foto**; a original não é alterada.
- **Retirar foto:** a foto fica arquivada com o motivo. Nada é apagado.

## Documentos
**Onde:** menu **Documentos** ou aba **Documentos** da obra.

- **Enviar:** PDF, DWG, planilhas, imagens e outros arquivos, até 50 MB. Informe categoria (projeto, contrato, ART/RRT, alvará, laudo etc.), revisão, validade e descrição.
- **Nova versão:** a versão anterior continua no histórico, marcada como substituída, e pode ser baixada. O arquivo de uma versão nunca é trocado.
- **Validade:** aviso quando faltam 30 dias e quando o documento vence.
- **Visibilidade:** colaborador vê os documentos da obra. Cliente só vê os liberados com **Liberar ao cliente**.
- **Arquivar:** exige justificativa.

## Offline
Tudo o que está acima funciona sem internet:
- Fotos, vídeos e documentos ficam no aparelho e são enviados na sincronização, antes do registro a que pertencem.
- Mudanças de etapa feitas sem internet são enviadas na ordem em que foram feitas.
