# Manual — Notificações, assistente da obra e ditado por voz (Fase 5)

## 1. Notificações
O sino no topo da tela mostra quantas notificações você ainda não leu. Elas são criadas pelo **servidor**, no momento em que o evento acontece. Ninguém consegue criar uma notificação falsa nem alterar o texto de uma. Você só pode marcar as suas como lidas.

| Evento | Quem recebe |
|---|---|
| RDO enviado para revisão | Quem aprova RDO (equipe interna) com acesso à obra |
| RDO enviado ao cliente | Usuários do cliente com permissão de aprovar RDO |
| RDO devolvido, aprovado ou reprovado | Quem criou o RDO |
| Medição enviada | Quem aprova medições (equipe e cliente) com acesso à obra |
| Medição aprovada ou reprovada | Quem criou a medição |
| Pedido de compra aguardando aprovação / aprovado / reprovado | Aprovadores de compras / autor |
| Solicitação aberta / aprovada / reprovada / atendida | Aprovadores de solicitações / autor |
| PT solicitada / liberada | Técnicos que liberam PT / autor |
| OS atribuída / finalizada | Responsável / aprovadores de OS |
| Atividade ou ocorrência atribuída | Responsável |

Regras:
- Quem fez a ação não é notificado.
- Só recebe quem tem acesso ao módulo e à obra. Retirar o acesso de alguém também tira as notificações dessa obra.
- Se um item volta a precisar de você (por exemplo, um RDO devolvido e reenviado), a notificação reaparece como não lida, sem duplicar.

**Avisos no aparelho:** em *Notificações → Ativar avisos*, o navegador pede permissão. Depois disso, as novidades aparecem como aviso do sistema (Android, Windows, Mac) sempre que o app sincronizar, ou seja, com o app aberto ou em segundo plano. Com o app totalmente fechado não chega aviso (veja as limitações). No iPhone, os avisos só funcionam com o app instalado na tela de início (iOS 16.4 ou mais recente).

## 2. Assistente da obra
Menu **Assistente da obra** (perfis com acesso a Relatórios). Escolha a obra. A tela mostra duas partes:

**Pontos de atenção.** O assistente cruza os registros da obra e lista o que merece conferência, do mais grave ao mais leve:
- dias úteis sem diário nos últimos 30 dias (obra em andamento);
- RDO com serviços executados e nenhuma pessoa presente;
- jornada acima de 12 h numa linha de mão de obra (provável erro de digitação);
- dia impraticável por clima sem ocorrência de clima registrada (útil para pedir prorrogação de prazo);
- tarefas do cronograma com término vencido e prazo da obra vencido;
- **medição financeira mais de 10 pontos à frente do avanço físico**;
- medição aguardando aprovação há mais de 7 dias, ou em rascunho com o período já encerrado;
- ocorrência com tratativa vencida, ou grave sem responsável;
- OS finalizada há mais de 3 dias sem aprovação;
- documento vencido ou vencendo em até 15 dias;
- EPI com troca vencida, PT liberada e não encerrada, contas a pagar vencidas.

Cada ponto diz qual dado o gerou e tem o botão **Abrir** para ir ao registro. A análise usa só o que está sincronizado no aparelho e o que o seu perfil pode ver. Um encarregado, por exemplo, não vê os pontos de financeiro.

**Resumo da semana.** O resumo consolida os diários da semana: quantidade de diários, dias impraticáveis, efetivo médio e máximo, homem-hora, serviços concluídos e em andamento, materiais recebidos e ocorrências. O texto só soma e lista o que foi registrado. Se não houver diário, ele diz isso. Botões:
- **Compartilhar** abre a lista de compartilhamento do aparelho (WhatsApp, e-mail, Teams…). No computador sem essa função, abre o WhatsApp Web com o texto pronto.
- **Copiar texto** e **Baixar PDF** (com a logo da empresa).

## 3. Ditado por voz
Nas observações do RDO, na descrição da ocorrência e no relato de execução da OS há o botão **Ditar**. Fale normalmente. Os comandos são:
- “vírgula”, “ponto”, “dois pontos”, “ponto e vírgula”, “nova linha”;
- unidades faladas viram símbolos: “metros quadrados” → m², “metros cúbicos” → m³, “quilos” → kg, “por cento” → %, “sacos” → sc.

O texto entra no campo para você revisar antes de salvar. O ditado usa o reconhecimento de fala do próprio navegador (Chrome, Edge, Safari) e **precisa de internet**. Se o navegador não oferecer o recurso, o botão não aparece.

## 4. Sincronização mais leve
A cada minuto, o app baixa apenas o que mudou desde a última leitura. A leitura completa, que também remove o que você deixou de poder ver, acontece ao abrir o app, ao voltar a conexão e a cada 30 minutos.
