# Manual — Medições e Financeiro (Fase 4A)

## 1. Planilha contratual (Medições → aba "Planilha contratual")
- Cada obra tem a sua planilha: código, descrição, unidade, quantidade e preço unitário.
- **Colar do Excel:** copie as colunas *código, descrição, unidade, quantidade, preço unitário* (nessa ordem) e cole. O cabeçalho é ignorado; linhas inválidas são listadas e não entram. Números seguem o padrão brasileiro (`1.000,50`). Atenção: `1.000` sem vírgula é lido como **mil**.
- Depois que um item entra numa medição **aprovada**, quantidade, unidade e preço ficam travados (regra no servidor). Para acréscimos, cadastre um item marcado como **Aditivo**.
- Item com medição não pode ser arquivado. Nada é excluído.
- Quem vê preços: usuários internos com permissão de Medições e o cliente da obra. Encarregado e colaborador não veem.

## 2. Medição
1. **Nova medição:** informe o período (não pode sobrepor outra medição válida da obra) e a retenção contratual (0 a 30%).
2. No boletim, digite a quantidade do período de cada item. O app mostra anterior, acumulado, saldo e valor. O servidor recusa acumulado acima do contratado.
3. **Enviar para aprovação:** o servidor calcula e **congela** bruto, retenção e líquido. Depois de enviada, a medição não muda.
4. **Aprovar / Reprovar:** quem tem a ação "aprovar" em Medições (cliente, fiscal, diretor). Reprovar exige motivo; a medição reprovada volta para rascunho.
5. **Marcar como faturada:** usuário interno com permissão de Financeiro. Gera automaticamente a **conta a receber** do valor líquido (vencimento padrão de 30 dias, editável no Financeiro).
6. Cancelar (rascunho ou enviada) exige motivo.
- Exportações: **PDF** do boletim (com status e aprovação), **Excel (.xlsx)** e **CSV** (separador `;`, abre direto no Excel brasileiro).

## 3. Financeiro
- **A pagar / A receber**, filtrados por obra e situação (pendentes, liquidados, cancelados).
- Entram automaticamente: **pedido de compra aprovado** → conta a pagar (cancelada se o pedido for cancelado); **medição faturada** → conta a receber. O valor desses lançamentos não é editável no Financeiro: altere a origem.
- Lançamentos manuais: mão de obra, serviços, equipamentos, impostos, administrativo, outros.
- **Registrar pagamento/recebimento:** data (não futura) e valor efetivo. **Estornar** a liquidação exige motivo. **Cancelar** exige motivo. Cancelado e liquidado ficam travados.
- **Resumo:** valor contratado, planilha, medido e aprovado, recebido, orçamento, comprometido, pago, a pagar, caixa da obra (recebido − pago) e custo por categoria. Valor contratado e orçamento vêm de *Obras → Financeiro*; sem eles, o card mostra "—" (não há estimativa).
- Exportação Excel dos lançamentos.

## 4. Quem pode o quê (padrão, ajustável em Usuários e permissões)
| Perfil | Medições | Financeiro |
|---|---|---|
| Diretor | ver, aprovar, exportar | ver, editar, aprovar, exportar |
| Gestor / Engenheiro | criar, editar, enviar | Gestor só vê; Engenheiro não vê lançamentos |
| Financeiro | ver, criar, editar, exportar | completo |
| Fiscal | ver, aprovar | — |
| Cliente | ver (exceto rascunho), aprovar, exportar | — |
