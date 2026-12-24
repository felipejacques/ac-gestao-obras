# Relatório de testes: Fase 2D (portal do colaborador e envios pendentes)

Data: 24/12/2026. Ambiente: HTML de teste (PGlite no navegador), PostgreSQL 16 local com GoTrue e PostgREST, Chromium (Playwright).

| Conjunto | Resultado |
|---|---|
| Unidade (Vitest) | 58 de 58 |
| Ponta a ponta no HTML de teste | 6 de 6 (Fase 1, segunda aba, RDO, OS, 2C, 2D) |
| Ponta a ponta Fase 1 no servidor local | 12 de 12 |
| Banco (Fase 1, demonstração, 2A, 2B, 2C) | Passou. A 2D não alterou o banco. |

## Testes novos
**Unidade:**

| Teste | O que verifica |
|---|---|
| "Somente Wi-Fi" em rede móvel | Ocorrências seguem. A foto e a legenda editada esperam juntas. Ao voltar o Wi-Fi, saem na ordem certa. |
| Arquivos de documento | Não esperam o Wi-Fi. |
| Descartar foto com falha | Remove também o conteúdo guardado no aparelho. |
| Tentar novamente | Devolve à fila e envia. |
| Limpeza de cache | Remove só cópias já enviadas, das mais antigas, e nunca o que falta enviar. |
| Meu dia | Seleção e ordem de OS, atividades, ocorrências e diários. |
| Painel de campo | Contagens, ignorando arquivados e revisões substituídas. |

**Ponta a ponta (HTML):**
1. O administrador cria a obra, convida o colaborador, coloca-o na equipe e lhe atribui uma OS e uma atividade.
2. O Dashboard mostra "OS em aberto: 1".
3. O colaborador entra e vê a OS e a atividade no "Meu dia".
4. Sem internet, o colaborador registra uma ocorrência e anexa uma foto.
5. O "Meu dia" passa a mostrar os registros não enviados. A tela de envios lista a ocorrência e a foto, e o aviso de iPhone/sem tipo de rede aparece.
6. Com a internet de volta, a tela mostra "Tudo enviado" e o botão "Liberar espaço" funciona.

## Defeito encontrado e corrigido
**Colaborador não conseguia anexar foto a uma ocorrência criada sem internet.**
- **Causa:** o "autor" do registro só é preenchido pelo servidor.
- **Correção:** um registro sem autor só pode ter sido criado neste aparelho, então passa a ser tratado como da própria pessoa.
- **Onde vale:** ocorrências e galeria. O servidor continua conferindo a autoria no envio.

## Não validado
- **Comportamento do "somente Wi-Fi" em celular Android real:** o teste simula o tipo de rede.
- **Proteção de armazenamento persistente:** cada navegador decide se concede. O Chrome costuma conceder para sites usados com frequência ou instalados.
