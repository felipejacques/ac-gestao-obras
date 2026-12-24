# Arquivo HTML de teste (sem instalar nada)

**Arquivo:** `AC-Gestao-Obras-TESTE.html` (na raiz da pasta WADSON).

## Como usar
1. Dê dois cliques no arquivo. Ele abre no Google Chrome ou no Microsoft Edge (recomendados).
2. Na primeira abertura, o banco de dados de teste é preparado dentro do navegador. Isso leva alguns segundos.
3. Clique em **Criar conta**, informe seus dados e, em seguida, cadastre a empresa.
4. Teste à vontade: clientes, obras, dashboard, usuários e permissões, convites, auditoria, logo e cores, e a empresa de demonstração.

## O que é real e o que muda nesta versão
- O banco é o **mesmo PostgreSQL do sistema oficial**, rodando dentro do navegador. São as mesmas tabelas, numeração automática, regras de permissão (RLS), auditoria e bloqueio de exclusão. Os 62 testes de segurança do banco também passam neste modo.
- Os dados ficam **somente neste navegador, neste computador**. Nada é enviado para a internet. Outro computador ou navegador começa vazio.
- Não há envio de e-mail: a conta já nasce confirmada, e "Esqueci minha senha" não funciona aqui.
- **Convites:** cadastre o convite, saia (menu do usuário › Sair) e crie uma conta com o e-mail convidado.
- **Sem internet:** com o arquivo aberto, pressione F12 › aba Rede (Network) › marque "Offline". Cadastre uma obra, desmarque "Offline" e veja a sincronização.
- Abra o arquivo em **apenas uma aba por vez**. Uma segunda aba é bloqueada para não corromper os dados.
- O selo **"Modo de teste local"** no canto da tela explica o modo e tem o botão **Apagar todos os dados de teste**.
- Não use para dados reais da empresa: limpar os dados do navegador apaga tudo.

## Para quem desenvolve
- Gerar: `npm run build:teste`. O resultado é `app/dist-teste/index.html`.
- Testar: `npm run test:html` (fluxo completo + bloqueio de segunda aba).
- Implementação: `app/src/local/`. O cliente Supabase usa um `fetch` local que atende `/auth/v1`, `/rest/v1` e `/storage/v1` com o PGlite. As senhas são guardadas com PBKDF2 e nunca em texto simples. Esse código só entra no HTML de teste: a versão oficial (`npm run build`) não o contém.

## Atualizações do arquivo de teste
Ao abrir uma versão nova do HTML no mesmo navegador, os dados de teste já cadastrados são mantidos: só as estruturas novas do banco são acrescentadas (ex.: o RDO da Fase 2A).

Fase 2A: o botão **Buscar clima** do RDO precisa de internet (consulta a Open-Meteo). Sem acesso, o clima é preenchido à mão. O PDF do RDO é gerado no próprio navegador.
