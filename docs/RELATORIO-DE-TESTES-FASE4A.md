# Relatório de testes — Fase 4A (Medições e Financeiro)

Data: 24/12/2026

| Camada | Resultado |
|---|---|
| Banco (fases 1 a 4A, `supabase/tests/fase4a_medicoes.sql`, casos M01–M06) | todos passaram |
| Unidade (Vitest) | 84/84 |
| Ponta a ponta no HTML de teste | 10/10 (novo: `e2e-html/medicoes4a.spec.ts`) |
| Ponta a ponta com o servidor | 12/12 |

## O que o banco garante (testado)
- Planilha só por interno com permissão; encarregado não vê preços; item medido em medição aprovada não muda preço/quantidade/unidade; quantidade não fica abaixo do medido.
- Numeração da medição por obra; período sem sobreposição; item repetido recusado; acumulado acima do contratado recusado (também somando medições anteriores).
- Envio sem valor recusado; valores calculados e congelados no envio (400 × 85,50 + 100 × 42 = R$ 38.400,00; líquido com 5% = R$ 36.480,00); medição enviada não muda.
- Cliente não vê rascunho, vê a enviada, não reprova sem motivo e aprova (aprovação registrada com o usuário).
- Faturar só com permissão de financeiro; gera conta a receber do líquido; lançamento gerado não pode ter valor alterado nem ser forjado manualmente.
- Liquidação exige data e valor, sem data futura; liquidado travado; estorno exige motivo novo; cancelado travado.
- Pedido aprovado gera conta a pagar; pedido cancelado cancela a conta.
- Engenheiro sem financeiro e cliente não veem lançamentos; outra empresa não vê nada.

## Defeitos encontrados e corrigidos durante os testes
1. Faturamento falhava porque o gatilho do servidor era barrado pela própria regra "lançamento com origem é do sistema" → o gatilho agora sinaliza que é operação do sistema.
2. Código do item da planilha era descartado na sincronização (o campo `codigo` era tratado como gerado pelo servidor em todas as tabelas) → exceção para a planilha.
3. "1.000" colado do Excel virava 1 → leitura no padrão brasileiro (ponto de milhar).
4. Rodapé de janelas com muitos botões saía da tela → rodapé quebra linha; boletim usa janela larga.

## Riscos e limitações (avaliação crítica)
- **Sem reajuste contratual** (índices INCC etc.) nem medição por percentual de etapa: só quantidade × preço.
- **Retenção** só é registrada; não há conta de devolução da retenção ao fim do contrato.
- **Financeiro gerencial, não contábil:** sem plano de contas, conciliação bancária, boleto ou NF-e. Parcelamento é feito com vários lançamentos.
- O vencimento padrão da conta gerada pela medição (30 dias) é fixo; ajuste manual no lançamento.
- O cliente aprova pelo app; não há assinatura no boletim (pode-se anexar o PDF assinado em Documentos).
- Os valores do resumo dependem do que é lançado: custo de mão de obra própria (jornadas) ainda não vira lançamento automaticamente.
