# A&C Gestão de Obras — código-fonte

React 19 + TypeScript + Vite + Tailwind CSS 4 (PWA) · Supabase (PostgreSQL, Auth, Storage) · Dexie (IndexedDB)

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento (http://localhost:5173) |
| `npm run build` | build de produção em `dist/` (com service worker) |
| `npm test` | testes de unidade (formatação, CPF/CNPJ, motor de sincronização offline) |
| `npm run test:db` | testes de segurança do banco (RLS) — requer PostgreSQL/Supabase local |
| `npm run test:e2e` | testes ponta a ponta (Playwright) — requer backend local e `.env.local` |
| `npm run db:start` / `db:reset` | sobe / recria o Supabase local |

Estrutura:
```
src/lib         formatação pt-BR, CPF/CNPJ, permissões, tipos, erros
src/offline     IndexedDB, fila e motor de sincronização com detecção de conflitos
src/auth        sessão, empresa ativa, permissões efetivas, sincronização automática
src/components  layout (menu recolhível, navegação inferior), busca global, componentes de UI
src/pages       telas (acesso, dashboard, obras, clientes, usuários, auditoria, configurações)
supabase/       migrações SQL e testes de segurança
e2e/            testes ponta a ponta e gateway local de testes
```
Instalação completa: `../docs/INSTALACAO.md`.
