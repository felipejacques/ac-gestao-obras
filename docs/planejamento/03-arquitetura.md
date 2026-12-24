# 3. Arquitetura tecnológica

## 3.1 Visão geral

```
┌───────────────────────────── Dispositivos ─────────────────────────────┐
│  Windows · Mac · Android · iOS · Tablets · Navegadores                 │
│  PWA instalável (React + TypeScript + Tailwind)                        │
│   ├─ Service Worker (Workbox): app shell e recursos em cache           │
│   ├─ IndexedDB (Dexie): cópia local dos dados + fila de sincronização  │
│   └─ Motor de sincronização: envia a fila, detecta conflitos (versão)  │
└───────────────────────────────┬────────────────────────────────────────┘
                                │ HTTPS (JWT)
┌───────────────────────────────▼────────────────────────────────────────┐
│ Supabase                                                               │
│   ├─ Auth (GoTrue): e-mail/senha, recuperação, hash bcrypt             │
│   ├─ PostgREST: API REST gerada a partir do banco                      │
│   ├─ PostgreSQL 15+: tabelas, triggers, auditoria, RLS por empresa,    │
│   │                  por obra e por permissão                          │
│   ├─ Storage: arquivos privados por empresa (fotos, PDFs, logos)       │
│   ├─ Edge Functions (Fase 2+): PDF, clima, e-mail, IA, push            │
│   └─ Backups diários automáticos (plano Pro) + PITR opcional           │
└────────────────────────────────────────────────────────────────────────┘
```

## 3.2 Escolhas e justificativas

| Camada | Escolha | Justificativa |
|---|---|---|
| Frontend | **React 19 + TypeScript + Vite** | O briefing sugere Next.js "ou equivalente". Escolhi Vite porque o sistema é 100% autenticado e offline-first: renderização no servidor (SSR) não traz ganho de SEO nem de desempenho atrás do login e complica o service worker. O Vite gera um PWA estático que pode ser hospedado em qualquer CDN (Vercel, Netlify, Cloudflare Pages) a custo zero ou quase. |
| Estilo | **Tailwind CSS 4** + componentes próprios reutilizáveis | Consistência visual, tema claro/escuro e cores da empresa por variáveis CSS. |
| Ícones / gráficos | lucide-react / Recharts | Leves, livres, acessíveis. |
| PWA | vite-plugin-pwa (Workbox) | Instalação sem loja, cache do app, atualização automática. |
| Dados locais | **IndexedDB via Dexie** | Armazenamento persistente para offline, consultas indexadas. |
| Backend | **Supabase** | PostgreSQL gerenciado + Auth + Storage + API automática + RLS. Reduz drasticamente o código de servidor e aplica as permissões no próprio banco. Código aberto: pode ser auto-hospedado se necessário. |
| Banco | **PostgreSQL** | Integridade referencial, triggers de auditoria, RLS, JSONB para formulários personalizáveis. |
| Testes | Vitest (unidade), SQL com asserções (segurança/RLS), Playwright (ponta a ponta) | |
| Versionamento | Git | |

## 3.3 Multiempresa e isolamento
* Toda tabela de negócio tem `empresa_id`.
* Funções `fn_is_membro`, `fn_tem_permissao(empresa, módulo, ação)` e `fn_pode_ver_obra(...)` são usadas por **todas** as políticas RLS.
* Escopo por obra: perfis sem "todas as obras" só veem obras às quais estão vinculados (`obra_membros`). Usuários do tipo cliente só veem obras do próprio cliente.
* Dados financeiros ficam em tabelas separadas (`obra_financeiro`), protegidas pela permissão do módulo Financeiro. RLS é por linha, então separar a tabela é o que impede que um colaborador leia o valor da obra.

## 3.4 Offline e sincronização
* IDs (UUID) são gerados no dispositivo. Reenviar um registro não duplica (a chave primária impede).
* Cada registro tem `versao`. Uma edição só é aplicada no servidor se a versão for a mesma que o dispositivo conhecia. Caso contrário, o registro fica em **Conflito** para o usuário decidir.
* Status visíveis: Salvo no dispositivo · Aguardando sincronização · Sincronizando · Sincronizado · Falha de sincronização · Conflito.
* Rascunhos são gravados a cada alteração de campo, então fechar o app não perde o que foi digitado.
* Fase 1 implementa a base (obras e clientes offline). A Fase 2 estende para RDO, OS, fotos e assinaturas (fotos em fila de upload separada).

## 3.5 Segurança e LGPD
* Senhas: Supabase Auth (bcrypt). Nunca armazenadas pelo app.
* Sessão: JWT curto com renovação automática.
* Exclusão bloqueada por privilégio: `authenticated` não tem DELETE em tabelas operacionais.
* Auditoria imutável (somente leitura, sem UPDATE/DELETE).
* Arquivos em bucket privado, acessados por URL assinada.
* Minimização: o diretório de colegas expõe somente nome e cargo; e-mail/telefone só para quem gerencia usuários.
* Convites só são aceitos com e-mail confirmado.
* Ambientes separados: projeto Supabase de desenvolvimento e outro de produção; dados de demonstração ficam em uma **empresa de demonstração separada**.

## 3.6 Estrutura do código
```
app/
  src/
    lib/        cliente Supabase, formatação pt-BR, validação CPF/CNPJ, permissões
    offline/    Dexie (IndexedDB), fila e motor de sincronização
    auth/       contexto de sessão e empresa ativa
    components/ layout (menu recolhível, barra superior, navegação inferior), UI
    pages/      telas por módulo
  supabase/
    migrations/ scripts SQL versionados
    tests/      testes de segurança (RLS) em SQL
  e2e/          testes ponta a ponta (Playwright)
docs/           planejamento, manuais, instalação
```
