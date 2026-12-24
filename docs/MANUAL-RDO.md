# Diário de obras (RDO) — manual

Etapa 2A da Fase 2. O RDO é o relatório diário de obra: um por obra e por dia, numerado em sequência dentro da obra (RDO nº 001, 002…).

## Onde fica
- Menu **Diário de obras (RDO)**: todos os RDOs, com filtros por obra, status e período.
- Na obra, aba **Diário (RDO)**: só os RDOs daquela obra.
- No celular: botão **RDO** na barra inferior e **Novo RDO** no botão "+".

## Preencher
1. **Novo RDO** → escolha a obra e a data (não é aceito um segundo RDO da mesma obra na mesma data).
2. **Dia e clima**: horário do expediente e intervalo (a jornada é calculada). Em **Clima**, o botão **Buscar clima** consulta a Open-Meteo pela latitude/longitude da obra e preenche o tempo de manhã, tarde e noite, temperatura mínima/máxima e chuva. A condição de trabalho (praticável/impraticável) é sempre escolhida por quem preenche. Sem internet ou sem coordenadas, preencha à mão.
3. **Mão de obra**: função, quantidade, horas, situação (presente, falta, atestado, férias…) e vínculo (própria/terceirizada). Efetivo e homem-hora são somados automaticamente (contam presente, treinamento e deslocamento). **Copiar de DD/MM** traz a equipe e os equipamentos do RDO anterior.
4. **Equipamentos, Atividades, Materiais, Ocorrências, Observações**.
5. **Salvar** (continua editável) ou **Salvar e enviar para revisão**.
6. **Fotos**: na tela do RDO, **Adicionar fotos** (câmera ou galeria). Cada foto é reduzida no aparelho (até 1600 px, JPEG), recebe data, localização (se permitida) e um resumo SHA-256. Toque na foto para legendar ou retirar (a foto não é apagada: fica arquivada com o motivo).

Tudo funciona sem internet: o RDO e as fotos ficam no aparelho e são enviados quando a conexão voltar. O número do RDO é dado pelo servidor na sincronização.

## Fluxo de aprovação
| Status | Quem age | Ações |
|---|---|---|
| Rascunho / Em preenchimento | autor ou quem tem "Editar" | Editar, fotos, Enviar para revisão, Arquivar |
| Aguardando revisão | quem tem "Aprovar" | Liberar para assinatura, Devolver (com motivo) |
| Aguardando assinatura | quem tem "Assinar"/"Aprovar" | Assinar; com ≥1 assinatura: Enviar para aprovação do cliente ou Aprovar |
| Aguardando aprovação do cliente | cliente ou quem tem "Aprovar" | Aprovar, Reprovar (com motivo) |
| Aprovado | quem tem "Aprovar" (não cliente) | Finalizar |
| Devolvido / Reprovado | autor ou editor | corrigir e reenviar |

A partir de **Aguardando assinatura** o conteúdo fica bloqueado. Para corrigir, use **Gerar nova revisão** (precisa de internet): cria a revisão 1, 2… editável, com as mesmas fotos; a versão anterior e as assinaturas dela ficam preservadas como "substituída".

As regras valem no banco de dados (não só na tela): mudanças de status fora da tabela, edição de RDO bloqueado, assinatura sem permissão, cliente vendo RDO em elaboração e exclusão de registros são recusados pelo servidor.

## Assinatura
Desenho na tela com o dedo/caneta, nome, papel, documento opcional e declaração. O servidor registra usuário, data/hora, IP, aparelho, localização (se permitida) e o SHA-256 do conteúdo do RDO no momento da assinatura. Cada pessoa assina uma vez por revisão. É uma **assinatura eletrônica simples**, não ICP-Brasil.

## PDF
Botão **PDF** (permissão "Exportar"). Gerado no próprio aparelho, inclusive offline: logo, identificação da obra, clima, mão de obra com HH, equipamentos, atividades, materiais, ocorrências, observações, fotos com legenda/data/local e assinaturas com o hash. Exemplo: `docs/capturas/23-rdo-exemplo.pdf`.
