# Fechamento da Fase 2: operação de campo

| Etapa | Entregue | Manual | Testes |
|---|---|---|---|
| 2A | Diário de obras (RDO): clima, mão de obra, fotos, 9 status, revisões, assinatura, PDF | MANUAL-RDO.md | RELATORIO-DE-TESTES-FASE2A.md |
| 2B | Ordens de serviço com execução em campo offline, assinatura, PDF, importação no RDO | MANUAL-OS.md | RELATORIO-DE-TESTES-FASE2B.md |
| 2C | Atividades (Kanban), ocorrências com tratativa, galeria com antes/depois e marcação, documentos com versões | MANUAL-CAMPO-2C.md | RELATORIO-DE-TESTES-FASE2C.md |
| 2D | "Meu dia" do colaborador, envios pendentes, fotos só no Wi-Fi, limpeza de cache, painel de campo no Dashboard | MANUAL-COLABORADOR-E-ENVIOS.md | RELATORIO-DE-TESTES-FASE2D.md |

**Situação dos testes em 24/12/2026:**
- **Banco:** todos os conjuntos passam (Fase 1, demonstração, 2A, 2B, 2C).
- **Unidade:** 58 de 58.
- **Ponta a ponta:** 6 de 6 no HTML de teste e 12 de 12 no servidor local.

## Avaliação crítica da Fase 2

**O que está sólido:**
- As regras ficam no banco: permissões, transições de status, imutabilidade e arquivamento sem exclusão.
- A interface só reflete essas regras, e o motor offline foi testado com queda de rede, reenvio e conflitos.

**Riscos que continuam abertos:**
1. **Nada foi validado em Supabase real nem em celular físico.** É o maior risco. Recomendação: um piloto em 1 obra por 1 semana antes de ampliar.
2. **Sincronização completa (não incremental):** a cada sincronização, o aparelho baixa todos os registros visíveis. Com centenas de RDOs e milhares de fotos por empresa, isso pesa na rede móvel. Sincronização incremental por data de alteração está prevista na Fase 5. Se o piloto mostrar lentidão, deve ser antecipada.
3. **Fila sem envio em segundo plano:** o envio só acontece com o app aberto. Background Sync não existe no iPhone. A orientação ao usuário é abrir o app no Wi-Fi ao fim do dia.
4. **Sem limite de fotos por registro:** depende do bom senso da equipe e do plano de armazenamento do Supabase.
