# 7. Matriz de permissões

Ações: **V** visualizar · **C** criar · **E** editar · **A** aprovar · **S** assinar · **X** exportar · **K** cancelar · **R** arquivar

Escopo de obras: **Todas** = vê todas as obras da empresa · **Vinculadas** = só obras em que está na equipe · **Do cliente** = só obras do próprio cliente.

As permissões são aplicadas **no banco de dados** (RLS). O administrador pode:
1. editar a matriz de qualquer perfil (exceto Administrador geral, que é fixo);
2. criar perfis personalizados;
3. conceder ou negar ações individualmente para um usuário (exceção tem precedência sobre o perfil);
4. definir em quais obras cada usuário atua.

Regras fixas no servidor: ninguém altera o próprio perfil ou as próprias permissões; sempre existe ao menos um administrador ativo; ninguém exclui registros operacionais.

| Módulo | Admin | Diretor | Gestor op. | Engenheiro | Supervisor | Encarregado | Téc. segurança | Almoxarife | Financeiro | Colaborador | Fiscal | Cliente |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Escopo de obras | Todas | Todas | Todas | Vinculadas | Vinculadas | Vinculadas | Todas | Todas | Todas | Vinculadas | Vinculadas | Do cliente |
| Dashboard | tudo | VX | VCEAXKR | VCEASX | VCESX | V | V | V | V | — | — | — |
| Obras e projetos | tudo | VCEAXR | VCEAXKR | VEX | V | V | V | V | V | V | V | V |
| Diário de obras — RDO | tudo | VAX | VCEAXKR | VCEASX | VCEASX | VCES | V | — | — | VC | VASX | VASX |
| Ordens de serviço | tudo | VAX | VCEAXKR | VCEASX | VCEASX | VCES | — | — | — | VE | V | VS |
| Planejamento e cronograma | tudo | VX | VCEAXKR | VCEASX | VCESX | — | — | — | — | — | V | V |
| Atividades e tarefas | tudo | VX | VCEAXKR | VCEASX | VCESX | VCE | — | — | — | VE | — | — |
| Equipes e colaboradores | tudo | VX | VCEAXKR | VCEASX | VCESX | — | V | — | — | — | — | — |
| Controle de jornada | tudo | VX | VCEAXKR | VCEASX | VCESX | VC | — | — | — | VC | — | — |
| Equipamentos e veículos | tudo | VX | VCEAXKR | VCEASX | VCESX | V | — | VCE | — | — | — | — |
| Materiais e estoque | tudo | VX | VCEAXKR | VCEASX | VCESX | V | — | VCEXK | — | — | — | — |
| Solicitações | tudo | VX | VCEAXKR | VCEASX | VCESX | VC | — | VE | — | VC | — | VC |
| Compras | tudo | VAX | VCEAXKR | VCEASX | VCESX | — | — | VC | VCE | — | — | — |
| Ocorrências | tudo | VX | VCEAXKR | VCEASX | VCESX | VC | VCEAX | — | — | VC | VC | V |
| Segurança do trabalho | tudo | VX | VCEAXKR | VCEASX | VCESX | VC | VCEASXK | — | — | VC | V | — |
| Controle de qualidade | tudo | VX | VCEAXKR | VCEASX | VCESX | VC | — | — | — | — | VCA | — |
| Medições de serviços | tudo | VAX | VCEAXKR | VCEASX | VCESX | — | — | — | VCEX | — | VA | VAX |
| Controle financeiro | tudo | VEAX | V | — | — | — | — | — | VCEXK | — | — | — |
| Galeria de fotos e vídeos | tudo | VX | VCEAXKR | VCEASX | VCESX | VC | VC | — | — | VC | V | V |
| Documentos | tudo | VX | VCEAXKR | VCEASX | VCESX | V | VCE | — | — | V | V | VX |
| Clientes | tudo | VCEAXR | VCEAXKR | V | V | — | — | — | VCE | — | — | — |
| Fornecedores | tudo | VX | VCEAXKR | VCEASX | VCESX | — | — | VCE | VCE | — | — | — |
| Relatórios | tudo | VX | VCEAXKR | VCEASX | VCESX | — | VX | VX | VX | — | VX | — |
| Calendário | tudo | VX | VCEAXKR | VCEASX | VCESX | V | V | V | — | V | — | — |
| Notificações | tudo | VX | VCEAXKR | VCEASX | VCESX | V | V | V | V | V | V | V |
| Usuários e permissões | tudo | V | V | — | — | — | — | — | — | — | — | — |
| Configurações | tudo | V | V | — | — | — | — | — | — | — | — | — |
| Auditoria | tudo | V | V | — | — | — | — | — | — | — | — | — |

O usuário-cliente enxerga apenas o próprio cadastro de cliente, por regra específica, mesmo sem a permissão do módulo Clientes.

A matriz acima foi gerada diretamente do banco de dados e é exatamente a carregada pelo script `perfis_padrao` em cada empresa nova, e pode ser editada pela tela **Usuários e permissões → Perfis**.
