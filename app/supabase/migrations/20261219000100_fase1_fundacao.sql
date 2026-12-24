-- =============================================================================
-- FASE 1 — FUNDAÇÃO DO SISTEMA
-- Empresas (multiempresa), perfis, permissões, membros, convites, clientes,
-- obras, dados financeiros da obra, numeração automática, auditoria e RLS.
--
-- Princípios:
--   * Toda tabela de negócio possui empresa_id e é protegida por RLS.
--   * As permissões são verificadas NO BANCO (funções fn_tem_permissao /
--     fn_pode_ver_obra), não apenas na interface.
--   * Registros operacionais não são excluídos: são arquivados com justificativa.
--   * Toda alteração é registrada na tabela auditoria (valores antigos e novos).
--   * IDs (uuid) podem ser gerados no dispositivo, permitindo criação offline
--     sem duplicidade; a coluna versao permite detectar conflitos de edição.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Catálogo de módulos e ações (fonte única para a matriz de permissões)
-- -----------------------------------------------------------------------------
create table public.modulos (
  codigo      text primary key,
  nome        text not null,
  ordem       int  not null,
  fase        int  not null,
  operacional boolean not null default true  -- entra no curinga '*' dos perfis
);

insert into public.modulos (codigo, nome, ordem, fase, operacional) values
 ('dashboard','Dashboard',1,1,true),
 ('obras','Obras e projetos',2,1,true),
 ('rdo','Diário de obras — RDO',3,2,true),
 ('os','Ordens de serviço',4,2,true),
 ('planejamento','Planejamento e cronograma',5,3,true),
 ('atividades','Atividades e tarefas',6,2,true),
 ('equipes','Equipes e colaboradores',7,3,true),
 ('jornada','Controle de jornada',8,3,true),
 ('equipamentos','Equipamentos e veículos',9,3,true),
 ('estoque','Materiais e estoque',10,3,true),
 ('solicitacoes','Solicitações',11,3,true),
 ('compras','Compras',12,3,true),
 ('ocorrencias','Ocorrências',13,2,true),
 ('seguranca','Segurança do trabalho',14,4,true),
 ('qualidade','Controle de qualidade',15,4,true),
 ('medicoes','Medições de serviços',16,4,true),
 ('financeiro','Controle financeiro',17,4,false),
 ('galeria','Galeria de fotos e vídeos',18,2,true),
 ('documentos','Documentos',19,2,true),
 ('clientes','Clientes',20,1,true),
 ('fornecedores','Fornecedores',21,3,true),
 ('relatorios','Relatórios',22,2,true),
 ('calendario','Calendário',23,3,true),
 ('notificacoes','Notificações',24,5,true),
 ('usuarios','Usuários e permissões',25,1,false),
 ('configuracoes','Configurações',26,1,false),
 ('auditoria','Auditoria',27,1,false);

create table public.acoes (
  codigo text primary key,
  nome   text not null,
  letra  char(1) not null unique,
  ordem  int not null
);
insert into public.acoes values
 ('ver','Visualizar','V',1),
 ('criar','Criar','C',2),
 ('editar','Editar','E',3),
 ('aprovar','Aprovar','A',4),
 ('assinar','Assinar','S',5),
 ('exportar','Exportar','X',6),
 ('cancelar','Cancelar','K',7),
 ('arquivar','Arquivar','R',8);

-- -----------------------------------------------------------------------------
-- Empresas
-- -----------------------------------------------------------------------------
create table public.empresas (
  id              uuid primary key default gen_random_uuid(),
  razao_social    text not null check (length(trim(razao_social)) >= 2),
  nome_fantasia   text,
  cnpj            text check (cnpj is null or cnpj ~ '^[0-9]{14}$'),
  email           text,
  telefone        text,
  endereco        text,
  cidade          text,
  estado          char(2),
  logo_path       text,
  cor_primaria    text not null default '#C9A44C' check (cor_primaria ~ '^#[0-9A-Fa-f]{6}$'),
  cor_secundaria  text not null default '#1F1F1F' check (cor_secundaria ~ '^#[0-9A-Fa-f]{6}$'),
  prefixo_obra    text not null default 'OB'  check (prefixo_obra ~ '^[A-Z0-9]{1,6}$'),
  prefixo_cliente text not null default 'CL'  check (prefixo_cliente ~ '^[A-Z0-9]{1,6}$'),
  demonstracao    boolean not null default false,  -- dados fictícios ficam em empresa própria
  criado_em       timestamptz not null default now(),
  criado_por      uuid,
  atualizado_em   timestamptz not null default now(),
  atualizado_por  uuid,
  versao          int not null default 1
);

-- -----------------------------------------------------------------------------
-- Perfis e permissões
-- -----------------------------------------------------------------------------
create table public.perfis (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references public.empresas(id) on delete cascade,
  nome           text not null check (length(trim(nome)) >= 2),
  descricao      text,
  tipo           text not null default 'interno' check (tipo in ('interno','colaborador','cliente')),
  administrador  boolean not null default false, -- concede todas as permissões
  todas_obras    boolean not null default false, -- vê todas as obras da empresa
  sistema        boolean not null default false, -- perfil padrão (não pode ser excluído)
  criado_em      timestamptz not null default now(),
  criado_por     uuid,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid,
  versao         int not null default 1,
  unique (empresa_id, nome),
  check (not (administrador and tipo <> 'interno'))
);

create table public.perfil_permissoes (
  perfil_id  uuid not null references public.perfis(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  modulo     text not null references public.modulos(codigo),
  acao       text not null references public.acoes(codigo),
  primary key (perfil_id, modulo, acao)
);
create index on public.perfil_permissoes (empresa_id);

-- -----------------------------------------------------------------------------
-- Clientes
-- -----------------------------------------------------------------------------
create table public.clientes (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete cascade,
  codigo              text,
  tipo_pessoa         char(2) not null default 'PJ' check (tipo_pessoa in ('PF','PJ')),
  nome                text not null check (length(trim(nome)) >= 2),
  nome_fantasia       text,
  documento           text check (documento is null or documento ~ '^([0-9]{11}|[0-9]{14})$'),
  email               text,
  telefone            text,
  contato             text,
  endereco            text,
  cidade              text,
  estado              char(2),
  observacoes         text,
  arquivado_em        timestamptz,
  arquivado_por       uuid,
  motivo_arquivamento text,
  criado_em           timestamptz not null default now(),
  criado_por          uuid,
  atualizado_em       timestamptz not null default now(),
  atualizado_por      uuid,
  versao              int not null default 1,
  unique (empresa_id, codigo),
  check ((tipo_pessoa = 'PF' and (documento is null or length(documento) = 11))
      or (tipo_pessoa = 'PJ' and (documento is null or length(documento) = 14)))
);
create unique index clientes_documento_unico on public.clientes (empresa_id, documento) where documento is not null;
create index on public.clientes (empresa_id, nome);

-- -----------------------------------------------------------------------------
-- Membros (vínculo usuário ↔ empresa) e permissões individuais
-- -----------------------------------------------------------------------------
create table public.membros (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references public.empresas(id) on delete cascade,
  user_id        uuid not null,
  perfil_id      uuid not null references public.perfis(id),
  cliente_id     uuid references public.clientes(id),   -- obrigatório para perfis do tipo cliente
  nome           text not null,
  email          text not null,
  telefone       text,
  cargo          text,
  ativo          boolean not null default true,
  criado_em      timestamptz not null default now(),
  criado_por     uuid,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid,
  versao         int not null default 1,
  unique (empresa_id, user_id)
);
create index on public.membros (user_id);

-- Exceções individuais à matriz do perfil (permitido = true concede, false nega)
create table public.membro_permissoes (
  membro_id  uuid not null references public.membros(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  modulo     text not null references public.modulos(codigo),
  acao       text not null references public.acoes(codigo),
  permitido  boolean not null,
  primary key (membro_id, modulo, acao)
);

create table public.convites (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  email       text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  nome        text not null,
  cargo       text,
  perfil_id   uuid not null references public.perfis(id),
  cliente_id  uuid references public.clientes(id),
  criado_em   timestamptz not null default now(),
  criado_por  uuid,
  expira_em   timestamptz not null default now() + interval '30 days',
  aceito_em   timestamptz,
  revogado_em timestamptz,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid,
  versao      int not null default 1
);
create unique index convites_abertos_unico on public.convites (empresa_id, lower(email))
  where aceito_em is null and revogado_em is null;

-- -----------------------------------------------------------------------------
-- Obras
-- -----------------------------------------------------------------------------
create table public.categorias_obra (
  id         uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome       text not null check (length(trim(nome)) >= 2),
  ativo      boolean not null default true,
  ordem      int not null default 0,
  criado_em  timestamptz not null default now(),
  criado_por uuid,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid,
  versao     int not null default 1,
  unique (empresa_id, nome)
);

create table public.obras (
  id                       uuid primary key default gen_random_uuid(),
  empresa_id               uuid not null references public.empresas(id) on delete cascade,
  codigo                   text,
  nome                     text not null check (length(trim(nome)) >= 2),
  cliente_id               uuid not null references public.clientes(id),
  categoria_id             uuid references public.categorias_obra(id),
  numero_contrato          text,
  numero_pedido            text,
  numero_proposta          text,
  endereco                 text,
  cidade                   text,
  estado                   char(2),
  latitude                 numeric(9,6) check (latitude between -90 and 90),
  longitude                numeric(9,6) check (longitude between -180 and 180),
  responsavel_tecnico      text,
  crea                     text,
  art_rrt                  text,
  gestor_id                uuid references public.membros(id),
  supervisor_id            uuid references public.membros(id),
  data_inicio_prevista     date,
  data_inicio_real         date,
  data_conclusao_prevista  date,
  data_conclusao_real      date,
  escopo                   text,
  observacoes              text,
  status                   text not null default 'prevista'
                           check (status in ('prevista','em_andamento','paralisada','concluida','cancelada')),
  percentual_conclusao     numeric(5,2) not null default 0 check (percentual_conclusao between 0 and 100),
  arquivado_em             timestamptz,
  arquivado_por            uuid,
  motivo_arquivamento      text,
  criado_em                timestamptz not null default now(),
  criado_por               uuid,
  atualizado_em            timestamptz not null default now(),
  atualizado_por           uuid,
  versao                   int not null default 1,
  unique (empresa_id, codigo),
  check (data_conclusao_prevista is null or data_inicio_prevista is null or data_conclusao_prevista >= data_inicio_prevista),
  check (data_conclusao_real is null or data_inicio_real is null or data_conclusao_real >= data_inicio_real),
  check (status <> 'concluida' or data_conclusao_real is not null),
  check (status <> 'em_andamento' or data_inicio_real is not null)
);
create index on public.obras (empresa_id, status);
create index on public.obras (cliente_id);
create index on public.obras (empresa_id, data_conclusao_prevista);

-- Valores financeiros ficam em tabela separada para que a RLS os proteja
-- (RLS é por linha; colaboradores enxergam a obra, mas não os valores).
create table public.obra_financeiro (
  obra_id            uuid primary key references public.obras(id) on delete cascade,
  empresa_id         uuid not null references public.empresas(id) on delete cascade,
  valor_contratado   numeric(14,2) check (valor_contratado >= 0),
  orcamento_previsto numeric(14,2) check (orcamento_previsto >= 0),
  criado_em          timestamptz not null default now(),
  criado_por         uuid,
  atualizado_em      timestamptz not null default now(),
  atualizado_por     uuid,
  versao             int not null default 1
);

create table public.obra_membros (
  obra_id    uuid not null references public.obras(id) on delete cascade,
  membro_id  uuid not null references public.membros(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  funcao     text,
  criado_em  timestamptz not null default now(),
  criado_por uuid,
  primary key (obra_id, membro_id)
);
create index on public.obra_membros (membro_id);

-- -----------------------------------------------------------------------------
-- Numeração automática e auditoria
-- -----------------------------------------------------------------------------
create table public.sequencias (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  tipo       text not null,
  ano        int  not null,
  ultimo     int  not null default 0,
  primary key (empresa_id, tipo, ano)
);

create table public.auditoria (
  id               bigint generated always as identity primary key,
  empresa_id       uuid,
  tabela           text not null,
  registro_id      text not null,
  acao             text not null,
  usuario_id       uuid,
  dados_anteriores jsonb,
  dados_novos      jsonb,
  campos_alterados text[],
  criado_em        timestamptz not null default now()
);
create index on public.auditoria (empresa_id, tabela, registro_id);
create index on public.auditoria (empresa_id, criado_em desc);

-- =============================================================================
-- FUNÇÕES DE SEGURANÇA (security definer, search_path vazio)
-- =============================================================================

-- Membro ativo do usuário autenticado na empresa
create or replace function public.fn_membro_id(p_empresa uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select m.id from public.membros m
   where m.empresa_id = p_empresa and m.user_id = auth.uid() and m.ativo
$$;

create or replace function public.fn_is_membro(p_empresa uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membros m
                  where m.empresa_id = p_empresa and m.user_id = auth.uid() and m.ativo)
$$;

-- Verifica permissão: exceção individual > administrador > matriz do perfil
create or replace function public.fn_tem_permissao(p_empresa uuid, p_modulo text, p_acao text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_membro uuid; v_perfil uuid; v_admin boolean; v_exc boolean;
begin
  select m.id, m.perfil_id, p.administrador into v_membro, v_perfil, v_admin
    from public.membros m join public.perfis p on p.id = m.perfil_id
   where m.empresa_id = p_empresa and m.user_id = auth.uid() and m.ativo;
  if v_membro is null then return false; end if;

  select mp.permitido into v_exc from public.membro_permissoes mp
   where mp.membro_id = v_membro and mp.modulo = p_modulo and mp.acao = p_acao;
  if v_exc is not null then return v_exc; end if;

  if v_admin then return true; end if;

  return exists (select 1 from public.perfil_permissoes pp
                  where pp.perfil_id = v_perfil and pp.modulo = p_modulo and pp.acao = p_acao);
end $$;

-- Pode ver a obra? (empresa + permissão do módulo + escopo de obras)
create or replace function public.fn_pode_ver_obra(p_empresa uuid, p_obra uuid, p_cliente uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_membro uuid; v_tipo text; v_admin boolean; v_todas boolean; v_cliente uuid;
begin
  select m.id, p.tipo, p.administrador, p.todas_obras, m.cliente_id
    into v_membro, v_tipo, v_admin, v_todas, v_cliente
    from public.membros m join public.perfis p on p.id = m.perfil_id
   where m.empresa_id = p_empresa and m.user_id = auth.uid() and m.ativo;
  if v_membro is null then return false; end if;
  if not public.fn_tem_permissao(p_empresa, 'obras', 'ver') then return false; end if;

  if v_tipo = 'cliente' then
    -- cliente só enxerga obras do próprio cliente
    return v_cliente is not null and v_cliente = p_cliente;
  end if;
  if v_admin or v_todas then return true; end if;
  return exists (select 1 from public.obra_membros om
                  where om.obra_id = p_obra and om.membro_id = v_membro);
end $$;

-- Versão por id (usada por tabelas filhas)
create or replace function public.fn_pode_ver_obra_id(p_obra uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select public.fn_pode_ver_obra(o.empresa_id, o.id, o.cliente_id)
                     from public.obras o where o.id = p_obra), false)
$$;

-- Próximo código sequencial por empresa/tipo/ano (com bloqueio de linha)
create or replace function public.fn_proximo_codigo(p_empresa uuid, p_tipo text, p_prefixo text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_ano int := extract(year from (now() at time zone 'America/Sao_Paulo'))::int; v_n int;
begin
  insert into public.sequencias as s (empresa_id, tipo, ano, ultimo)
  values (p_empresa, p_tipo, v_ano, 1)
  on conflict (empresa_id, tipo, ano) do update set ultimo = s.ultimo + 1
  returning ultimo into v_n;
  return p_prefixo || '-' || v_ano || '-' || lpad(v_n::text, 4, '0');
end $$;
revoke all on function public.fn_proximo_codigo(uuid,text,text) from public;

-- =============================================================================
-- TRIGGERS GENÉRICOS
-- =============================================================================

-- Carimbo de autoria/versão e imutabilidade da empresa
create or replace function public.tg_carimbo()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.criado_em := now();
    new.criado_por := coalesce(auth.uid(), new.criado_por);
    if to_jsonb(new) ? 'atualizado_em' then
      new.atualizado_em := now();
      new.atualizado_por := coalesce(auth.uid(), new.atualizado_por);
      new.versao := 1;
    end if;
  else
    if to_jsonb(new) ? 'empresa_id' and (to_jsonb(new)->>'empresa_id') is distinct from (to_jsonb(old)->>'empresa_id') then
      raise exception 'A empresa de um registro não pode ser alterada' using errcode = '42501';
    end if;
    new.criado_em := old.criado_em;
    new.criado_por := old.criado_por;
    new.atualizado_em := now();
    new.atualizado_por := auth.uid();
    new.versao := old.versao + 1;
  end if;
  return new;
end $$;

-- Auditoria genérica (valores anteriores e novos + campos alterados)
create or replace function public.tg_auditoria()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb; v_new jsonb; v_campos text[]; v_acao text := tg_op; v_id text; v_emp uuid;
begin
  if tg_op in ('UPDATE','DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT','UPDATE') then v_new := to_jsonb(new); end if;

  if tg_op = 'UPDATE' then
    select array_agg(k) into v_campos
      from jsonb_object_keys(v_new) k
     where k not in ('atualizado_em','atualizado_por','versao')
       and v_new->k is distinct from v_old->k;
    if v_campos is null then return new; end if;
    if 'arquivado_em' = any(v_campos) then
      v_acao := case when v_new->>'arquivado_em' is null then 'DESARQUIVAR' else 'ARQUIVAR' end;
    end if;
  end if;

  v_id := coalesce(v_new->>'id', v_old->>'id', v_new->>'obra_id', v_old->>'obra_id',
                   v_new->>'perfil_id', v_old->>'perfil_id', v_new->>'membro_id', v_old->>'membro_id');
  if tg_table_name = 'obra_membros' then
    v_id := coalesce(v_new->>'obra_id', v_old->>'obra_id') || ':' || coalesce(v_new->>'membro_id', v_old->>'membro_id');
  elsif tg_table_name in ('perfil_permissoes','membro_permissoes') then
    v_id := coalesce(v_new->>'perfil_id', v_old->>'perfil_id', v_new->>'membro_id', v_old->>'membro_id');
  end if;
  v_emp := coalesce((v_new->>'empresa_id')::uuid, (v_old->>'empresa_id')::uuid,
                    case when tg_table_name = 'empresas' then coalesce((v_new->>'id')::uuid,(v_old->>'id')::uuid) end);

  insert into public.auditoria (empresa_id, tabela, registro_id, acao, usuario_id, dados_anteriores, dados_novos, campos_alterados)
  values (v_emp, tg_table_name, v_id, v_acao, auth.uid(), v_old, v_new, v_campos);
  return coalesce(new, old);
end $$;

-- Arquivamento exige permissão e justificativa
create or replace function public.tg_arquivamento()
returns trigger language plpgsql as $$
declare v_modulo text := case tg_table_name when 'obras' then 'obras' else 'clientes' end;
begin
  if new.arquivado_em is distinct from old.arquivado_em then
    if auth.uid() is not null and not public.fn_tem_permissao(new.empresa_id, v_modulo, 'arquivar') then
      raise exception 'Sem permissão para arquivar/desarquivar' using errcode = '42501';
    end if;
    if new.arquivado_em is not null then
      if coalesce(length(trim(new.motivo_arquivamento)),0) < 5 then
        raise exception 'Informe a justificativa do arquivamento (mínimo 5 caracteres)' using errcode = '23514';
      end if;
      new.arquivado_em := now();
      new.arquivado_por := auth.uid();
    else
      new.arquivado_por := null;
    end if;
  end if;
  return new;
end $$;

-- Código automático
create or replace function public.tg_codigo()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_prefixo text;
begin
  if new.codigo is null or trim(new.codigo) = '' then
    if tg_table_name = 'obras' then
      select prefixo_obra into v_prefixo from public.empresas where id = new.empresa_id;
      new.codigo := public.fn_proximo_codigo(new.empresa_id, 'obra', v_prefixo);
    else
      select prefixo_cliente into v_prefixo from public.empresas where id = new.empresa_id;
      new.codigo := public.fn_proximo_codigo(new.empresa_id, 'cliente', v_prefixo);
    end if;
  elsif tg_op = 'UPDATE' and new.codigo is distinct from old.codigo then
    raise exception 'O código não pode ser alterado' using errcode = '42501';
  end if;
  return new;
end $$;

-- Consistência entre tabelas (empresa das referências)
create or replace function public.tg_obras_consistencia()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.clientes c where c.id = new.cliente_id and c.empresa_id = new.empresa_id) then
    raise exception 'Cliente não pertence à empresa' using errcode = '23503';
  end if;
  if new.categoria_id is not null and not exists (select 1 from public.categorias_obra c where c.id = new.categoria_id and c.empresa_id = new.empresa_id) then
    raise exception 'Categoria não pertence à empresa' using errcode = '23503';
  end if;
  if new.gestor_id is not null and not exists (select 1 from public.membros m where m.id = new.gestor_id and m.empresa_id = new.empresa_id) then
    raise exception 'Gestor não pertence à empresa' using errcode = '23503';
  end if;
  if new.supervisor_id is not null and not exists (select 1 from public.membros m where m.id = new.supervisor_id and m.empresa_id = new.empresa_id) then
    raise exception 'Supervisor não pertence à empresa' using errcode = '23503';
  end if;
  return new;
end $$;

create or replace function public.tg_filho_obra_consistencia()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.obras o where o.id = new.obra_id and o.empresa_id = new.empresa_id) then
    raise exception 'Obra não pertence à empresa' using errcode = '23503';
  end if;
  if tg_table_name = 'obra_membros' then
    if not exists (select 1 from public.membros m where m.id = (to_jsonb(new)->>'membro_id')::uuid and m.empresa_id = new.empresa_id) then
      raise exception 'Membro não pertence à empresa' using errcode = '23503';
    end if;
  end if;
  return new;
end $$;

-- Membros: impede autoelevação e remoção do último administrador
create or replace function public.tg_membros_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_tipo text; v_admins int;
begin
  if not exists (select 1 from public.perfis p where p.id = new.perfil_id and p.empresa_id = new.empresa_id) then
    raise exception 'Perfil não pertence à empresa' using errcode = '23503';
  end if;
  select tipo into v_tipo from public.perfis where id = new.perfil_id;
  if v_tipo = 'cliente' and new.cliente_id is null then
    raise exception 'Usuário do tipo cliente deve estar vinculado a um cliente' using errcode = '23514';
  end if;
  if v_tipo <> 'cliente' then new.cliente_id := null; end if;
  if new.cliente_id is not null and not exists (select 1 from public.clientes c where c.id = new.cliente_id and c.empresa_id = new.empresa_id) then
    raise exception 'Cliente não pertence à empresa' using errcode = '23503';
  end if;

  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id then
      raise exception 'O usuário vinculado não pode ser alterado' using errcode = '42501';
    end if;
    if old.user_id = auth.uid() and (new.perfil_id <> old.perfil_id or new.ativo <> old.ativo) then
      raise exception 'Você não pode alterar o próprio perfil ou desativar a si mesmo' using errcode = '42501';
    end if;
    -- garante ao menos um administrador ativo
    select count(*) into v_admins from public.membros m join public.perfis p on p.id = m.perfil_id
     where m.empresa_id = new.empresa_id and m.ativo and p.administrador and m.id <> new.id;
    if v_admins = 0 and not (new.ativo and (select administrador from public.perfis where id = new.perfil_id)) then
      raise exception 'A empresa precisa de ao menos um administrador ativo' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

-- Perfis do sistema: administrador geral não pode ser alterado
create or replace function public.tg_perfis_regras()
returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and old.administrador and (new.administrador is distinct from old.administrador or new.tipo is distinct from old.tipo) then
    raise exception 'O perfil Administrador geral não pode perder seus privilégios' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.sistema <> new.sistema then
    raise exception 'Campo sistema é somente leitura' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and new.administrador and auth.uid() is not null
     and coalesce(current_setting('app.provisionamento', true), '') <> 'on' then
    raise exception 'Não é permitido criar outro perfil administrador' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.tg_permissoes_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_emp uuid;
begin
  if tg_table_name = 'perfil_permissoes' then
    select empresa_id into v_emp from public.perfis where id = coalesce(new.perfil_id, old.perfil_id);
    if exists (select 1 from public.perfis where id = coalesce(new.perfil_id, old.perfil_id) and administrador) and auth.uid() is not null
       and coalesce(current_setting('app.provisionamento', true), '') <> 'on' then
      raise exception 'As permissões do Administrador geral são fixas' using errcode = '42501';
    end if;
  else
    select empresa_id into v_emp from public.membros where id = coalesce(new.membro_id, old.membro_id);
    if (select user_id from public.membros where id = coalesce(new.membro_id, old.membro_id)) = auth.uid() then
      raise exception 'Você não pode alterar as próprias permissões' using errcode = '42501';
    end if;
  end if;
  if tg_op <> 'DELETE' and new.empresa_id <> v_emp then
    raise exception 'Empresa inconsistente' using errcode = '23503';
  end if;
  return coalesce(new, old);
end $$;

-- Aplicação dos triggers
do $$
declare t text;
begin
  foreach t in array array['empresas','perfis','clientes','membros','convites','categorias_obra','obras','obra_financeiro'] loop
    execute format('create trigger a_carimbo before insert or update on public.%I for each row execute function public.tg_carimbo()', t);
  end loop;
  foreach t in array array['empresas','perfis','perfil_permissoes','membros','membro_permissoes','convites','clientes','categorias_obra','obras','obra_financeiro','obra_membros'] loop
    execute format('create trigger z_auditoria after insert or update or delete on public.%I for each row execute function public.tg_auditoria()', t);
  end loop;
end $$;

create trigger b_codigo before insert or update on public.obras for each row execute function public.tg_codigo();
create trigger b_codigo before insert or update on public.clientes for each row execute function public.tg_codigo();
create trigger c_arquivamento before update on public.obras for each row execute function public.tg_arquivamento();
create trigger c_arquivamento before update on public.clientes for each row execute function public.tg_arquivamento();
create trigger d_consistencia before insert or update on public.obras for each row execute function public.tg_obras_consistencia();
create trigger d_consistencia before insert or update on public.obra_financeiro for each row execute function public.tg_filho_obra_consistencia();
create trigger d_consistencia before insert or update on public.obra_membros for each row execute function public.tg_filho_obra_consistencia();
create trigger d_regras before insert or update on public.membros for each row execute function public.tg_membros_regras();
create trigger d_regras before insert or update on public.perfis for each row execute function public.tg_perfis_regras();
create trigger d_regras before insert or update or delete on public.perfil_permissoes for each row execute function public.tg_permissoes_regras();
create trigger d_regras before insert or update or delete on public.membro_permissoes for each row execute function public.tg_permissoes_regras();

-- =============================================================================
-- PERFIS PADRÃO (matriz inicial de permissões)
-- Letras: V ver, C criar, E editar, A aprovar, S assinar, X exportar, K cancelar, R arquivar
-- '*' = todos os módulos operacionais (exclui financeiro, usuários, configurações, auditoria)
-- =============================================================================
create table public.perfis_padrao (
  nome          text primary key,
  descricao     text not null,
  tipo          text not null,
  administrador boolean not null,
  todas_obras   boolean not null,
  ordem         int not null,
  matriz        text[] not null
);

insert into public.perfis_padrao values
 ('Administrador geral','Acesso total, inclusive usuários, permissões e configurações','interno',true,true,1,'{}'),
 ('Diretor','Visão completa e aprovações estratégicas','interno',false,true,2,
   '{*=VX,obras=VCEARX,clientes=VCEARX,financeiro=VEAX,medicoes=VAX,compras=VAX,rdo=VAX,os=VAX,usuarios=V,auditoria=V,configuracoes=V}'),
 ('Gestor operacional','Gestão de todas as obras e operações','interno',false,true,3,
   '{*=VCEAKRX,financeiro=V,usuarios=V,auditoria=V,configuracoes=V}'),
 ('Engenheiro','Gestão técnica das obras às quais está vinculado','interno',false,false,4,
   '{*=VCEASX,obras=VEX,clientes=V}'),
 ('Supervisor','Supervisão de campo nas obras vinculadas','interno',false,false,5,
   '{*=VCESX,rdo=VCEASX,os=VCEASX,obras=V,clientes=V}'),
 ('Encarregado','Registro diário e execução em campo','interno',false,false,6,
   '{dashboard=V,obras=V,rdo=VCES,os=VCES,atividades=VCE,ocorrencias=VC,galeria=VC,solicitacoes=VC,jornada=VC,seguranca=VC,qualidade=VC,estoque=V,equipamentos=V,calendario=V,documentos=V,notificacoes=V}'),
 ('Técnico de segurança','Segurança do trabalho em todas as obras','interno',false,true,7,
   '{dashboard=V,obras=V,rdo=V,seguranca=VCEASKX,ocorrencias=VCEAX,equipes=V,documentos=VCE,galeria=VC,relatorios=VX,calendario=V,notificacoes=V}'),
 ('Almoxarife','Materiais, estoque e equipamentos','interno',false,true,8,
   '{dashboard=V,obras=V,estoque=VCEKX,compras=VC,solicitacoes=VE,equipamentos=VCE,fornecedores=VCE,relatorios=VX,calendario=V,notificacoes=V}'),
 ('Financeiro','Controle financeiro, medições e faturamento','interno',false,true,9,
   '{dashboard=V,obras=V,financeiro=VCEKX,medicoes=VCEX,compras=VCE,fornecedores=VCE,clientes=VCE,relatorios=VX,notificacoes=V}'),
 ('Colaborador','Portal do colaborador: somente suas atividades e obras','colaborador',false,false,10,
   '{obras=V,rdo=VC,os=VE,atividades=VE,ocorrencias=VC,galeria=VC,solicitacoes=VC,jornada=VC,seguranca=VC,documentos=V,calendario=V,notificacoes=V}'),
 ('Fiscal','Fiscalização das obras vinculadas','interno',false,false,11,
   '{obras=V,rdo=VASX,os=V,medicoes=VA,qualidade=VCA,seguranca=V,ocorrencias=VC,galeria=V,documentos=V,relatorios=VX,planejamento=V,notificacoes=V}'),
 ('Cliente','Portal do cliente: somente obras do próprio cliente','cliente',false,false,12,
   '{obras=V,rdo=VASX,os=VS,medicoes=VAX,galeria=V,documentos=VX,planejamento=V,ocorrencias=V,solicitacoes=VC,notificacoes=V}');

-- Expande a matriz textual em linhas (modulo, acao)
create or replace function public.fn_expandir_matriz(p_matriz text[])
returns table (modulo text, acao text) language sql immutable set search_path = '' as $$
  with itens as (
    select split_part(i, '=', 1) as mod, split_part(i, '=', 2) as letras from unnest(p_matriz) i
  ), mods as (
    -- o curinga não se aplica a módulos listados explicitamente (o explícito prevalece)
    select m.codigo as mod, it.letras from itens it join public.modulos m on m.operacional
     where it.mod = '*' and m.codigo not in (select i2.mod from itens i2 where i2.mod <> '*')
    union all
    select it.mod, it.letras from itens it where it.mod <> '*'
  )
  select distinct mods.mod, a.codigo from mods
    join public.acoes a on position(a.letra in mods.letras) > 0
$$;

-- =============================================================================
-- RPCs: criação de empresa (onboarding) e aceite de convites
-- =============================================================================
create or replace function public.fn_criar_empresa(
  p_razao_social text, p_nome_fantasia text default null, p_cnpj text default null,
  p_nome_usuario text default null, p_demonstracao boolean default false)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_email text; v_emp uuid; v_perfil uuid; r record; v_admin uuid;
begin
  if v_uid is null then raise exception 'Não autenticado' using errcode = '42501'; end if;
  select email into v_email from auth.users where id = v_uid;
  perform set_config('app.provisionamento', 'on', true);

  insert into public.empresas (razao_social, nome_fantasia, cnpj, demonstracao)
  values (p_razao_social, p_nome_fantasia, nullif(regexp_replace(coalesce(p_cnpj,''), '\D', '', 'g'), ''), p_demonstracao)
  returning id into v_emp;

  for r in select * from public.perfis_padrao order by ordem loop
    insert into public.perfis (empresa_id, nome, descricao, tipo, administrador, todas_obras, sistema)
    values (v_emp, r.nome, r.descricao, r.tipo, r.administrador, r.todas_obras, true)
    returning id into v_perfil;
    if r.administrador then v_admin := v_perfil; end if;
    insert into public.perfil_permissoes (perfil_id, empresa_id, modulo, acao)
    select v_perfil, v_emp, e.modulo, e.acao from public.fn_expandir_matriz(r.matriz) e;
  end loop;

  insert into public.categorias_obra (empresa_id, nome, ordem)
  select v_emp, c.nome, c.ordem from (values
    ('Construção civil',1),('Montagem industrial',2),('Desmontagem industrial',3),
    ('Manutenção preventiva',4),('Manutenção corretiva',5),('Instalação elétrica',6),
    ('Instalação hidráulica',7),('Instalação pneumática',8),('Fabricação mecânica',9),
    ('Montagem de equipamentos',10),('Locação de equipamentos',11),('Serviços de engenharia',12),
    ('Assistência técnica',13),('Outros',14)) as c(nome, ordem);

  insert into public.membros (empresa_id, user_id, perfil_id, nome, email, cargo)
  values (v_emp, v_uid, v_admin, coalesce(nullif(trim(p_nome_usuario),''), split_part(v_email,'@',1)), v_email, 'Administrador');

  perform set_config('app.provisionamento', 'off', true);
  return v_emp;
end $$;

create or replace function public.fn_aceitar_convites()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_email text; v_conf timestamptz; r record; n int := 0;
begin
  if v_uid is null then return 0; end if;
  select email, email_confirmed_at into v_email, v_conf from auth.users where id = v_uid;
  if v_conf is null then return 0; end if; -- exige e-mail confirmado
  for r in select * from public.convites c
            where lower(c.email) = lower(v_email) and c.aceito_em is null and c.revogado_em is null and c.expira_em > now()
  loop
    if not exists (select 1 from public.membros m where m.empresa_id = r.empresa_id and m.user_id = v_uid) then
      insert into public.membros (empresa_id, user_id, perfil_id, cliente_id, nome, email, cargo)
      values (r.empresa_id, v_uid, r.perfil_id, r.cliente_id, r.nome, v_email, r.cargo);
      n := n + 1;
    end if;
    update public.convites set aceito_em = now() where id = r.id;
  end loop;
  return n;
end $$;

-- Permissões efetivas do usuário (para a interface montar menus)
create or replace function public.fn_minhas_permissoes(p_empresa uuid)
returns table (modulo text, acao text) language sql stable security definer set search_path = '' as $$
  select m.codigo, a.codigo from public.modulos m cross join public.acoes a
   where public.fn_tem_permissao(p_empresa, m.codigo, a.codigo)
$$;

-- =============================================================================
-- VIEWS
-- =============================================================================

-- Obras com indicadores derivados. A view roda com o dono (para exibir o NOME
-- do cliente a quem enxerga a obra, mesmo sem acesso ao cadastro de clientes),
-- mas filtra explicitamente pelas mesmas regras da RLS de obras.
create or replace view public.v_obras with (security_barrier = true) as
select o.*,
       c.nome as cliente_nome,
       cat.nome as categoria_nome,
       (o.arquivado_em is null and o.status in ('prevista','em_andamento','paralisada')
        and o.data_conclusao_prevista is not null
        and o.data_conclusao_prevista < (now() at time zone 'America/Sao_Paulo')::date) as atrasada
  from public.obras o
  join public.clientes c on c.id = o.cliente_id
  left join public.categorias_obra cat on cat.id = o.categoria_id
 where public.fn_pode_ver_obra(o.empresa_id, o.id, o.cliente_id);

-- Diretório mínimo de colegas (nome/cargo) — sem e-mail/telefone
create or replace view public.v_membros_diretorio as
select m.id, m.empresa_id, m.nome, m.cargo, m.ativo
  from public.membros m
 where public.fn_is_membro(m.empresa_id);

-- =============================================================================
-- DASHBOARD (RPC security invoker: só agrega o que o usuário pode ver)
-- =============================================================================
create or replace function public.fn_dashboard(
  p_empresa uuid, p_inicio date default null, p_fim date default null,
  p_cliente uuid default null, p_categoria uuid default null, p_status text default null,
  p_gestor uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with base as (
    select o.* from public.v_obras o
     where o.empresa_id = p_empresa and o.arquivado_em is null
       and (p_cliente is null or o.cliente_id = p_cliente)
       and (p_categoria is null or o.categoria_id = p_categoria)
       and (p_status is null or o.status = p_status)
       and (p_gestor is null or o.gestor_id = p_gestor or o.supervisor_id = p_gestor)
       and (p_inicio is null or coalesce(o.data_conclusao_real, o.data_conclusao_prevista, 'infinity'::date) >= p_inicio)
       and (p_fim is null or coalesce(o.data_inicio_real, o.data_inicio_prevista, '-infinity'::date) <= p_fim)
  ), fin as (
    select f.* from public.obra_financeiro f join base b on b.id = f.obra_id
  )
  select jsonb_build_object(
    'total',        (select count(*) from base),
    'em_andamento', (select count(*) from base where status = 'em_andamento'),
    'concluidas',   (select count(*) from base where status = 'concluida'),
    'paralisadas',  (select count(*) from base where status = 'paralisada'),
    'previstas',    (select count(*) from base where status = 'prevista'),
    'canceladas',   (select count(*) from base where status = 'cancelada'),
    'atrasadas',    (select count(*) from base where atrasada),
    'percentual_medio', (select round(coalesce(avg(percentual_conclusao) filter (where status <> 'cancelada'),0),1) from base),
    'clientes_ativos',  (select count(distinct cliente_id) from base where status in ('prevista','em_andamento','paralisada')),
    'financeiro_visivel', public.fn_tem_permissao(p_empresa, 'financeiro', 'ver'),
    'valor_contratado', (select coalesce(sum(valor_contratado),0) from fin),
    'orcamento_previsto', (select coalesce(sum(orcamento_previsto),0) from fin),
    'por_status',   (select coalesce(jsonb_agg(jsonb_build_object('status', status, 'qtd', qtd)), '[]'::jsonb)
                       from (select status, count(*) qtd from base group by status) s),
    'por_categoria',(select coalesce(jsonb_agg(jsonb_build_object('categoria_id', categoria_id, 'categoria', coalesce(categoria_nome,'Sem categoria'), 'qtd', qtd) order by qtd desc), '[]'::jsonb)
                       from (select categoria_id, categoria_nome, count(*) qtd from base group by 1,2) s),
    'execucao',     (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'codigo', codigo, 'nome', nome, 'percentual', percentual_conclusao,
                                       'previsto', case when data_inicio_prevista is null or data_conclusao_prevista is null then null
                                                        when data_conclusao_prevista <= data_inicio_prevista then 100
                                                        else least(100, greatest(0, round(100.0 * ((now() at time zone 'America/Sao_Paulo')::date - data_inicio_prevista)
                                                             / (data_conclusao_prevista - data_inicio_prevista), 1))) end,
                                       'atrasada', atrasada) order by percentual_conclusao desc), '[]'::jsonb)
                       from (select * from base where status in ('em_andamento','paralisada','prevista') limit 15) s),
    'valor_por_obra', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'codigo', b.codigo, 'nome', b.nome,
                                         'valor_contratado', f.valor_contratado, 'orcamento_previsto', f.orcamento_previsto) order by f.valor_contratado desc nulls last), '[]'::jsonb)
                         from fin f join base b on b.id = f.obra_id where f.valor_contratado is not null or f.orcamento_previsto is not null),
    'proximas_entregas', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'codigo', codigo, 'nome', nome, 'data', data_conclusao_prevista, 'atrasada', atrasada) order by data_conclusao_prevista), '[]'::jsonb)
                         from (select * from base where status in ('prevista','em_andamento','paralisada') and data_conclusao_prevista is not null
                                order by data_conclusao_prevista limit 8) s)
  )
$$;

-- =============================================================================
-- ROW LEVEL SECURITY
-- =============================================================================
alter table public.empresas          enable row level security;
alter table public.perfis            enable row level security;
alter table public.perfil_permissoes enable row level security;
alter table public.membros           enable row level security;
alter table public.membro_permissoes enable row level security;
alter table public.convites          enable row level security;
alter table public.clientes          enable row level security;
alter table public.categorias_obra   enable row level security;
alter table public.obras             enable row level security;
alter table public.obra_financeiro   enable row level security;
alter table public.obra_membros      enable row level security;
alter table public.sequencias        enable row level security;
alter table public.auditoria         enable row level security;
alter table public.modulos           enable row level security;
alter table public.acoes             enable row level security;
alter table public.perfis_padrao     enable row level security;

-- Catálogos: leitura para autenticados
create policy catalogo_sel on public.modulos for select to authenticated using (true);
create policy catalogo_sel on public.acoes   for select to authenticated using (true);
create policy catalogo_sel on public.perfis_padrao for select to authenticated using (true);

-- Empresas
create policy empresas_sel on public.empresas for select to authenticated using (public.fn_is_membro(id));
create policy empresas_upd on public.empresas for update to authenticated
  using (public.fn_tem_permissao(id, 'configuracoes', 'editar'))
  with check (public.fn_tem_permissao(id, 'configuracoes', 'editar'));

-- Perfis e matriz
create policy perfis_sel on public.perfis for select to authenticated using (public.fn_is_membro(empresa_id));
create policy perfis_ins on public.perfis for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'usuarios', 'criar'));
create policy perfis_upd on public.perfis for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'usuarios', 'editar')) with check (public.fn_tem_permissao(empresa_id, 'usuarios', 'editar'));
create policy perfis_del on public.perfis for delete to authenticated
  using (not sistema and public.fn_tem_permissao(empresa_id, 'usuarios', 'editar')
         and not exists (select 1 from public.membros m where m.perfil_id = perfis.id));

create policy pp_sel on public.perfil_permissoes for select to authenticated using (public.fn_is_membro(empresa_id));
create policy pp_ins on public.perfil_permissoes for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'usuarios', 'editar'));
create policy pp_del on public.perfil_permissoes for delete to authenticated using (public.fn_tem_permissao(empresa_id, 'usuarios', 'editar'));

-- Membros: cada um vê o próprio registro; gestores de usuários veem todos
create policy membros_sel on public.membros for select to authenticated
  using (user_id = auth.uid() or public.fn_tem_permissao(empresa_id, 'usuarios', 'ver'));
create policy membros_upd on public.membros for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'usuarios', 'editar'))
  with check (public.fn_tem_permissao(empresa_id, 'usuarios', 'editar'));

create policy mp_sel on public.membro_permissoes for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'usuarios', 'ver')
         or membro_id in (select id from public.membros where user_id = auth.uid()));
create policy mp_ins on public.membro_permissoes for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'usuarios', 'editar'));
create policy mp_upd on public.membro_permissoes for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'usuarios', 'editar')) with check (public.fn_tem_permissao(empresa_id, 'usuarios', 'editar'));
create policy mp_del on public.membro_permissoes for delete to authenticated using (public.fn_tem_permissao(empresa_id, 'usuarios', 'editar'));

-- Convites
create policy convites_sel on public.convites for select to authenticated using (public.fn_tem_permissao(empresa_id, 'usuarios', 'ver'));
create policy convites_ins on public.convites for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'usuarios', 'criar'));
create policy convites_upd on public.convites for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'usuarios', 'editar')) with check (public.fn_tem_permissao(empresa_id, 'usuarios', 'editar'));

-- Clientes: usuário-cliente vê apenas o próprio cadastro
create policy clientes_sel on public.clientes for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'clientes', 'ver')
         or id in (select m.cliente_id from public.membros m where m.user_id = auth.uid() and m.ativo and m.empresa_id = clientes.empresa_id));
create policy clientes_ins on public.clientes for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'clientes', 'criar'));
create policy clientes_upd on public.clientes for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'clientes', 'editar') or public.fn_tem_permissao(empresa_id, 'clientes', 'arquivar'))
  with check (public.fn_tem_permissao(empresa_id, 'clientes', 'editar') or public.fn_tem_permissao(empresa_id, 'clientes', 'arquivar'));

-- Categorias
create policy cat_sel on public.categorias_obra for select to authenticated using (public.fn_is_membro(empresa_id));
create policy cat_ins on public.categorias_obra for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'configuracoes', 'editar'));
create policy cat_upd on public.categorias_obra for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'configuracoes', 'editar')) with check (public.fn_tem_permissao(empresa_id, 'configuracoes', 'editar'));

-- Obras
create policy obras_sel on public.obras for select to authenticated
  using (public.fn_pode_ver_obra(empresa_id, id, cliente_id));
create policy obras_ins on public.obras for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'obras', 'criar'));
create policy obras_upd on public.obras for update to authenticated
  using (public.fn_pode_ver_obra(empresa_id, id, cliente_id)
         and (public.fn_tem_permissao(empresa_id, 'obras', 'editar') or public.fn_tem_permissao(empresa_id, 'obras', 'arquivar')))
  with check (public.fn_tem_permissao(empresa_id, 'obras', 'editar') or public.fn_tem_permissao(empresa_id, 'obras', 'arquivar'));

-- Financeiro da obra: exige permissão do módulo financeiro
create policy of_sel on public.obra_financeiro for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'financeiro', 'ver') and public.fn_pode_ver_obra_id(obra_id));
create policy of_ins on public.obra_financeiro for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'financeiro', 'editar') and public.fn_pode_ver_obra_id(obra_id));
create policy of_upd on public.obra_financeiro for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'financeiro', 'editar') and public.fn_pode_ver_obra_id(obra_id))
  with check (public.fn_tem_permissao(empresa_id, 'financeiro', 'editar'));

-- Equipe da obra
create policy om_sel on public.obra_membros for select to authenticated using (public.fn_pode_ver_obra_id(obra_id));
create policy om_ins on public.obra_membros for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'obras', 'editar') and public.fn_pode_ver_obra_id(obra_id));
create policy om_del on public.obra_membros for delete to authenticated
  using (public.fn_tem_permissao(empresa_id, 'obras', 'editar') and public.fn_pode_ver_obra_id(obra_id));

-- Auditoria: somente leitura e somente para quem tem permissão
create policy aud_sel on public.auditoria for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'auditoria', 'ver'));

-- (sequencias: sem políticas => inacessível diretamente)

-- =============================================================================
-- PRIVILÉGIOS (explícitos; nenhuma exclusão em registros operacionais)
-- =============================================================================
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from anon;

grant select on public.modulos, public.acoes, public.perfis_padrao to authenticated;
grant select, update on public.empresas to authenticated;
grant select, insert, update, delete on public.perfis to authenticated;
grant select, insert, delete on public.perfil_permissoes to authenticated;
grant select, update on public.membros to authenticated;
grant select, insert, update, delete on public.membro_permissoes to authenticated;
grant select, insert, update on public.convites to authenticated;
grant select, insert, update on public.clientes to authenticated;
grant select, insert, update on public.categorias_obra to authenticated;
grant select, insert, update on public.obras to authenticated;
grant select, insert, update on public.obra_financeiro to authenticated;
grant select, insert, delete on public.obra_membros to authenticated;
grant select on public.auditoria to authenticated;
grant select on public.v_obras, public.v_membros_diretorio to authenticated;

grant execute on function public.fn_criar_empresa(text,text,text,text,boolean) to authenticated;
grant execute on function public.fn_aceitar_convites() to authenticated;
grant execute on function public.fn_minhas_permissoes(uuid) to authenticated;
grant execute on function public.fn_dashboard(uuid,date,date,uuid,uuid,text,uuid) to authenticated;
grant execute on function public.fn_tem_permissao(uuid,text,text) to authenticated;
grant execute on function public.fn_is_membro(uuid) to authenticated;
grant execute on function public.fn_pode_ver_obra(uuid,uuid,uuid) to authenticated;
grant execute on function public.fn_pode_ver_obra_id(uuid) to authenticated;
grant execute on function public.fn_membro_id(uuid) to authenticated;
