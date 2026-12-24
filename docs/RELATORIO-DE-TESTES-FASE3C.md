# Relatório de testes: Fase 3C (suprimentos e equipamentos)

Data: 24/12/2026.

| Conjunto | Resultado |
|---|---|
| Banco: `supabase/tests/fase3c_suprimentos.sql` | Passou (S01 a S06) |
| Banco: regressão (Fase 1, 2A, 2B, 2C, 3A, 3B) | Passou |
| Unidade (Vitest) | 79 de 79 (7 novos: saldo e custo médio, estorno, total do pedido, recebimento parcial, melhor cotação, previsão de manutenção, correspondência com o catálogo) |
| Ponta a ponta no HTML de teste | 9 de 9 (novo: `suprimentos3c.spec.ts`) |
| Ponta a ponta Fase 1 no servidor local com a migração 3C | 12 de 12 |

## Banco
| Teste | O que verifica |
|---|---|
| S01 | CNPJ normalizado e conferido; CNPJ repetido recusado. |
| S02 | Código automático. Locado sem locadora recusado. Plano sem intervalo recusado. Leitura só muda por evento. A alocação muda a obra e a situação. Leitura menor sem justificativa e data futura recusadas. A preventiva atualiza o plano. Evento imutável. Colaborador não vê equipamentos nem fornecedores. |
| S03 | Material repetido recusado. Saldo 70 após entrada e saída. Saldo insuficiente, ajuste sem justificativa e "entrada de transferência" manual recusados. A transferência gera a entrada no destino. O estorno desfaz os dois lados. Estorno duplo recusado. Saldo negativo aceito com justificativa e marcado. Movimento imutável. Encarregado só consulta e não vê obra sem vínculo. |
| S04 | Colaborador cria a solicitação só em obra vinculada e só vê as próprias. Quantidade zero recusada. Colaborador não aprova. Numeração por obra. Reprovar sem motivo recusado. Aprovada não muda. |
| S05 | Total 40 × 39,90 + 120 = 1.716,00 calculado no servidor. Não pula etapa. Quem criou não aprova. Enviado não muda. Encarregado não vê pedido não aprovado e vê o aprovado. O diretor aprova e a solicitação vai para "Em compra". Recebimento parcial com o custo do pedido. Acima do pedido sem justificativa e material diferente do item recusados. O recebimento total fecha o pedido e a solicitação. Pedido recebido não cancela. |
| S06 | Outra empresa não vê nada. |

## Ponta a ponta
Fornecedor com CNPJ inválido recusado na tela. Catálogo. Entrada com NF e custo. Saída acima do saldo bloqueada sem justificativa. Transferência e estorno (saldo volta a 70). Solicitação aprovada, pedido gerado com os itens, total R$ 1.716,00 na tela, cotação, envio, aprovação, **PDF gerado**, recebimento parcial (25) e total (15), solicitação "Atendida", saldo 110. Equipamento com plano por horímetro, preventiva, alocação **sem internet** e aviso "faltam 15 h". Tela no celular (390 px). Nenhum erro de JavaScript.

Capturas: `docs/capturas/70-pedido-recebido.png`, `71-estoque.png`, `72-equipamentos-celular.png`.

## Avaliação crítica
- **Estoque por obra, sem almoxarifado central.** Empresas com depósito central precisam cadastrar o depósito como uma "obra". Funciona, mas é um contorno.
- **Custo médio simples** (média ponderada das entradas com valor). Não é PEPS nem custo contábil. Serve para gestão, não para contabilidade.
- **Saldo no celular** inclui lançamentos ainda não enviados. Duas pessoas sem internet podem tirar o mesmo material e o servidor aceita a segunda saída só com justificativa. Se não houver justificativa, a segunda fica como falha em "Envios pendentes" para corrigir.
- **Integração com OS/RDO** casa apenas nome e unidade idênticos. É deliberado (não inventar dados), mas exige catálogo disciplinado.
- **Cotação** é registro manual dos valores recebidos. Não há envio de cotação ao fornecedor nem portal do fornecedor.
- **Alçada de aprovação por valor** não existe: qualquer perfil com "Aprovar" em Compras aprova qualquer valor. Recomenda-se a Fase 4 (financeiro) trazer limites por perfil.
- **Combustível:** litros e custo são registrados, mas o consumo médio (L/h ou km/L) ainda não é calculado.
