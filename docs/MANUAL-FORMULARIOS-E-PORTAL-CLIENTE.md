# Manual — Formulários personalizados e Portal do cliente (Fase 4C)

## Formulários (menu "Formulários")
### Montar um modelo (aba Modelos — usuários internos com permissão)
1. "Novo modelo": nome, categoria (checklist, segurança, qualidade, meio ambiente, vistoria, outro) e instruções.
2. Inclua campos: **título de seção, texto curto, texto longo, número, data, sim/não, escolha única, múltipla escolha**. Marque os obrigatórios; nas escolhas, uma opção por linha (mínimo 2). Reordene com as setas.
3. Salvar. **Alterar os campos de um modelo já usado cria uma nova versão**: cada formulário preenchido guarda a cópia dos campos da versão que usou, então o histórico não muda.
4. "Duplicar" cria um modelo novo a partir do atual; "Desativar" tira o modelo da lista de preenchimento; "Arquivar" exige motivo. Nada é excluído.

### Preencher (aba Preenchidos)
- "Preencher formulário" → escolha o modelo, a obra e a data; responda e **Enviar**. Obrigatórios, números, datas e opções são conferidos no aparelho e de novo no servidor.
- Funciona **sem internet** (fica na fila de envios). Rascunho pode ser continuado; enviado não muda (rascunho pode ser cancelado com motivo).
- PDF de cada formulário; **Excel** com uma coluna por pergunta (filtre por modelo antes de exportar; perguntas de versões diferentes aparecem lado a lado).

### Quem vê
- Internos veem os formulários das obras que acessam. **Colaborador vê só os que ele preencheu.** Cliente não vê.
- Perfis padrão: Encarregado, Colaborador e Técnico de segurança preenchem; Fiscal preenche e aprova; Gestor/Engenheiro/Supervisor completo (o Diretor vê e exporta).

## Portal do cliente (tela inicial do usuário do tipo Cliente)
- **Aguardando sua aprovação:** medições enviadas (com valor líquido) e diários aguardando aprovação do cliente, do mais antigo para o mais novo. Um toque leva à tela de aprovação.
- **Obras contratadas:** avanço físico, previsão de término (com dias restantes ou aviso de prazo vencido), último diário, total medido e aprovado e ocorrências em aberto comunicadas a ele.
- **Diários recentes, fotos recentes e documentos** liberados ao cliente.
- O cliente só vê o que o servidor libera (RLS): obras do próprio cliente, medições a partir do envio, ocorrências marcadas como visíveis. Financeiro, segurança, qualidade e formulários ficam fora do menu e são recusados pelo servidor.
