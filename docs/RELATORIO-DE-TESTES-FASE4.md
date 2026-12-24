# Fechamento da Fase 4 — relatório de testes e avaliação crítica

Data: 24/12/2026

## Entregue
| Etapa | Conteúdo |
|---|---|
| 4A | Planilha contratual (colar do Excel), medições com retenção e aprovação do cliente, boletim em PDF/Excel/CSV; financeiro de obra (a pagar/receber, liquidação, estorno, resumo orçado × comprometido × pago × medido × recebido) |
| 4B | Segurança do trabalho (DDS, APR com matriz de risco, PT por NR com liberação, ficha de EPI NR-6); qualidade (FVS com modelos, não conformidade automática, reinspeção) |
| 4C | Formulários personalizados (construtor versionado, preenchimento offline, PDF/Excel); portal do cliente (pendências de aprovação, avanço, diários, fotos, documentos) |

## Resultado dos testes (estado final da fase)
| Camada | Resultado |
|---|---|
| Banco — baterias das fases 1, 2A, 2B, 2C, 3A, 3B, 3C, 4A, 4B, 4C | 10/10 passaram |
| Unidade (Vitest) | 94/94 |
| Ponta a ponta no HTML de teste (PGlite no navegador) | 12/12 |
| Ponta a ponta com o servidor (Postgres + PostgREST + autenticação) | 12/12 |
| Tipagem (tsc) | sem erros |

## Avaliação crítica (sem maquiagem)
**O que está sólido**
- Regras de negócio críticas estão no servidor (gatilhos + RLS), não só na tela: valores de medição congelados no envio, lançamentos gerados pelo sistema não editáveis, PT só liberada com checklist completo, EPI imutável, formulário enviado imutável. Cada regra tem teste que tenta burlar.
- Segregação de funções básica: quem elabora APR/PT/pedido não aprova (exceto administrador).

**Riscos e lacunas que importam**
1. **Nada disso foi validado com dados e usuários reais.** Os testes provam regras, não usabilidade em canteiro (luva, sol, sinal fraco). Antes de produção: piloto em uma obra por 2–4 semanas.
2. **Financeiro é gerencial**: sem conciliação bancária, NF-e, boleto ou plano de contas. Não substitui o ERP/contabilidade; o ideal é integrar (Fase 5) ou exportar.
3. **Medição sem reajuste por índice** e sem controle de devolução de retenção. Contratos com INCC precisam de ajuste manual.
4. **Assinaturas de trabalhadores** (DDS, PT, EPI) continuam em papel. Para valor probatório maior, avaliar assinatura no aparelho por trabalhador.
5. **Volume**: tudo é baixado para o aparelho por empresa. Com muitas obras/anos de dados, a sincronização inicial fica pesada — sincronização incremental e por obra está planejada na Fase 5 (desempenho).
6. **HTML de teste** roda o banco no navegador: serve para avaliar fluxos, não desempenho nem multiusuário real.
7. Modelos de FVS e checklists de PT são **sugestões**; a responsabilidade técnica pelo conteúdo é da empresa.
