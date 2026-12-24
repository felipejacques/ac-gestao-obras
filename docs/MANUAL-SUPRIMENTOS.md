# Manual: suprimentos e equipamentos (Fase 3C)

Fluxo típico: **a obra pede** (Solicitações) → **o escritório aprova** → **compras cota e emite o pedido** → **o diretor aprova** → **o almoxarifado recebe** (entrada no estoque) → **a obra aplica** (saída com aplicação, OS ou RDO).

## 1. Fornecedores
- PJ (CNPJ) ou PF (CPF), com dígitos conferidos e sem duplicidade na empresa. Também guarda categorias, contato e avaliação interna de 1 a 5.
- Arquivar exige motivo. Pedidos e locações antigos continuam ligados ao fornecedor.

## 2. Materiais e estoque
- **Catálogo:** nome, unidade padronizada (un, m, m², m³, kg, t, L, sc, cx, pç, rl, gl, lata, barra, par, jg, vb), categoria e estoque mínimo. A unidade não muda depois que houver movimento.
- **O saldo é por obra.** Cada obra tem o próprio almoxarifado.
- **Entrada:** pode ter vários itens de uma vez, com nota fiscal e valor unitário (usado no custo médio).
- **Saída:** informe a aplicação (onde foi usado) e, se quiser, a OS e o RDO do dia. "Importar materiais da OS" traz só os itens cujo nome e unidade são iguais aos do catálogo. Os demais são listados para lançamento manual: o sistema não adivinha correspondência.
- **Saldo negativo** só é aceito com justificativa (mínimo de 10 caracteres) e o movimento fica marcado.
- **Transferência:** a saída na origem gera automaticamente, no servidor, a entrada na obra de destino.
- **Ajuste de inventário** (sobra ou falta na contagem) exige justificativa.
- **Estorno:** movimentos não são editados nem apagados. O estorno lança o inverso e o original fica no histórico. Estornar uma transferência desfaz os dois lados. Cada movimento só pode ser estornado uma vez. Exige permissão "Cancelar" em Estoque.
- O alerta "abaixo do mínimo" aparece nos saldos.

## 3. Solicitações
- Qualquer perfil com permissão cria a solicitação, inclusive o colaborador em campo e sem internet. Ela pode ser de material, serviço ou equipamento, com itens, prioridade e data de necessidade.
- O colaborador vê só as próprias solicitações; a equipe interna vê as da obra.
- Situações: Aberta → Aprovada ou Reprovada (reprovar exige motivo) → Em compra (automático quando o pedido é aprovado) → Atendida (automático quando o pedido é recebido por completo, ou manual se foi atendida pelo estoque). Cancelar exige motivo.

## 4. Compras
- **Novo pedido:** direto ou pelo botão "Gerar pedido de compra" de uma solicitação aprovada, que já traz os itens. Os itens ligados ao catálogo entram no estoque ao receber; os avulsos (serviços) não entram.
- **Cotações:** registre os valores de cada fornecedor e marque a escolhida. Se a escolhida não for a mais barata, o sistema avisa para justificar nas observações.
- O **total** (itens + frete) é calculado no servidor.
- **Fluxo:** Rascunho → Aguardando aprovação → Aprovado ou Reprovado (com motivo) → Recebido em parte → Recebido. Depois de enviado para aprovação, o pedido só muda voltando para rascunho. **Quem criou não aprova** o próprio pedido; o administrador geral é a exceção, para empresas pequenas.
- **PDF** do pedido para enviar ao fornecedor. Enquanto não for aprovado, o PDF diz que não vale como ordem de compra.
- **Receber:** informe a nota fiscal e as quantidades. Cada item vira uma entrada no estoque da obra com o valor do pedido. Quantidade acima do pedido exige justificativa. Pedido com recebimento não pode ser cancelado.

## 5. Equipamentos e veículos
- Cadastro com código automático (EQ-AAAA-NNNN), próprio ou locado (locado exige a locadora), placa ou número de série, e controle por horímetro, km ou nenhum.
- **Plano de manutenção:** serviços com intervalo em dias e/ou em horas/km. Vence o que chegar primeiro. É "próxima" quando faltam até 7 dias ou até 10% do intervalo. A contagem começa na primeira preventiva registrada para cada item.
- **Eventos** (alocar em obra, devolver ao pátio, leitura, preventiva, corretiva, abastecimento, mudar situação). Alocação, situação e leitura só mudam por evento. Os eventos não podem ser editados; para corrigir, registre outro. Leitura menor que a atual exige justificativa. Data futura não é aceita.
- O histórico soma os custos de manutenção e de abastecimento.

## Quem faz o quê (perfis padrão)
| Perfil | Pode |
|---|---|
| Almoxarife | Estoque completo (inclusive estorno), equipamentos, fornecedores, cria pedidos |
| Encarregado | Consulta estoque e equipamentos, vê pedidos aprovados da obra (para conferir a entrega), cria solicitações |
| Engenheiro / Gestor | Aprova solicitações, cria pedidos; aprova pedidos de outras pessoas |
| Diretor | Aprova pedidos |
| Financeiro | Cria e edita pedidos e fornecedores |
| Colaborador | Cria e acompanha as próprias solicitações |
| Cliente | Não vê suprimentos |
