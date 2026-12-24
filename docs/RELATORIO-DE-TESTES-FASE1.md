# Relatório de testes — Fase 1 (Fundação)

**Data:** 19/12/2026 · **Versão:** 1.0.0-fase1 · **Resultado geral:** ✅ 93 de 93 verificações automatizadas aprovadas (62 de banco, 19 de unidade, 12 ponta a ponta)

## 1. Ambiente de teste
| Item | Versão |
|---|---|
| Banco | PostgreSQL 16 |
| Autenticação | Supabase Auth (GoTrue) v2.180.0 — o mesmo serviço usado no Supabase |
| API | PostgREST 12.2.3 — o mesmo usado no Supabase |
| Navegador | Google Chrome (headless) via Playwright |
| Node.js | 22 |

O Supabase não pôde ser iniciado via Docker no ambiente de desenvolvimento (as imagens não puderam ser baixadas), então os mesmos componentes do Supabase foram executados diretamente, com um gateway que reproduz as rotas `/auth/v1` e `/rest/v1` (`app/e2e/gateway.mjs`). O armazenamento de arquivos (upload da logo) **não** foi testado de ponta a ponta por isso; deve ser validado em homologação (item 6).

## 2. Testes de segurança do banco (SQL) — 62 verificações aprovadas
Arquivo: `app/supabase/tests/fase1_seguranca.sql` · Executar: `npm run test:db`

| Código | Verificação | Resultado |
|---|---|---|
| T01 | Códigos sequenciais `OB-AAAA-0001`, `CL-AAAA-0001` | ✅ |
| T02 | Convite não é aceito com e-mail não confirmado | ✅ |
| T03 | Administrador vê todos os membros | ✅ |
| T10–T13 | Isolamento entre empresas: leitura, gravação, referência cruzada, alteração | ✅ |
| T20–T29 | Colaborador: só obra vinculada; sem valores, clientes, auditoria, convites; não edita, não cria, não exclui; dashboard restrito | ✅ |
| T30–T31 | Colaborador não se autopromove nem concede permissão a si mesmo | ✅ |
| T35 | Colaborador sem vínculo não vê obras | ✅ |
| T40–T43 | Cliente: só obras e cadastro do próprio cliente, sem custos | ✅ |
| T50–T54 | Financeiro vê valores de todas as obras, não edita obra, não vê auditoria | ✅ |
| T60–T64 | Engenheiro: edita só obra vinculada, versão incrementa, sem financeiro, não arquiva | ✅ |
| T70–T72 | Arquivar exige justificativa; auditoria registra ação, autor e valor anterior | ✅ |
| T73–T77 | Admin não se desativa; código imutável; CPF/CNPJ único; conclusão exige data; perfil admin fixo | ✅ |
| T80–T81 | Exceções individuais concedem e negam com prioridade | ✅ |
| T90–T91 | Anônimo não lê nada; auditoria não pode ser apagada | ✅ |
| D01–D05 | Empresa de demonstração separada e marcada | ✅ |

## 3. Testes de unidade — 19 aprovados
Executar: `npm test`
* CPF/CNPJ (dígitos verificadores, formatação)
* Datas DD/MM/AAAA sem erro de fuso, moeda R$, percentuais, números digitados em pt-BR
* Menu exibe apenas módulos permitidos
* Tradução de erros do banco para português
* **Motor de sincronização offline (10 cenários):** criação offline e envio ao reconectar; reenvio sem duplicar; fusão de edições pendentes; envio só dos campos alterados; **detecção de conflito** sem sobrescrever; resolução "manter minha versão" e "usar a do servidor"; falha de permissão sem bloquear outros registros; atualização do servidor sem apagar alterações locais; reenvio de alteração já aplicada no servidor não gera conflito falso.

## 4. Testes ponta a ponta (navegador) — 12 aprovados
Arquivo: `app/e2e/fase1.spec.ts` · Executar: `npm run test:e2e`

| # | Cenário | Resultado |
|---|---|---|
| 1 | Criar conta → primeiro acesso → criar empresa → dashboard vazio e menu do administrador | ✅ |
| 2 | Cliente: CNPJ inválido recusado; válido salvo com código e sincronizado | ✅ |
| 3 | Obra: validação de status/datas, criação com valores, página com abas, histórico | ✅ |
| 4 | Dashboard reflete a obra; cartão "Em andamento" leva à lista filtrada | ✅ |
| 5 | **Obra criada sem internet** fica "Aguardando sincronização" e sincroniza ao reconectar, recebendo o código, sem duplicar | ✅ |
| 6 | **Edição simultânea** em duas sessões gera "Conflito"; nada é sobrescrito até a decisão | ✅ |
| 7 | Convite de colaborador → cadastro → vê só a obra vinculada, sem botões de edição nem valores; **chamadas diretas à API com o token dele** não retornam valores nem clientes e a exclusão é recusada (403) | ✅ |
| 8 | Arquivamento exige justificativa e remove a obra da lista | ✅ |
| 9 | Configurações de identidade visual, modo escuro e matriz de permissões | ✅ |
| 10 | Celular (390×844): navegação inferior, cards, ações rápidas, menu | ✅ |
| 11 | Tablet (820×1180) | ✅ |
| 12 | Empresa de demonstração criada separada, com 7 obras | ✅ |

Defeitos encontrados e corrigidos durante os testes:
* Gráfico do dashboard ultrapassava a largura da tela no celular e cobria a barra inferior → corrigido.
* Na empresa de demonstração o nome do usuário aparecia como o início do e-mail → passa a reutilizar o nome cadastrado.
* A matriz de permissões padrão aplicava o curinga por cima de permissões específicas (ex.: Engenheiro recebia edição de clientes) → o específico agora prevalece; a matriz publicada foi gerada do banco.
* Rótulos dos campos obrigatórios incluíam "*" no nome acessível (leitores de tela) → corrigido.

## 5. Outros
* **PWA offline:** build de produção servido localmente; com a rede desligada, o app abre normalmente pelo service worker. Manifesto em pt-BR com ícones da logo.
* **Build:** TypeScript sem erros; lint sem erros (apenas avisos de estilo).
* **Acessibilidade:** navegação por teclado, foco visível dourado, rótulos em todos os campos, áreas de toque ≥ 44 px, tabela alternativa para cada gráfico, contraste AA nos textos (dourado escurecido sobre fundo claro).
* **Capturas de tela:** `docs/capturas/`.

## 6. Pendente de validação no ambiente de homologação (Supabase real)
1. Upload da logo (Storage).
2. E-mails de confirmação e recuperação de senha via SMTP configurado.
3. Instalação do PWA em Android, iPhone e Windows reais.
4. Teste de carga com volume real de obras.
