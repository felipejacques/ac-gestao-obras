# Manual do administrador — Fase 1

## 1. Criar a empresa
No primeiro acesso, informe razão social, nome fantasia e CNPJ. Quem cria a empresa vira **Administrador geral**. O sistema cria automaticamente:
* 12 perfis padrão (Administrador geral, Diretor, Gestor operacional, Engenheiro, Supervisor, Encarregado, Técnico de segurança, Almoxarife, Financeiro, Colaborador, Fiscal, Cliente);
* 14 tipos de serviço (Construção civil, Montagem industrial, Manutenção preventiva etc.).

## 2. Identidade visual (Configurações → Identidade visual)
* **Logomarca:** PNG, JPG, WEBP ou SVG até 5 MB. Aparece no menu e (Fase 2) nos relatórios PDF.
* **Cores:** a cor primária muda botões e destaques na hora (prévia ao vivo). O botão *Cores da logo A&C* restaura o dourado #C9A44C e o grafite #1F1F1F.
* Cada usuário escolhe **modo claro ou escuro** no ícone de lua/sol da barra superior.

## 3. Convidar usuários (Usuários e permissões → Convites)
1. Clique em **Convidar usuário**, informe nome, e-mail, cargo e perfil.
2. Para o perfil **Cliente**, escolha também o cliente: essa pessoa verá apenas as obras desse cliente.
3. Envie à pessoa o link de cadastro mostrado na tela. Ela deve criar a conta **com o mesmo e-mail** do convite e confirmar o e-mail.
4. Ao entrar, o convite é aceito automaticamente. Convites valem 30 dias e podem ser revogados.

> O envio automático do convite por e-mail entra na Fase 5 (notificações). Na Fase 1, o administrador repassa o link.

## 4. Acesso às obras
* Perfis com **"Acessa todas as obras"** (Diretor, Gestor operacional, Técnico de segurança, Almoxarife, Financeiro) veem todas as obras.
* Os demais (Engenheiro, Supervisor, Encarregado, Colaborador, Fiscal) veem **somente as obras em que estão na equipe**: abra a obra → aba **Equipe** → *Adicionar pessoa*.
* Clientes veem somente obras do próprio cliente.

## 5. Perfis e permissões (Usuários e permissões → Perfis e permissões)
* Matriz **módulo × ação** (Visualizar, Criar, Editar, Aprovar, Assinar, Exportar, Cancelar, Arquivar). Marque/desmarque e clique em **Salvar permissões**. Vale na hora, no servidor.
* **Novo perfil:** dê um nome, escolha o tipo (interno, colaborador ou cliente) e, se quiser, copie as permissões de um perfil existente.
* O **Administrador geral** é fixo e não pode ser alterado nem duplicado.
* Módulos marcados "(fase N)" já podem ser configurados; passam a ter efeito quando forem entregues.

## 6. Permissões individuais (Usuários e permissões → Usuários → clique no usuário)
Cada célula alterna entre **Perfil** (segue o perfil), **Sim** (concede só para esta pessoa) e **Não** (nega só para esta pessoa). A exceção tem prioridade sobre o perfil. Exemplo: um Engenheiro que precisa ver o financeiro de suas obras → *Controle financeiro / Visualizar = Sim*.

### Regras de segurança fixas
* Ninguém altera o próprio perfil, a própria situação (ativo/inativo) ou as próprias permissões.
* Sempre existe pelo menos um administrador ativo.
* Desativar um usuário corta o acesso imediatamente (o histórico dele é preservado).

## 7. Arquivar em vez de excluir
Obras e clientes não são excluídos. Use **Arquivar** e informe a justificativa (mínimo 5 caracteres). Arquivados somem das listas e indicadores, mas continuam consultáveis (filtro *Arquivadas*) e podem ser desarquivados.

## 8. Auditoria
Menu **Auditoria** (ou aba **Histórico** de cada obra/cliente): toda criação, alteração, arquivamento e mudança de permissão, com autor, data/hora, valor anterior e valor novo. O registro é imutável.

## 9. Numeração e tipos de serviço
* **Configurações → Numeração:** prefixos dos códigos (`OB-2026-0001`, `CL-2026-0001`). A numeração é gerada no servidor, por ano, sem repetição.
* **Configurações → Tipos de serviço:** inclua novos tipos ou desative os que não usa.

## 10. Empresa de demonstração
**Configurações → Demonstração** cria uma empresa separada, marcada como demonstração, com 4 clientes e 7 obras fictícias. Alterne entre a real e a de demonstração pelo menu da sua conta (avatar no canto superior direito).
