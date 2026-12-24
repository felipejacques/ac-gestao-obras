# 1. Análise do aplicativo de referência — "Diário de Obra" (diariodeobras.net)

**Data da análise:** 19/12/2026
**Fontes públicas consultadas:** página do produto (`diariodeobras.net/conteudos/app-acompanhamento-de-obra-diaria.html`) e página do app "Diário de Obra Online" na App Store (descrição e notas de versão até a 6.2.3).
**Limitação:** a análise se baseia apenas no material público. Não foi feito login no sistema, nem acessados vídeos internos ou áreas pagas. Nenhum código, marca ou elemento visual foi copiado.

## 1.1 Proposta do produto
Sistema web e mobile para registrar, todos os dias, o que foi executado em cada obra (o RDO — Relatório Diário de Obra), acompanhar várias obras ao mesmo tempo e compartilhar as informações com a equipe e o cliente.

## 1.2 Fluxo de utilização (3 passos)
1. Cadastrar as obras.
2. Criar um relatório por dia de trabalho, com fatos, fotos e vídeos.
3. Acompanhar e compartilhar os relatórios com equipe e cliente.

## 1.3 Funcionalidades identificadas

| Área | Funcionalidade identificada |
|---|---|
| Obras | Cadastro de várias obras, ordenação, card da obra mostrando o último relatório |
| RDO — campos | Informações da obra, prazo, condição climática, horário de trabalho, mão de obra, equipamentos, tarefas realizadas, ocorrências/problemas, materiais recebidos, comentários, fotos e vídeos, anexos |
| RDO — operação | Copiar informações de um relatório a partir de uma data; reabrir relatório aprovado; busca por texto; filtro por usuário |
| Mão de obra | Quantidade por atividade; predefinições de mão de obra e equipamentos; status personalizados (afastado, atestado, deslocando, falta justificada, férias, folga, licença, treinamento, viagem) |
| Fotos e vídeos | Câmera integrada, marcações sobre a foto, legendas (inclusive pelo cliente) |
| Assinaturas | Até 6 assinaturas/aprovadores por relatório, editáveis no relatório |
| Checklists | Checklists personalizados, duplicação, reordenação, fotos por item, filtro por obra, ativar/desativar |
| Campos personalizados | Campos extras em atividades, ocorrências e comentários |
| Comentários | Notificação ao inserir comentário; não é possível excluir comentário de outro usuário |
| Análise de dados | Visão geral e gráficos de ocorrências, comentários, clima, mão de obra e equipamentos (parte restrita ao administrador) |
| Relatórios | PDF em português, espanhol e inglês; versão detalhada e versão sem fotos |
| Usuários | Usuários ilimitados, perfis de permissão, usuário do tipo cliente |
| Plataforma | Web + iOS/Android, funcionamento offline, tema claro e escuro |
| Comercial | Plano mensal R$ 160,00 ou anual R$ 1.500,00; obras, usuários, relatórios e fotos ilimitados; teste de 30 dias |

## 1.4 Pontos fortes
* Foco total no RDO, com preenchimento rápido e padronizado.
* Cliente participa (legendas, aprovação), o que dá transparência.
* Offline e app nativo para campo.
* Preço simples e ilimitado.

## 1.5 Lacunas (oportunidades para a nova solução)
O produto de referência é essencialmente um **diário de obras**. Pelo material público, ele não cobre (ou cobre de forma superficial):

1. Ordens de serviço com execução em campo (iniciar, pausar, retomar, serviços extras, peças).
2. Planejamento: EAP, Gantt, linha de base, caminho crítico, curva S.
3. Kanban de atividades com regras de transição.
4. Estoque integrado (o RDO registra "materiais recebidos", mas não movimenta estoque).
5. Equipamentos com manutenção por horímetro/km.
6. Segurança do trabalho (DDS, APR, PT, EPI, NRs) e qualidade (inspeções, NC, reinspeção).
7. Medições físico-financeiras e boletins de medição.
8. Controle financeiro por obra (previsto × comprometido × incorrido × faturado × pago).
9. Revisões versionadas de RDO aprovado (a referência "reabre" o relatório; a nova solução preserva a versão anterior e as assinaturas).
10. Auditoria completa (valores anteriores/novos) e permissões por obra e por usuário.
11. Integração entre módulos para eliminar preenchimento duplicado (OS → RDO → cronograma → medição).
12. Inteligência artificial para transformar áudio/anotações em texto técnico revisável.
