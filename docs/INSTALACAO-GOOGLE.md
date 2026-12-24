# Instalação da V1 (GitHub Pages + Google Apps Script)

## Como funciona
- **Site:** `https://felipejacques.github.io/ac-gestao-obras/` (GitHub Pages, ramo `gh-pages`).
- **Servidor:** um projeto do Apps Script na conta Google do administrador, implantado como app da Web. Recebe as chamadas do site, confere o login Google e as permissões e grava os dados.
- **Dados:** planilha "A&C Gestão de Obras - dados" (uma aba por tipo de registro, mais `auditoria` e `_arquivos`) e pasta "A&C Gestão de Obras - arquivos" no Drive do administrador.
- **Login:** botão do Google. O servidor confere o token no Google (destinatário, emissor, validade e e-mail verificado) e abre uma sessão de 30 dias. Só o resumo (SHA-256) do código da sessão fica na planilha.

## Primeira instalação
1. Crie um projeto em script.google.com e copie para ele os arquivos de `apps-script/`: `Servidor.gs`, `Nucleo.gs` e `appsscript.json` (para ver o manifesto: Configurações do projeto > Mostrar "appsscript.json").
2. Execute a função `configurar` e autorize. Ela cria a planilha e a pasta e grava o seu e-mail como administrador.
3. Implantar > Nova implantação > App da Web. Executar como: **eu**. Quem pode acessar: **qualquer pessoa**. Copie o endereço que termina em `/exec`.
4. Ponha o endereço em `app/.env.production` (`VITE_API_URL=`) e publique o site (abaixo).
5. Entre no site com a sua conta Google. O primeiro login cria a empresa e faz de você o administrador. Depois cadastre sócios e clientes em **Usuários**.

"Qualquer pessoa" só quer dizer que o endereço responde sem login do Google no navegador. Cada chamada, menos `ping`, exige uma sessão válida, aberta por um login Google de um e-mail cadastrado.

## Atualizar o servidor
1. No computador: `cd app && npm run build:servidor` (gera `apps-script/Nucleo.gs`).
2. Cole o `Nucleo.gs` novo no projeto (e o `Servidor.gs`, se mudou).
3. Implantar > Gerenciar implantações > editar a implantação atual > Versão: **Nova versão**. O endereço `/exec` continua o mesmo.

## Publicar o site
```bash
cd app
BASE_PATH=/ac-gestao-obras/ npm run build
cp dist/index.html dist/404.html && touch dist/.nojekyll
# publique o conteúdo de dist/ no ramo gh-pages
```
Quem está com o app aberto vê o aviso "Nova versão disponível" e atualiza com um toque.

## Testar sem servidor
`npx vite build --mode teste` gera `dist-teste/index.html`: o mesmo núcleo do servidor roda dentro do navegador, com os dados só naquele aparelho. Serve para treinar e testar; não compartilha nada entre pessoas. Login de teste: qualquer e-mail; o primeiro vira administrador.

## Limites que você precisa conhecer
- **Arquivos:** até 25 MB cada. Fotos são reduzidas no aparelho antes do envio.
- **Velocidade:** cada chamada ao Apps Script leva em geral de 1 a 3 segundos e as gravações são feitas uma de cada vez (trava do servidor). Para 2 pessoas operando e clientes acompanhando, é suficiente. Com milhares de RDOs a leitura das abas fica mais lenta; a aba `auditoria` cresce sempre e deve ser arquivada (copiada para outra planilha) quando passar de algumas dezenas de milhares de linhas.
- **Cotas do Google** (conta gratuita): cerca de 6 minutos por execução e 90 minutos de execução por dia somados. Uso normal fica bem abaixo.
- **Backup:** a planilha e a pasta estão no seu Drive. Faça uma cópia da planilha periodicamente (Arquivo > Fazer uma cópia) e baixe a pasta pelo Google Takeout.
- **Não mexa na planilha à mão.** O servidor confere versões e o histórico. Uma edição manual não entra no histórico e pode gerar conflito.
- Assinatura no RDO é **assinatura eletrônica simples** (não ICP-Brasil).
