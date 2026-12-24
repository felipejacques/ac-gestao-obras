# 9. Critérios de aceitação

## Fase 1 — Fundação

| # | Critério | Como é verificado |
|---|---|---|
| F1-01 | Usuário cria conta, confirma e-mail, entra e sai | Teste E2E + manual |
| F1-02 | Primeiro acesso sem convite cria a empresa e torna o usuário Administrador geral, com 12 perfis e 14 categorias padrão | Teste SQL |
| F1-03 | Convite só é aceito por e-mail confirmado e vincula com o perfil escolhido | Teste SQL T02 |
| F1-04 | Uma empresa não lê nem grava dados de outra | Testes SQL T10–T13 |
| F1-05 | Colaborador vê só obras vinculadas, não vê valores, clientes, auditoria nem outros usuários | Testes SQL T20–T35 |
| F1-06 | Usuário-cliente vê só obras do próprio cliente e nenhum custo interno | Testes SQL T40–T43 |
| F1-07 | Ninguém altera o próprio perfil ou permissões; sempre há um administrador ativo | Testes SQL T30, T31, T73 |
| F1-08 | Exceção individual concede e nega permissão com precedência sobre o perfil | Testes SQL T80, T81 |
| F1-09 | Registros não podem ser excluídos; arquivamento exige permissão e justificativa | Testes SQL T29, T64, T70 |
| F1-10 | Toda alteração gera auditoria com autor, valor anterior e novo | Testes SQL T71, T72 |
| F1-11 | Códigos automáticos e sequenciais, imutáveis | Testes SQL T01, T74 |
| F1-12 | CPF/CNPJ validados (dígitos verificadores) e únicos por empresa | Unidade + SQL T75 |
| F1-13 | Dashboard mostra somente dados que o usuário pode ver; cards levam à lista filtrada | SQL T26/T52 + E2E |
| F1-14 | Obra criada offline aparece como "Salvo no dispositivo", sincroniza ao reconectar sem duplicar | E2E |
| F1-15 | Edição concorrente gera "Conflito", sem sobrescrever silenciosamente | Unidade (motor de sincronização) |
| F1-16 | Logo e cor primária configuradas refletem em toda a interface; modo claro/escuro | Manual + E2E |
| F1-17 | Interface utilizável em 360 px (celular), 768 px (tablet) e 1280 px+ (computador) | E2E com viewports |
| F1-18 | Menus exibem somente módulos permitidos e já implementados (sem botões fictícios) | Unidade + manual |
| F1-19 | Datas DD/MM/AAAA, moeda R$, textos em pt-BR | Unidade |
| F1-20 | Dados de demonstração ficam em empresa separada marcada como demonstração | Teste SQL D04/D05 |

## Fases 2 a 5 (resumo — detalhados no início de cada fase)
* **F2:** RDO criado offline com fotos e assinatura sincroniza sem perda; RDO aprovado fica bloqueado e correção gera revisão; OS finalizada pré-preenche o RDO; PDF sem cortes/sobreposições.
* **F3:** estoque nunca negativo sem justificativa autorizada; avanço físico do cronograma é calculado dos RDOs; alertas de manutenção disparam por data, horas ou km.
* **F4:** quantidade medida nunca ultrapassa a contratada nem é medida duas vezes; cliente não acessa custos; financeiro distingue previsto, comprometido, incorrido, faturado e pago.
* **F5:** todo texto gerado por IA fica marcado como sugestão até revisão humana; a IA não cria quantidades, horários ou ocorrências inexistentes.
