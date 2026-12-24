# Limitações conhecidas (atualizado no fechamento da Fase 2, 24/12/2026)

## Do escopo (entram nas próximas fases)
| Item | Fase |
|---|---|
| Calendário de trabalho (fins de semana e feriados) aplicado ao cronograma | 5 |
| Indicadores de mão de obra, equipamentos, estoque, curva S e custos realizados | 3 e 4 |
| Medições, financeiro completo, segurança do trabalho, qualidade, portal do cliente completo | 4 |
| Notificações por e-mail, push com o app fechado e WhatsApp oficial; IA generativa | Não implementados (ver itens 27–30) |

## Técnicas
1. **Convites:** o administrador envia o link de cadastro manualmente. O aceite exige e-mail confirmado.
2. **Equipe da obra, usuários, permissões, auditoria e configurações** exigem conexão (são funções administrativas). Obras e clientes funcionam offline.
3. **Primeiro acesso exige internet** para baixar os dados; depois disso o app funciona offline.
4. **Sincronização em segundo plano:** acontece com o app aberto (a cada 60 s, ao reconectar e após cada gravação).
5. **Ao sair da conta** a cópia local é apagada (proteção em aparelhos compartilhados). Alterações ainda não enviadas são perdidas, e o sistema avisa antes.
6. **Arquivos (logo)** não puderam ser testados ponta a ponta no ambiente de desenvolvimento; validar em homologação.
7. **iOS:** o armazenamento offline do Safari pode ser limpo pelo sistema após semanas sem uso do app; notificações push exigem iOS 16.4+ com o app instalado.
8. **Tamanho do app:** ~200 KB (compactado) na primeira carga + ~126 KB do dashboard, carregado sob demanda. Tudo fica em cache para uso offline.
9. **Escala:** a lista de obras é sincronizada inteira para o dispositivo. Adequado até alguns milhares de obras; acima disso, a Fase 5 prevê sincronização incremental.
10. **Assinaturas** são eletrônicas simples (desenho + nome + data/hora + localização + hash). Não são certificado ICP-Brasil.
11. **Clima do RDO** depende da API Open-Meteo. Sem internet, o campo fica para preencher à mão.
12. **Fotos "somente no Wi-Fi"** só funcionam onde o navegador informa o tipo de rede (Chrome/Android). No iPhone, as fotos vão em qualquer conexão.
13. **Vídeos** até 50 MB, sem compressão no aparelho. Fotos são reduzidas para no máximo 1600 px.
14. **Arrastar no Kanban** é para mouse. No toque, usa-se "Mover para…".
15. **Não validado em ambiente real:** Supabase Storage (vídeos e DWG grandes pela rede móvel), SMTP, Google Apps Script publicado na conta do usuário, celulares físicos Android e iPhone.
16. **Jornada não é ponto eletrônico** (Portaria MTP 671/2021): serve para produção e custo. Folha de pagamento deve usar o sistema de ponto homologado.
17. **Feriados** nacionais são calculados; estaduais e municipais precisam ser cadastrados como evento. O cronograma ainda conta dias corridos.
18. **Localização no apontamento** é opcional e depende da permissão do navegador; quando negada, o apontamento é gravado sem coordenadas.
19. **Estoque por obra**, sem almoxarifado central (cadastre o depósito como obra). Custo médio ponderado simples, não contábil.
20. **Compras** sem alçada de aprovação por valor e sem envio de cotação ao fornecedor (os valores são registrados manualmente).
21. **Integração estoque × OS/RDO** só reconhece materiais com nome e unidade iguais aos do catálogo.
22. **Medições** sem reajuste por índice e sem medição por percentual de etapa; retenção registrada, sem controle de devolução.
23. **Financeiro gerencial**, não contábil: sem conciliação bancária, boleto, NF-e ou plano de contas.
24. **Segurança**: assinaturas de DDS, PT e ficha de EPI são feitas no PDF impresso; a PT não confere automaticamente a validade dos treinamentos do executante; sem indicadores de acidentes nem eSocial.
25. **Formulários** sem campo de foto/assinatura e sem lógica condicional.
26. **Portal do cliente** sem mensagens; comunicação por ocorrências e documentos.
27. **Notificações** só aparecem no aparelho quando o app sincroniza (aberto ou em segundo plano). Push com o app fechado exige servidor Web Push (chaves VAPID + função no Supabase), e e-mail exige um provedor SMTP. Nenhum dos dois foi implementado.
28. **IA generativa não foi implementada.** O assistente é determinístico: cruza registros e consolida números. Reescrever texto em linguagem técnica ou transcrever áudio gravado exigiria um modelo de linguagem com chave de API paga, e não foi feito para não gerar texto que ninguém verificou.
29. **Ditado por voz** depende do navegador (Chrome, Edge, Safari) e de internet. Não funciona offline nem no Firefox.
30. **Integrações**: sem Google Drive e sem a API oficial do WhatsApp Business. O compartilhamento usa a lista de compartilhamento do aparelho. Exportação por PDF, Excel e CSV.
31. **Sincronização incremental** reduz o volume a cada minuto, mas a leitura completa periódica ainda baixa tudo o que o usuário pode ver. Empresas com muitos anos de dados precisarão de filtro por obra ativa e arquivo de histórico.
