# 8. Plano de desenvolvimento

Cada fase só é encerrada quando seus critérios de aceitação (documento 9) passam. Uma fase nova não começa com funcionalidade crítica da anterior quebrada.

| Fase | Entregas | Estimativa* |
|---|---|---|
| **1 — Fundação** | Arquitetura, banco de dados com RLS, autenticação (cadastro, login, recuperação de senha), onboarding da empresa, convites, usuários, perfis, matriz de permissões, exceções individuais, acesso por obra, identidade visual (logo, cores, claro/escuro), layout responsivo (menu recolhível + navegação inferior no celular), busca global, dashboard com indicadores clicáveis e filtros, cadastro de clientes e obras (página com abas), arquivamento com justificativa, auditoria, base offline (PWA + IndexedDB + fila de sincronização), empresa de demonstração | 3–4 semanas |
| **2 — Operação de campo** | RDO completo (clima por API, HH, numeração, 9 status, revisões), OS com execução em campo, atividades/Kanban, ocorrências, fotos e vídeos (câmera, marcações, compressão, antes/depois), galeria, documentos, assinaturas manuscritas com evidências, PDF do RDO e da OS, offline completo com fila de fotos, portal do colaborador completo | 6–8 semanas |
| **3 — Gestão operacional** | Cronograma (EAP, Gantt, dependências, linha de base, caminho crítico, curva S), equipes e jornada, equipamentos com manutenção por data/horímetro/km, estoque integrado (RDO/OS → estoque), solicitações, compras, fornecedores, calendário | 6–8 semanas |
| **4 — Gestão avançada** | Medições e boletins (PDF/Excel), financeiro por obra, segurança do trabalho (DDS, APR, PT, EPI, NRs), qualidade, construtor de formulários, portal do cliente | 6–8 semanas |
| **5 — Inteligência e automação** | IA (áudio → texto técnico, consolidação de relatórios, inconsistências), indicadores avançados, notificações (internas, e-mail, push), integrações (Google Drive, WhatsApp oficial), otimização de desempenho, avaliação crítica final (item 33) | 4–6 semanas |

\* Estimativa de calendário para desenvolvimento contínuo assistido, incluindo testes e documentação.

## Entregáveis de cada fase
* Código-fonte + migrações SQL
* Testes automatizados (SQL de segurança, unidade, ponta a ponta)
* Relatório de testes
* Atualização dos manuais (administrador e usuário) e da lista de limitações

## Processo
1. Migração SQL + testes de segurança (RLS) primeiro.
2. Telas e integração.
3. Testes ponta a ponta em computador, tablet e celular.
4. Revisão de acessibilidade (contraste, teclado, rótulos).
5. Publicação em ambiente de homologação → validação do usuário → produção.
