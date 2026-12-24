# A&C Gestão de Obras — Diário de obras e gestão operacional

Plataforma PWA (instalável em Windows, Mac, Android, iOS e navegadores) para gestão de obras, serviços de campo, montagens industriais e manutenções, com a identidade visual da **Araújo & Cézar Construções** (dourado #C9A44C sobre grafite #1F1F1F).

**Versão em uso (V1, desde 24/12/2026):** site no GitHub Pages + servidor no Google Apps Script + dados numa planilha Google e arquivos numa pasta do Drive, com login pela conta Google. O administrador cadastra sócios e clientes pelo e-mail na tela **Usuários**; ninguém tem senha guardada no app. As permissões são conferidas no servidor (`app/src/servidor/`), não só escondendo botões.

- Na V1: obras e clientes, RDO completo (clima, mão de obra, atividades, fotos, assinatura, PDF, aprovação ou devolução pelo cliente, travamento), ocorrências, galeria, documentos, portal do cliente, uso sem internet, aviso de nova versão e histórico de alterações.
- Ficam para depois: OS, cronograma, equipes e jornada, suprimentos, medições e financeiro, segurança e qualidade, formulários, notificações e assistente. O código dessas telas continua no repositório, mas elas não aparecem no menu.
- Instalação e publicação: `docs/INSTALACAO-GOOGLE.md`.
- `app/supabase/` é a arquitetura anterior (Supabase) e não é usada pela V1.

**Histórico das fases (arquitetura anterior):** Fase 1 (Fundação) concluída e testada. Fase 2A (Diário de obras/RDO com clima, fotos, assinatura e PDF) concluída — ver `docs/MANUAL-RDO.md` e `docs/RELATORIO-DE-TESTES-FASE2A.md`. Fase 2B (Ordens de serviço com execução em campo offline) concluída — ver `docs/MANUAL-OS.md` e `docs/RELATORIO-DE-TESTES-FASE2B.md`. Fase 2C (atividades em Kanban, ocorrências, galeria com marcação e documentos com versões) concluída — ver `docs/MANUAL-CAMPO-2C.md` e `docs/RELATORIO-DE-TESTES-FASE2C.md`. Fase 2D ("Meu dia" do colaborador, envios pendentes, fotos só no Wi-Fi e painel de campo) concluída — ver `docs/MANUAL-COLABORADOR-E-ENVIOS.md`. **Fase 2 fechada:** `docs/RELATORIO-DE-TESTES-FASE2.md`. Fase 3A (planejamento: EAP, Gantt, caminho crítico, linha de base e curva S) concluída — ver `docs/MANUAL-PLANEJAMENTO.md`. Fase 3B (equipes e colaboradores com qualificações, apontamento de jornada com aprovação e calendário consolidado) concluída — ver `docs/MANUAL-EQUIPES-JORNADA-CALENDARIO.md` e `docs/RELATORIO-DE-TESTES-FASE3B.md`. Fase 3C (fornecedores, equipamentos com manutenção, estoque por obra, solicitações e compras com cotação e recebimento) concluída — ver `docs/MANUAL-SUPRIMENTOS.md`. **Fase 3 fechada:** `docs/RELATORIO-DE-TESTES-FASE3.md`. Fase 4A (planilha contratual, medições com aprovação do cliente e financeiro de obra) concluída — ver `docs/MANUAL-MEDICOES-FINANCEIRO.md` e `docs/RELATORIO-DE-TESTES-FASE4A.md`. Fase 4B (segurança do trabalho: DDS, APR, PT, EPI; qualidade: inspeções FVS com não conformidade automática) concluída — ver `docs/MANUAL-SEGURANCA-QUALIDADE.md` e `docs/RELATORIO-DE-TESTES-FASE4B.md`. Fase 4C (formulários personalizados e portal do cliente) concluída — ver `docs/MANUAL-FORMULARIOS-E-PORTAL-CLIENTE.md`. **Fase 4 fechada:** `docs/RELATORIO-DE-TESTES-FASE4.md`. Fase 5 (notificações geradas no servidor, assistente da obra com pontos de atenção e resumo semanal, ditado por voz, sincronização incremental) concluída — ver `docs/MANUAL-NOTIFICACOES-E-ASSISTENTE.md` e `docs/RELATORIO-DE-TESTES-FASE5.md`. **Avaliação crítica final (item 33): `docs/AVALIACAO-CRITICA-FINAL.md`.** Versão de teste no Google Apps Script: `apps-script/LEIA-ME.md`. Próximas etapas planejadas em `docs/planejamento/08-plano-de-desenvolvimento.md`.

## Conteúdo desta pasta

| Pasta/arquivo | O que é |
|---|---|
| `docs/planejamento/` | As 10 entregas de planejamento (análise, comparativo, arquitetura, telas, fluxogramas, banco, permissões, plano, critérios, custos/limitações) |
| `docs/INSTALACAO.md` | Como rodar no computador e como publicar |
| `AC-Gestao-Obras-TESTE.html` / `docs/TESTE-NO-NAVEGADOR.md` | Versão de teste que abre com dois cliques, sem instalar nada |
| `docs/MANUAL-ADMINISTRADOR.md` | Empresa, usuários, convites, perfis, permissões, configurações |
| `docs/MANUAL-USUARIO.md` | Uso diário: obras, clientes, offline, sincronização |
| `docs/BACKUP-E-RESTAURACAO.md` | Procedimentos de backup |
| `docs/RELATORIO-DE-TESTES-FASE1.md` | Testes executados e resultados |
| `docs/LIMITACOES-CONHECIDAS.md` | O que ainda não faz e por quê |
| `docs/capturas/` | Telas reais capturadas durante os testes |
| `app/` | Código-fonte completo (React + TypeScript + Supabase) |
| `app/supabase/migrations/` | Scripts de criação do banco (versionados) |
| `app/supabase/tests/` | Testes de segurança do banco |
| `app/e2e/` | Testes ponta a ponta |

## Início rápido (desenvolvimento)
```bash
cd app
npm install
npx supabase start          # sobe banco, autenticação e arquivos localmente (requer Docker)
cp .env.example .env.local  # preencha com a URL e a chave "anon" exibidas pelo comando acima
npm run dev                 # abre em http://localhost:5173
```
Detalhes e publicação em produção: `docs/INSTALACAO.md`.
