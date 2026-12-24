# 6. Estrutura do banco de dados

PostgreSQL (Supabase). Scripts versionados em `app/supabase/migrations/`.
Padrões de todas as tabelas de negócio: `id uuid`, `empresa_id`, `criado_em/por`, `atualizado_em/por`, `versao` (controle de conflito), `arquivado_em/por` + `motivo_arquivamento` quando aplicável. Exclusão física bloqueada para usuários.

## 6.1 Fase 1 — implementado

```mermaid
erDiagram
  empresas ||--o{ perfis : possui
  empresas ||--o{ membros : possui
  empresas ||--o{ clientes : possui
  empresas ||--o{ obras : possui
  empresas ||--o{ categorias_obra : possui
  empresas ||--o{ convites : emite
  perfis ||--o{ perfil_permissoes : define
  perfis ||--o{ membros : atribuido
  membros ||--o{ membro_permissoes : excecoes
  membros ||--o{ obra_membros : vinculado
  clientes ||--o{ obras : contrata
  clientes ||--o{ membros : "usuario-cliente"
  categorias_obra ||--o{ obras : classifica
  obras ||--|| obra_financeiro : valores
  obras ||--o{ obra_membros : equipe
  modulos ||--o{ perfil_permissoes : ""
  acoes ||--o{ perfil_permissoes : ""
```

| Tabela | Finalidade | Destaques |
|---|---|---|
| `modulos`, `acoes` | Catálogo dos 26 módulos + auditoria e das 8 ações | Fonte única da matriz de permissões |
| `empresas` | Dados da empresa, logo, cores, prefixos | `demonstracao` separa dados fictícios |
| `perfis` | Perfis (12 padrão + personalizados) | `tipo` interno/colaborador/cliente, `administrador`, `todas_obras` |
| `perfil_permissoes` | Matriz perfil × módulo × ação | |
| `membros` | Vínculo usuário ↔ empresa | `cliente_id` para usuários do tipo cliente; sem autoelevação |
| `membro_permissoes` | Exceções individuais (conceder/negar) | Precedência sobre o perfil |
| `convites` | Convite por e-mail com perfil | Aceite só com e-mail confirmado; 1 convite aberto por e-mail |
| `clientes` | PF/PJ, CPF/CNPJ (único por empresa), contato | Código automático `CL-AAAA-NNNN` |
| `categorias_obra` | 14 categorias padrão, personalizáveis | |
| `obras` | Todos os campos do item 6 do briefing | Código `OB-AAAA-NNNN`; validações de datas e status |
| `obra_financeiro` | Valor contratado e orçamento | Protegido pela permissão Financeiro |
| `obra_membros` | Equipe/acesso por obra | |
| `sequencias` | Numeração por empresa/tipo/ano | Bloqueio de linha (sem números repetidos) |
| `auditoria` | Histórico imutável | Valores anteriores/novos, campos alterados, autor |
| `v_obras` | Obras + nome do cliente + `atrasada` | Mesmas regras de visibilidade da RLS |
| `v_membros_diretorio` | Nome/cargo dos colegas | Sem dados pessoais |

Funções: `fn_tem_permissao`, `fn_pode_ver_obra`, `fn_is_membro`, `fn_criar_empresa`, `fn_aceitar_convites`, `fn_minhas_permissoes`, `fn_dashboard`, `fn_criar_empresa_demonstracao`.

## 6.2 Fases seguintes — modelo previsto

| Fase | Tabelas principais |
|---|---|
| 2 | `rdos` (número sequencial por obra, status, revisão, `rdo_origem_id`), `rdo_clima`, `rdo_mao_obra`, `rdo_equipamentos`, `rdo_atividades`, `rdo_materiais`, `rdo_ocorrencias`, `comentarios` (polimórfico), `arquivos` (fotos/vídeos/documentos com metadados, hash, geolocalização), `assinaturas` (hash SHA-256 do documento, IP, agente, data/hora, geolocalização), `ordens_servico`, `os_eventos` (iniciar/pausar/retomar), `os_materiais`, `os_extras`, `atividades`, `atividade_checklist`, `ocorrencias` |
| 3 | `eap_itens`, `cronograma_tarefas`, `cronograma_dependencias`, `linhas_base`, `colaboradores`, `competencias`, `treinamentos`, `jornadas`, `equipamentos`, `manutencoes`, `leituras_horimetro`, `materiais`, `estoque_saldos`, `estoque_movimentos` (sem saldo negativo sem justificativa), `solicitacoes`, `compras`, `compra_itens`, `fornecedores` |
| 4 | `contratos_itens`, `medicoes`, `medicao_itens` (único por item/período), `lancamentos_financeiros` (previsto/comprometido/incorrido/faturado/pago), `contas`, `dds`, `apr`, `permissoes_trabalho`, `epi_entregas`, `inspecoes`, `nao_conformidades`, `acoes_corretivas`, `formularios_modelos`, `formularios_respostas` (JSONB) |
| 5 | `notificacoes`, `regras_notificacao`, `integracoes`, `ia_sugestoes` (texto gerado + status revisado/aceito) |
