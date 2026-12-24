# Relatório de testes — Fase 4B (Segurança e Qualidade)

Data: 24/12/2026

| Camada | Resultado |
|---|---|
| Banco (fases 1 a 4B; novo `supabase/tests/fase4b_seguranca_qualidade.sql`, S01–S06) | todas passaram |
| Unidade (Vitest) | 90/90 |
| Ponta a ponta no HTML de teste | 11/11 (novo: `e2e-html/seguranca4b.spec.ts`) |
| Ponta a ponta com o servidor | 12/12 |

## O que o banco garante (testado)
- DDS numerado por obra; realizado exige participante e data até hoje; realizado é imutável; cliente não vê.
- APR: encarregado não aprova; risco sem medida não aprova; autor não aprova a própria (exceto admin); aprovada é imutável e registra o aprovador.
- PT: janela > 24 h recusada; liberação recusada com verificação pendente; liberada é imutável; liberação e encerramento registrados com usuário e hora.
- EPI: CA inválido recusado; entrega imutável (só devolução, uma vez); colaborador vê só os próprios; outro colaborador não vê; colaborador não registra entrega.
- FVS: concluir exige todos os itens avaliados; resultado calculado no servidor; item não conforme abre ocorrência de não conformidade com a observação; concluída é imutável; reinspeção vinculada; resultado de item inválido recusado; cliente não vê nem cria.

## Defeito encontrado e corrigido
- O botão de aprovar APR/liberar PT ficava oculto para o administrador que criou o registro, embora o servidor permita (exceção do administrador). Corrigido na tela.

## Riscos e limitações (avaliação crítica)
- **Assinatura dos participantes** do DDS, da PT e da ficha de EPI é feita no papel (PDF impresso). Não há assinatura eletrônica individual de cada trabalhador.
- As listas de verificação da PT e os modelos de FVS são **sugestões iniciais**: não substituem o procedimento da empresa nem a análise do responsável técnico.
- Não há bloqueio automático de apontamento/OS quando falta PT; a PT é um controle documental.
- Validade de treinamentos (NR-35, NR-10) vem das qualificações do colaborador (Fase 3B), mas a PT **não** confere automaticamente essas validades.
- Sem estatísticas de acidentes (taxa de frequência/gravidade), CAT ou integração com eSocial.
