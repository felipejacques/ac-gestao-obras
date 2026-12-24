# Instalação, configuração e publicação

## 1. Pré-requisitos
* **Node.js 20 ou superior** (https://nodejs.org)
* **Docker Desktop** (somente para rodar o Supabase no próprio computador)
* Uma conta gratuita em **https://supabase.com** (para homologação/produção)
* Uma conta em **Vercel**, **Netlify** ou **Cloudflare Pages** (para publicar o app)

## 2. Rodar no computador (ambiente de desenvolvimento)
```bash
cd app
npm install
npx supabase start
```
O comando mostra `API URL` e `anon key`. Crie o arquivo `app/.env.local`:
```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<anon key exibida>
```
As migrações em `supabase/migrations` são aplicadas automaticamente no `supabase start`.
Para recriar o banco do zero: `npx supabase db reset`.

```bash
npm run dev     # http://localhost:5173
```
No ambiente local, a confirmação de e-mail está desligada (`enable_confirmations: false` em `supabase/config.jsonc`). Os e-mails de recuperação de senha aparecem no Mailpit em http://127.0.0.1:54324.

### Primeiro acesso
1. Clique em **Criar conta**, informe nome, e-mail e senha.
2. Na tela **Primeiro acesso**, informe razão social e CNPJ e clique em **Criar empresa**. Você vira **Administrador geral**.
3. Para conhecer o sistema com dados fictícios: **Configurações → Demonstração → Criar empresa de demonstração** (fica separada da empresa real).

## 3. Publicar em produção

### 3.1 Banco de dados (Supabase)
1. Em supabase.com, crie **dois projetos**: `ac-obras-homologacao` e `ac-obras-producao` (região São Paulo, `sa-east-1`).
2. No computador:
   ```bash
   cd app
   npx supabase login
   npx supabase link --project-ref <id-do-projeto>
   npx supabase db push            # aplica todas as migrações
   ```
3. Em **Authentication → URL Configuration**: `Site URL` = endereço publicado do app (ex.: `https://obras.araujoecezar.com.br`) e inclua `https://obras.araujoecezar.com.br/**` em *Redirect URLs*.
4. Em **Authentication → Providers → Email**: deixe **Confirm email** ligado (obrigatório para aceitar convites com segurança).
5. Em **Authentication → SMTP Settings**: configure um provedor de e-mail transacional (Resend, Brevo, Amazon SES). O SMTP padrão do Supabase é só para testes.
6. Em **Project Settings → API**, copie `Project URL` e `anon public key`.
7. O bucket privado `empresa` (logos e, nas próximas fases, fotos e documentos) é criado pela migração `20261219000200_fase1_storage.sql`.

### 3.2 Aplicativo (Vercel, como exemplo)
1. Envie a pasta `app` para um repositório Git (GitHub/GitLab).
2. Em vercel.com → *Add New Project* → importe o repositório, *Root Directory* = `app`.
3. Variáveis de ambiente: `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` do projeto de produção.
4. Build command `npm run build`, output `dist`.
5. Como é um app de página única, adicione o arquivo `app/vercel.json` (já incluído) que redireciona todas as rotas para `index.html`.

Netlify: o arquivo `app/public/_redirects` (já incluído) faz o mesmo.

### 3.3 Instalar nos dispositivos (PWA)
* **Android (Chrome):** abra o endereço → menu ⋮ → *Instalar app*.
* **iPhone/iPad (Safari):** abra o endereço → Compartilhar → *Adicionar à Tela de Início*.
* **Windows/Mac (Chrome ou Edge):** ícone de instalação na barra de endereço.

## 4. Configurações da empresa
Feitas dentro do app, sem alterar código: **Configurações** (dados, logo, cores, prefixos de numeração, tipos de serviço) e **Usuários e permissões**. Veja o `MANUAL-ADMINISTRADOR.md`.

## 5. Ambientes separados
| Ambiente | Banco | App |
|---|---|---|
| Desenvolvimento | `supabase start` (local) | `npm run dev` |
| Homologação | projeto Supabase `homologacao` | deploy de *preview* |
| Produção | projeto Supabase `producao` | deploy principal |

Nunca use dados de produção em desenvolvimento. Dados fictícios ficam somente em empresas marcadas como **demonstração**.
