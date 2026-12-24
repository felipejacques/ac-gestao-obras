# Manual — Segurança do trabalho e Qualidade (Fase 4B)

## Segurança do trabalho (menu "Segurança do trabalho")
Indicadores por obra: DDS no mês e participações, PTs liberadas agora, APRs aguardando aprovação, EPIs com troca vencida.

### DDS (diálogo diário de segurança)
- Tema, ministrante, duração, assuntos e **participantes** (marque colaboradores cadastrados ou inclua nome de visitante/terceiro).
- "Registrar como realizado" exige ao menos um participante e data até hoje. Depois disso o DDS não muda (pode ser cancelado com motivo enquanto rascunho).
- PDF: **lista de presença** com espaço para assinatura.

### APR (análise preliminar de risco)
- Para cada etapa: perigo, risco/dano, probabilidade e severidade (matriz 3×3: baixo, médio, alto) e **medidas de controle**.
- Aprovação: quem tem "aprovar" em Segurança (padrão: Técnico de segurança) e **não é quem elaborou** (exceto administrador). Todo risco precisa de perigo e medida.
- Aprovada não muda; para revisar, cancele com motivo e crie outra. PDF disponível.

### PT (permissão de trabalho)
- Tipos: altura (NR-35), a quente, espaço confinado (NR-33), eletricidade (NR-10), escavação, içamento e outro. Cada tipo carrega uma lista inicial de verificações, **editável** (é sugestão; adapte ao procedimento da empresa).
- Janela de no máximo **24 h**. A PT só é **liberada** com todas as verificações conferidas, executantes informados, janela ainda válida e APR vinculada aprovada; quem solicita não libera (exceto administrador).
- PT liberada com a janela terminada aparece como **Vencida**: encerre-a e solicite outra. PDF para afixar na frente de serviço.

### EPI (NR-6)
- Registro da entrega por colaborador: EPI, **CA** (3 a 6 dígitos), quantidade, data, troca prevista, motivo.
- O registro **não muda**; só se anota a devolução. "Ficha (PDF)" gera a ficha do colaborador com o termo de recebimento para assinatura.
- O colaborador com acesso ao app vê apenas os próprios EPIs.

## Qualidade (menu "Qualidade")
- **Inspeção (FVS)**: escolha um modelo (alvenaria, concretagem, reboco, contrapiso, cerâmica, pintura, hidráulica, elétrica) como ponto de partida e ajuste os critérios.
- Avalie cada critério: conforme, não conforme (com observação) ou não se aplica. "Concluir" exige todos avaliados; o resultado (aprovada/reprovada) é calculado no servidor.
- **Cada item não conforme abre automaticamente uma ocorrência do tipo "não conformidade"**, tratada no módulo Ocorrências (responsável, causa, ação corretiva, encerramento).
- Inspeção reprovada: botão **Reinspeção** cria nova FVS só com os critérios reprovados, vinculada à original.
- Indicadores: inspeções aprovadas/reprovadas, **índice de conformidade** (itens conformes ÷ itens avaliados, sem contar "não se aplica") e não conformidades abertas.

## Permissões padrão
| Perfil | Segurança | Qualidade |
|---|---|---|
| Técnico de segurança | completo (aprova APR e libera PT) | — |
| Engenheiro / Gestor | criar, editar, aprovar | criar, editar, aprovar |
| Encarregado | registrar DDS, APR, PT e EPI | registrar inspeções |
| Fiscal | ver | criar e aprovar inspeções |
| Colaborador | ver os próprios EPIs | — |
| Cliente | não vê | vê só as não conformidades marcadas como visíveis ao cliente (regra de Ocorrências) |
