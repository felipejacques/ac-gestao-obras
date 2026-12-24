# Avaliação crítica final (item 33 do escopo)

Data: 24/12/2026 · Situação: Fases 1 a 5 concluídas em ambiente de desenvolvimento e testes. **Ainda não houve uso em obra real.**

## 1. O que foi entregue
| Área | Entregue |
|---|---|
| Base | Empresa, usuários, convites, 12 perfis padrão + perfis próprios, matriz de permissões por módulo/ação com exceções individuais, acesso por obra, auditoria, arquivamento com justificativa (nada é apagado), identidade visual A&C, claro/escuro, PWA instalável e offline |
| Campo | RDO completo (clima, mão de obra, HH, revisões, assinaturas, PDF), OS com execução offline, Kanban de atividades, ocorrências, galeria com marcação, documentos com versão e validade, "Meu dia" do colaborador, fila de envios com fotos só no Wi-Fi |
| Planejamento e recursos | EAP/Gantt, caminho crítico, linha de base, curva S; equipes, qualificações, jornada; calendário; fornecedores, equipamentos, estoque por obra, solicitações e compras |
| Gestão | Planilha contratual, medições com aprovação do cliente, financeiro de obra; DDS, APR, PT, EPI (NR-6); FVS/qualidade; formulários próprios; portal do cliente |
| Fase 5 | Notificações geradas no servidor, avisos no aparelho, assistente da obra (pontos de atenção e resumo semanal), ditado por voz, sincronização incremental |

As regras críticas ficam no **banco** (RLS + gatilhos), não só na tela. Cada fase tem uma bateria de testes que tenta burlar as regras com usuários de perfis diferentes.

## 2. O que NÃO foi entregue do escopo original (e por quê)
1. **IA generativa** ("áudio → texto técnico", relatório redigido por IA). Foi substituída por ditado do navegador com padronização de unidades e por consolidação calculada. Motivos: custo por uso, dependência de chave de API e, principalmente, a regra do projeto de **não inventar dados**. Um modelo de linguagem pode redigir fatos que não estão nos registros. Se for adicionada, a IA deve ficar como sugestão marcada, que só entra no RDO depois de revisada por alguém.
2. **E-mail, push com o app fechado e WhatsApp oficial.** Exigem contas e chaves externas (SMTP, VAPID, Meta Business) que não existem neste ambiente. Ficaram de fora em vez de serem entregues como botões que não funcionam.
3. **Google Drive.** O compartilhamento e a exportação cobrem o uso imediato. A integração real exige OAuth da conta Google da empresa.

## 3. Riscos reais, em ordem de importância
1. **Adoção em campo.** São mais de 30 módulos. Para uma construtora pequena, o risco maior é a equipe não preencher o sistema, não o software falhar. **Recomendação:** começar só com RDO, fotos, ocorrências e "Meu dia" numa obra piloto, durante 2 a 4 semanas, e liberar os outros módulos por perfil depois.
2. **Nunca rodou em produção.** Não foram validados: Supabase na nuvem, celulares físicos (Android e iPhone), upload de vídeo pela rede móvel, SMTP, volume real de fotos. O HTML de teste roda o banco dentro do navegador, então valida fluxos, não desempenho.
3. **Manutenção.** Código próprio exige alguém que o mantenha (atualizações do React, do Supabase e de segurança). Sem um responsável técnico, o sistema envelhece. Isso precisa ser orçado como custo recorrente.
4. **LGPD.** O sistema guarda CPF, telefone, qualificações, localização do apontamento e fotos de pessoas. Antes de usar, a empresa precisa de: aviso de privacidade aos colaboradores, definição de quem é o encarregado de dados, prazo de retenção e contrato com o provedor (Supabase/AWS, com dados fora do Brasil, a menos que se escolha a região São Paulo).
5. **Segurança.** RLS testada por 11 baterias automatizadas, mas **sem teste de invasão independente** e **sem autenticação em dois fatores** para administradores. Recomenda-se ativar a MFA do Supabase para perfis administrativos antes da produção.
6. **Clima.** O Open-Meteo é gratuito só para uso não comercial. Uma construtora em operação precisa do plano comercial ou trocar de fonte.
7. **Volume de dados.** A leitura completa a cada 30 min baixa tudo o que o usuário vê. Com muitas obras e anos de dados, o primeiro acesso e a leitura completa ficam pesados. Será preciso arquivar obras concluídas e filtrar por obra ativa.
8. **Valor jurídico.** As assinaturas são eletrônicas simples (com evidências), não ICP-Brasil. Servem para a gestão e como prova de apoio, não substituem documentos que exigem certificado. A jornada não é ponto eletrônico homologado (Portaria 671/2021).

## 4. Pontos fortes verificáveis
- **Offline de verdade:** a fila tem controle de versão e conflito, foi testada com queda de rede e não duplica registros.
- **Nada é apagado:** não há permissão de DELETE em nenhuma tabela operacional, e a auditoria registra quem mudou o quê.
- **Segregação de funções:** quem elabora APR, PT ou pedido não aprova (salvo o administrador), e o cliente só vê a própria obra.
- **Valores congelados:** medição enviada, formulário enviado, EPI entregue e lançamento gerado pelo sistema não mudam mais.

## 5. Custos (referência dez/2026, confirmar nos sites)
| Cenário | Mensal aproximado |
|---|---|
| Piloto (até ~10 usuários) | R$ 0 (Supabase Free pausa por inatividade e não tem backup automático: não usar em produção) |
| Produção pequena (até ~50 usuários) | ≈ R$ 170–280 (Supabase Pro + armazenamento + SMTP) |
| + clima comercial, domínio, manutenção técnica | a orçar |

## 6. Próximos passos recomendados (em ordem)
1. Criar o projeto Supabase de produção (região São Paulo, plano Pro), publicar o app num domínio próprio e ativar a MFA para administradores.
2. Rodar o piloto em uma obra com RDO, fotos e ocorrências. Medir quantos dias têm diário (o assistente já aponta os dias sem RDO).
3. Corrigir o que o piloto mostrar e só então liberar medições, financeiro e segurança.
4. Configurar SMTP para convites e, se houver demanda, push com o app fechado.
5. Avaliar a IA para redação de RDO, como sugestão revisável, depois do piloto e com o custo por RDO medido.
