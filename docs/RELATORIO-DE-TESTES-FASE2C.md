# Relatório de testes: Fase 2C (atividades, ocorrências, galeria, documentos)

Data: 24/12/2026. Ambiente: PostgreSQL 16 local com GoTrue e PostgREST, HTML de teste (PGlite no navegador), Chromium (Playwright).

| Conjunto | Resultado |
|---|---|
| Banco: segurança e regras da Fase 2C (`supabase/tests/fase2c_atividades.sql`) | Passou: atividades A01–A05, ocorrências B01–B04, galeria C01–C02, documentos D01–D02, isolamento E01 |
| Banco: Fase 1, demonstração, 2A e 2B (regressão) | Passou |
| Unidade (Vitest) | 48 de 48 |
| Ponta a ponta no HTML de teste | 5 de 5 (Fase 1, segunda aba, RDO, OS, 2C) |
| Ponta a ponta Fase 1 no servidor local com a migração 2C | 12 de 12 |

## O que o teste ponta a ponta da 2C cobre
1. Criação de atividade com etiquetas e checklist.
2. Sem internet:
   - Iniciar a atividade e marcar o checklist.
   - Concluir é recusado com checklist incompleto.
   - Depois de completar, concluir funciona e sincroniza ao reconectar.
3. Kanban:
   - Mover pelo menu do cartão.
   - Colunas corretas.
   - Tela de celular com rolagem horizontal.
4. Ocorrência:
   - Registro vinculado à atividade.
   - Resolver é recusado sem ação corretiva.
   - Tratativa, resolução e encerramento.
   - Histórico com autor.
5. Galeria e fotos:
   - Foto "antes" com álbum e legenda.
   - Foto da atividade com marcação desenhada, gerando uma segunda foto "Com marcação".
6. Documentos:
   - Envio e nova versão (R01).
   - Depois de recarregar a página, o histórico mostra 1 versão vigente e 1 substituída.
   - O download da versão 1 traz o arquivo original.

## Defeitos encontrados e corrigidos nesta etapa

| Defeito | Correção |
|---|---|
| **Conflito falso na sincronização:** duas mudanças de status feitas enquanto um envio estava em curso eram enviadas com a versão antiga e viravam "Conflito de informações". | O motor passou a usar a versão mais recente conhecida no aparelho. Os itens da fila são relidos antes do envio. Teste de unidade adicionado. |
| **RDO:** as mudanças de status agora vão como envios separados e em ordem. | Mesmo mecanismo das OS. |
| **Documentos:** a versão anterior podia aparecer como vigente se a cópia do servidor chegasse antes da nova versão. | A versão vigente passou a ser calculada como a mais nova de cada documento. |
| **Banco:** a referência "substituído por" precisava ser verificada só no fim da transação. | A restrição agora é verificada no fim da transação. |

## Não validado (depende do ambiente real)
- Supabase Storage real: envio de vídeo de 50 MB e de DWG pela rede móvel.
- Câmera e vídeo em celulares físicos, Android e iPhone.
- Arrastar e soltar no Kanban em tablets: no toque, usa-se o menu "Mover para…".
