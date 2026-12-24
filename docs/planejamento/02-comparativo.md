# 2. Comparativo: aplicativo de referência × solução proposta

Legenda: ✅ possui · ◐ parcial · — não identificado no material público

| Recurso | Diário de Obra (referência) | Solução proposta (A&C Gestão de Obras) | Fase |
|---|---|---|---|
| Cadastro de várias obras | ✅ | ✅ com código automático, categorias, ART/CREA, coordenadas, página com abas | 1 |
| Clientes | ◐ (nome na obra) | ✅ cadastro completo com CPF/CNPJ validado | 1 |
| Usuários e perfis | ◐ | ✅ 12 perfis, perfis personalizados, exceções individuais, acesso por obra, **validado no banco (RLS)** | 1 |
| Auditoria | — | ✅ toda alteração com valor anterior/novo, autor e data/hora | 1 |
| Dashboard | ◐ (gráficos básicos) | ✅ indicadores clicáveis e filtros por período, cliente, categoria, status, responsável | 1 → 5 |
| Modo claro/escuro | ✅ | ✅ + cores e logo da empresa configuráveis | 1 |
| RDO completo | ✅ | ✅ + clima automático por API, cálculo de HH, numeração sequencial, 9 status | 2 |
| Revisão de RDO aprovado | ◐ (reabre) | ✅ nova revisão, versão anterior e assinaturas preservadas | 2 |
| Assinaturas | ✅ (até 6) | ✅ ilimitadas, com evidência de autoria (hash, IP, data/hora, geolocalização) | 2 |
| Ordens de serviço | — | ✅ execução em campo, pausas, extras, peças, antes/depois, alimenta o RDO | 2 |
| Offline | ✅ | ✅ fila de sincronização com detecção de conflitos e status visível por registro | 1 (base) → 2 |
| Fotos com marcações | ✅ | ✅ + classificação antes/durante/depois, comparação lado a lado, compressão inteligente | 2 |
| Checklists | ✅ | ✅ construtor de formulários com 14 tipos de campo e regras condicionais | 2 → 4 |
| Kanban de atividades | — | ✅ 9 colunas com regras de transição | 2 |
| Cronograma / Gantt / Curva S | — | ✅ EAP, dependências, linha de base, caminho crítico | 3 |
| Equipes e jornada | ◐ | ✅ competências, vencimento de treinamentos, conflitos de programação | 3 |
| Equipamentos | ◐ (lista no RDO) | ✅ horímetro, km, manutenção preventiva por data/horas/km | 3 |
| Estoque | — | ✅ integrado ao RDO e à OS, sem estoque negativo, QR Code | 3 |
| Solicitações e compras | — | ✅ | 3 |
| Segurança do trabalho | — | ✅ DDS, APR, PT, EPI, NRs (sem declarar conformidade automática) | 4 |
| Qualidade | ◐ (checklist) | ✅ inspeção, tolerância, NC, reinspeção | 4 |
| Medições | — | ✅ boletim PDF/Excel, saldo contratual, bloqueio de dupla medição | 4 |
| Financeiro por obra | — | ✅ previsto/comprometido/incorrido/faturado/pago | 4 |
| Portal do cliente | ◐ | ✅ aprovação de RDO e medição, sem acesso a custos | 4 |
| Relatórios PDF | ✅ (3 idiomas) | ✅ 16 modelos, QR Code de autenticidade, escolha do que vai ao cliente | 2 → 5 |
| Inteligência artificial | — | ✅ áudio → texto técnico, consolidação semanal/mensal, sempre revisada pelo usuário | 5 |
| Notificações configuráveis | ◐ (comentários) | ✅ internas, e-mail e push, com antecedência e responsáveis configuráveis | 5 |

## Diferenciais centrais
1. **Integração entre módulos:** um registro alimenta os demais (OS → RDO → avanço do cronograma → medição → financeiro), sem digitar duas vezes.
2. **Segurança no servidor:** as permissões são aplicadas no banco de dados (Row Level Security). Esconder um botão não é a única barreira.
3. **Rastreabilidade total:** nada operacional é apagado. Tudo é arquivado com justificativa e auditado.
4. **Campo primeiro:** atalhos grandes, uso com uma mão, offline completo com status visível.
