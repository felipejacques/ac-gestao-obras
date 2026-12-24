# Versão de teste no Google Apps Script

Este kit coloca o **HTML de teste** (`AC-Gestao-Obras-TESTE.html`) num link do Google
(`https://script.google.com/macros/s/.../exec`) para abrir no celular ou no computador.

**O que ele é:** só um "carregador". O app continua sendo o mesmo HTML de teste, com o banco
de teste dentro do navegador de cada aparelho. **Nada vai para Planilhas nem para o Drive**:
cada celular tem seus próprios dados de teste. A versão oficial (com servidor Supabase) é outra
coisa e não depende do Apps Script.

## Passo a passo (uma vez, uns 10 minutos)

1. **Envie o HTML para o seu Google Drive.** Arraste `AC-Gestao-Obras-TESTE.html` para o
   "Meu Drive" (qualquer pasta). Não precisa compartilhar o arquivo.
2. **Crie o projeto.** Abra <https://script.google.com>, clique em **Novo projeto** e dê o nome
   "AC Gestão de Obras - teste".
3. **Cole o código.**
   - No arquivo `Código.gs` que já existe, apague tudo e cole o conteúdo de `Codigo.gs`.
   - Clique em **+** ao lado de "Arquivos" → **HTML**, nomeie **Carregador** (exatamente assim)
     e cole o conteúdo de `Carregador.html`.
   - Em **Configurações do projeto** (engrenagem), marque "Mostrar o arquivo de manifesto
     appsscript.json". Volte ao editor, abra `appsscript.json` e cole o conteúdo do arquivo de
     mesmo nome deste kit.
   - Clique em **Salvar** (ícone de disquete).
4. **Implante como app da Web.** **Implantar** → **Nova implantação** → engrenagem → **App da
   Web**. Executar como: **Eu**. Quem pode acessar: **Qualquer pessoa**. Clique em **Implantar**.
5. **Autorize.** O Google pede permissão para *ler* arquivos do seu Drive (o código só lê o
   arquivo `AC-Gestao-Obras-TESTE.html`). Como o projeto é seu e não passou por verificação do
   Google, aparece "O Google não verificou este app": clique em **Avançado** → **Acessar AC
   Gestão de Obras - teste (não seguro)** → **Permitir**.
6. **Copie o link** que termina em `/exec` e abra no celular. Na primeira vez o carregamento
   leva de 20 a 60 segundos (são cerca de 11 MB); nas próximas, o aparelho usa a cópia guardada.

## Quando sair uma nova versão

No Drive, clique com o botão direito no arquivo → **Gerenciar versões** (ou "Arquivo →
Substituir") e envie o HTML novo. **Não precisa implantar de novo**: o link continua o mesmo e
o carregador percebe a versão nova sozinho. Os dados de teste do aparelho são mantidos (o banco
local aplica só as migrações novas).

## Limitações conhecidas

- O Google mostra uma faixa no topo dizendo que o app foi criado por um usuário do Apps Script.
  Isso não pode ser removido.
- O app roda dentro de um quadro do Google. **Localização (GPS)** pode ser bloqueada nesse quadro
  em alguns navegadores; nesse caso fotos e eventos de OS são salvos sem coordenadas (o app avisa
  e segue). A câmera é aberta pelo seletor de arquivos do celular e não depende disso.
- Sem modo offline instalável (o Apps Script não permite service worker). Para teste offline,
  use o HTML aberto direto do aparelho ou a versão oficial.
- "Qualquer pessoa" com o link consegue abrir o app de teste, mas cada pessoa vê só os dados do
  próprio navegador. O HTML não contém senhas nem chaves.
- Contas Google Workspace de empresa podem ter o acesso "Qualquer pessoa" bloqueado pelo
  administrador; aí use "Qualquer pessoa com Conta do Google".

## O que foi testado aqui

Simulação local do Apps Script (quadro em sandbox com as mesmas permissões do Google, o
`Codigo.gs` real executado contra um Drive simulado), em tela de celular 390 px: carga em partes,
login, criação de conta e empresa, recarga usando a cópia do aparelho (1 chamada ao servidor) e
dados mantidos. **Não testado no Apps Script real** (depende da sua conta Google).
