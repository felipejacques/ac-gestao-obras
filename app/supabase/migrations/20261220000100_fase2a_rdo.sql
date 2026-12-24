-- =============================================================================
-- FASE 2A — Diário de obra (RDO), arquivos (fotos/vídeos/documentos) e assinaturas
--
-- Regras principais (todas aplicadas no banco, não só na interface):
-- * Numeração sequencial por obra; um RDO vigente por obra e data.
-- * 9 status com transições controladas por permissão (fn_tem_permissao).
-- * Conteúdo só pode ser alterado nos status editáveis; depois disso, correção
--   gera uma NOVA REVISÃO (a versão anterior e suas assinaturas são preservadas).
-- * Assinatura manuscrita com evidências (hash SHA-256 do conteúdo calculado pelo
--   servidor, data/hora, IP, navegador e geolocalização). NÃO é assinatura ICP-Brasil.
-- * Sem DELETE: registros são arquivados com justificativa.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Funções auxiliares
-- -----------------------------------------------------------------------------

-- Tipo do perfil do usuário na empresa ('interno', 'colaborador', 'cliente') ou null
create or replace function public.fn_tipo_perfil(p_empresa uuid)
returns text language sql stable security definer set search_path = '' as $$
  select p.tipo from public.membros m join public.perfis p on p.id = m.perfil_id
   where m.empresa_id = p_empresa and m.user_id = auth.uid() and m.ativo
$$;

-- Próximo número sequencial dentro de uma obra (ex.: RDO nº 1, 2, 3…)
create or replace function public.fn_proximo_numero_obra(p_empresa uuid, p_obra uuid, p_tipo text)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_n int;
begin
  insert into public.sequencias as s (empresa_id, tipo, ano, ultimo)
  values (p_empresa, p_tipo || ':' || p_obra, 0, 1)
  on conflict (empresa_id, tipo, ano) do update set ultimo = s.ultimo + 1
  returning ultimo into v_n;
  return v_n;
end $$;
revoke all on function public.fn_proximo_numero_obra(uuid,uuid,text) from public;

-- Arquivamento: o módulo de permissão pode ser informado no gatilho (tg_argv[0])
create or replace function public.tg_arquivamento()
returns trigger language plpgsql as $$
declare v_modulo text := coalesce(tg_argv[0], case tg_table_name when 'obras' then 'obras' else 'clientes' end);
begin
  if new.arquivado_em is distinct from old.arquivado_em then
    if auth.uid() is not null and not public.fn_tem_permissao(new.empresa_id, v_modulo, 'arquivar')
       and not (tg_table_name = 'arquivos' and old.criado_por = auth.uid()) then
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

-- -----------------------------------------------------------------------------
-- RDO
-- -----------------------------------------------------------------------------
create table public.rdos (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete cascade,
  obra_id             uuid not null references public.obras(id),
  numero              int,
  revisao             int  not null default 0,
  rdo_origem_id       uuid references public.rdos(id),
  substituido_por     uuid references public.rdos(id) deferrable initially deferred,
  motivo_revisao      text,
  data                date not null,
  status              text not null default 'rascunho' check (status in (
                        'rascunho','em_preenchimento','aguardando_revisao','devolvido','aguardando_assinatura',
                        'aguardando_aprovacao_cliente','aprovado','reprovado','finalizado')),
  motivo_status       text,
  status_alterado_em  timestamptz,
  status_alterado_por uuid,
  aprovado_em         timestamptz,
  aprovado_por        uuid,
  hora_inicio         time,
  hora_fim            time,
  intervalo_min       int check (intervalo_min between 0 and 600),
  clima               jsonb not null default '{}'::jsonb,
  mao_obra            jsonb not null default '[]'::jsonb,
  equipamentos        jsonb not null default '[]'::jsonb,
  atividades          jsonb not null default '[]'::jsonb,
  materiais           jsonb not null default '[]'::jsonb,
  ocorrencias         jsonb not null default '[]'::jsonb,
  observacoes         text check (length(observacoes) <= 20000),
  arquivado_em        timestamptz,
  arquivado_por       uuid,
  motivo_arquivamento text,
  criado_em           timestamptz not null default now(),
  criado_por          uuid,
  atualizado_em       timestamptz not null default now(),
  atualizado_por      uuid,
  versao              int not null default 1,
  check (data between date '2000-01-01' and date '2100-12-31'),
  check (hora_fim is null or hora_inicio is null or hora_fim > hora_inicio),
  check (jsonb_typeof(clima) = 'object'),
  check (jsonb_typeof(mao_obra) = 'array' and jsonb_array_length(mao_obra) <= 200),
  check (jsonb_typeof(equipamentos) = 'array' and jsonb_array_length(equipamentos) <= 200),
  check (jsonb_typeof(atividades) = 'array' and jsonb_array_length(atividades) <= 200),
  check (jsonb_typeof(materiais) = 'array' and jsonb_array_length(materiais) <= 200),
  check (jsonb_typeof(ocorrencias) = 'array' and jsonb_array_length(ocorrencias) <= 200)
);
create index on public.rdos (empresa_id, data desc);
create index on public.rdos (obra_id, data desc);
-- um RDO vigente por obra e data (revisões substituídas e arquivados não contam)
create unique index rdos_obra_data_vigente on public.rdos (obra_id, data)
  where substituido_por is null and arquivado_em is null;

-- Conteúdo assinável (o que entra no hash das assinaturas)
create or replace function public.fn_rdo_conteudo(r public.rdos)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', r.id, 'obra_id', r.obra_id, 'numero', r.numero, 'revisao', r.revisao, 'data', r.data,
    'hora_inicio', r.hora_inicio, 'hora_fim', r.hora_fim, 'intervalo_min', r.intervalo_min,
    'clima', r.clima, 'mao_obra', r.mao_obra, 'equipamentos', r.equipamentos, 'atividades', r.atividades,
    'materiais', r.materiais, 'ocorrencias', r.ocorrencias, 'observacoes', r.observacoes)
$$;

-- Valida os itens das listas do RDO
create or replace function public.fn_rdo_validar(r public.rdos)
returns void language plpgsql immutable as $$
declare it jsonb;
begin
  for it in select * from jsonb_array_elements(r.mao_obra) loop
    if jsonb_typeof(it) <> 'object' or coalesce(trim(it->>'funcao'),'') = '' then
      raise exception 'Mão de obra: informe a função em todas as linhas' using errcode = '23514'; end if;
    if coalesce((it->>'quantidade')::numeric, -1) not between 0 and 10000 then
      raise exception 'Mão de obra: quantidade inválida' using errcode = '23514'; end if;
    if it ? 'horas' and it->>'horas' is not null and (it->>'horas')::numeric not between 0 and 24 then
      raise exception 'Mão de obra: horas devem estar entre 0 e 24' using errcode = '23514'; end if;
  end loop;
  for it in select * from jsonb_array_elements(r.equipamentos) loop
    if jsonb_typeof(it) <> 'object' or coalesce(trim(it->>'descricao'),'') = '' then
      raise exception 'Equipamentos: informe a descrição em todas as linhas' using errcode = '23514'; end if;
    if coalesce((it->>'quantidade')::numeric, -1) not between 0 and 10000 then
      raise exception 'Equipamentos: quantidade inválida' using errcode = '23514'; end if;
    if it ? 'horas' and it->>'horas' is not null and (it->>'horas')::numeric not between 0 and 24 then
      raise exception 'Equipamentos: horas devem estar entre 0 e 24' using errcode = '23514'; end if;
  end loop;
  for it in select * from jsonb_array_elements(r.atividades) loop
    if jsonb_typeof(it) <> 'object' or coalesce(trim(it->>'descricao'),'') = '' then
      raise exception 'Atividades: informe a descrição em todas as linhas' using errcode = '23514'; end if;
    if it ? 'percentual' and it->>'percentual' is not null and (it->>'percentual')::numeric not between 0 and 100 then
      raise exception 'Atividades: percentual deve estar entre 0 e 100' using errcode = '23514'; end if;
  end loop;
  for it in select * from jsonb_array_elements(r.materiais) loop
    if jsonb_typeof(it) <> 'object' or coalesce(trim(it->>'descricao'),'') = '' then
      raise exception 'Materiais: informe a descrição em todas as linhas' using errcode = '23514'; end if;
    if coalesce((it->>'quantidade')::numeric, -1) < 0 then
      raise exception 'Materiais: quantidade inválida' using errcode = '23514'; end if;
  end loop;
  for it in select * from jsonb_array_elements(r.ocorrencias) loop
    if jsonb_typeof(it) <> 'object' or coalesce(trim(it->>'descricao'),'') = '' then
      raise exception 'Ocorrências: informe a descrição em todas as linhas' using errcode = '23514'; end if;
  end loop;
end $$;

-- Regras do RDO: criação, bloqueio de conteúdo e transições de status
create or replace function public.tg_rdos_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_tipo text; v_edit boolean; v_aprovar boolean; v_assinar boolean; v_ass int;
  v_editaveis text[] := array['rascunho','em_preenchimento','devolvido','reprovado'];
  v_de text; v_para text; v_ok boolean := false;
begin
  perform public.fn_rdo_validar(new);
  if current_setting('app.provisionamento', true) = 'on' then return new; end if;

  v_tipo := public.fn_tipo_perfil(new.empresa_id);
  v_aprovar := public.fn_tem_permissao(new.empresa_id, 'rdo', 'aprovar');
  v_assinar := public.fn_tem_permissao(new.empresa_id, 'rdo', 'assinar');

  if tg_op = 'INSERT' then
    if not exists (select 1 from public.obras o where o.id = new.obra_id and o.empresa_id = new.empresa_id) then
      raise exception 'Obra não pertence à empresa' using errcode = '23503';
    end if;
    if exists (select 1 from public.obras o where o.id = new.obra_id and o.arquivado_em is not null) then
      raise exception 'Não é possível registrar RDO em obra arquivada' using errcode = '23514';
    end if;
    if new.status not in ('rascunho','em_preenchimento') then
      raise exception 'Um RDO novo começa como rascunho ou em preenchimento' using errcode = '23514';
    end if;
    new.numero := public.fn_proximo_numero_obra(new.empresa_id, new.obra_id, 'rdo');
    new.revisao := 0; new.rdo_origem_id := null; new.substituido_por := null; new.motivo_revisao := null;
    new.motivo_status := null; new.aprovado_em := null; new.aprovado_por := null;
    new.status_alterado_em := now(); new.status_alterado_por := auth.uid();
    new.arquivado_em := null; new.arquivado_por := null;
    return new;
  end if;

  -- UPDATE ---------------------------------------------------------------
  if new.obra_id is distinct from old.obra_id or new.numero is distinct from old.numero
     or new.revisao is distinct from old.revisao or new.rdo_origem_id is distinct from old.rdo_origem_id
     or new.substituido_por is distinct from old.substituido_por or new.motivo_revisao is distinct from old.motivo_revisao
     or new.aprovado_em is distinct from old.aprovado_em or new.aprovado_por is distinct from old.aprovado_por then
    raise exception 'Campos de controle do RDO não podem ser alterados' using errcode = '42501';
  end if;
  if old.substituido_por is not null then
    raise exception 'Esta revisão do RDO foi substituída por uma nova e não pode ser alterada' using errcode = '42501';
  end if;

  v_edit := v_tipo is distinct from 'cliente' and (
              public.fn_tem_permissao(new.empresa_id, 'rdo', 'editar')
              or (public.fn_tem_permissao(new.empresa_id, 'rdo', 'criar') and old.criado_por = auth.uid()));

  -- conteúdo
  if public.fn_rdo_conteudo(new) - 'numero' - 'revisao' is distinct from public.fn_rdo_conteudo(old) - 'numero' - 'revisao' then
    if not (old.status = any(v_editaveis)) then
      raise exception 'RDO bloqueado para edição neste status. Para corrigir, gere uma nova revisão.' using errcode = '42501';
    end if;
    if not v_edit then
      raise exception 'Sem permissão para editar este RDO' using errcode = '42501';
    end if;
  end if;

  -- arquivamento só antes do envio para revisão
  if new.arquivado_em is distinct from old.arquivado_em and not (old.status = any(v_editaveis)) then
    raise exception 'Somente RDO em elaboração pode ser arquivado' using errcode = '42501';
  end if;

  -- transições de status
  if new.status is distinct from old.status then
    v_de := old.status; v_para := new.status;
    select count(*) into v_ass from public.assinaturas a where a.entidade = 'rdo' and a.entidade_id = old.id;
    v_ok := case
      when v_de in ('rascunho','em_preenchimento','devolvido','reprovado') and v_para in ('rascunho','em_preenchimento','aguardando_revisao')
        then v_edit
      when v_de = 'aguardando_revisao' and v_para = 'em_preenchimento' then v_edit
      when v_de = 'aguardando_revisao' and v_para in ('devolvido','aguardando_assinatura')
        then v_aprovar and v_tipo is distinct from 'cliente'
      when v_de = 'aguardando_assinatura' and v_para = 'devolvido'
        then v_aprovar and v_tipo is distinct from 'cliente'
      when v_de = 'aguardando_assinatura' and v_para = 'aguardando_aprovacao_cliente'
        then (v_aprovar or v_assinar) and v_tipo is distinct from 'cliente'
      when v_de = 'aguardando_assinatura' and v_para = 'aprovado'
        then v_aprovar and v_tipo is distinct from 'cliente'
      when v_de = 'aguardando_aprovacao_cliente' and v_para in ('aprovado','reprovado') then v_aprovar
      when v_de = 'aprovado' and v_para = 'finalizado' then v_aprovar and v_tipo is distinct from 'cliente'
      else null end;
    if v_ok is null then
      raise exception 'Mudança de status não permitida: % → %', v_de, v_para using errcode = '23514';
    end if;
    if not v_ok then
      raise exception 'Sem permissão para mudar o RDO de % para %', v_de, v_para using errcode = '42501';
    end if;
    if v_de = 'aguardando_assinatura' and v_para in ('aguardando_aprovacao_cliente','aprovado') and v_ass = 0 then
      raise exception 'O RDO precisa de pelo menos uma assinatura antes de seguir' using errcode = '23514';
    end if;
    if v_para in ('devolvido','reprovado') then
      if coalesce(length(trim(new.motivo_status)),0) < 5 then
        raise exception 'Informe o motivo (mínimo 5 caracteres)' using errcode = '23514';
      end if;
    elsif new.motivo_status is not distinct from old.motivo_status then
      new.motivo_status := null;
    end if;
    if v_para = 'aprovado' then new.aprovado_em := now(); new.aprovado_por := auth.uid(); end if;
    new.status_alterado_em := now(); new.status_alterado_por := auth.uid();
  elsif new.motivo_status is distinct from old.motivo_status then
    raise exception 'O motivo só pode ser informado junto com a mudança de status' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger a_carimbo before insert or update on public.rdos for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.rdos for each row execute function public.tg_rdos_regras();
create trigger c_arquivamento before update on public.rdos for each row execute function public.tg_arquivamento('rdo');
create trigger z_auditoria after insert or update or delete on public.rdos for each row execute function public.tg_auditoria();

-- -----------------------------------------------------------------------------
-- Arquivos (fotos, vídeos e documentos) — o conteúdo fica no Storage
-- caminho: {empresa_id}/obras/{obra_id}/{entidade}/{id}.{ext}
-- -----------------------------------------------------------------------------
create table public.arquivos (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete cascade,
  obra_id             uuid not null references public.obras(id),
  entidade            text not null check (entidade in ('rdo','os','obra','ocorrencia','atividade')),
  entidade_id         uuid not null,
  tipo                text not null check (tipo in ('foto','video','documento')),
  caminho             text not null,
  nome                text,
  mime                text not null,
  tamanho             bigint not null check (tamanho between 1 and 52428800),
  sha256              text check (sha256 ~ '^[0-9a-f]{64}$'),
  legenda             text check (length(legenda) <= 500),
  latitude            numeric(9,6) check (latitude between -90 and 90),
  longitude           numeric(9,6) check (longitude between -180 and 180),
  capturado_em        timestamptz,
  largura             int,
  altura              int,
  arquivado_em        timestamptz,
  arquivado_por       uuid,
  motivo_arquivamento text,
  criado_em           timestamptz not null default now(),
  criado_por          uuid,
  atualizado_em       timestamptz not null default now(),
  atualizado_por      uuid,
  versao              int not null default 1,
  unique (entidade_id, caminho)
);
create index on public.arquivos (entidade, entidade_id);
create index on public.arquivos (caminho);
create index on public.arquivos (empresa_id, obra_id, criado_em desc);

create or replace function public.tg_arquivos_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_rdo public.rdos;
begin
  if current_setting('app.provisionamento', true) = 'on' then return new; end if;
  if not exists (select 1 from public.obras o where o.id = new.obra_id and o.empresa_id = new.empresa_id) then
    raise exception 'Obra não pertence à empresa' using errcode = '23503';
  end if;
  if public.fn_tipo_perfil(new.empresa_id) = 'cliente' then
    raise exception 'Usuários do tipo cliente não enviam arquivos' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    if new.caminho not like new.empresa_id || '/obras/' || new.obra_id || '/%' then
      raise exception 'Caminho do arquivo inválido' using errcode = '23514';
    end if;
  elsif new.caminho is distinct from old.caminho or new.entidade is distinct from old.entidade
     or new.entidade_id is distinct from old.entidade_id or new.obra_id is distinct from old.obra_id
     or new.sha256 is distinct from old.sha256 or new.tamanho is distinct from old.tamanho then
    raise exception 'O arquivo não pode ser trocado; envie um novo' using errcode = '42501';
  end if;
  if new.entidade = 'rdo' then
    select * into v_rdo from public.rdos r where r.id = new.entidade_id;
    if v_rdo.id is null or v_rdo.obra_id <> new.obra_id then
      raise exception 'RDO do arquivo não encontrado nesta obra' using errcode = '23503';
    end if;
    if v_rdo.substituido_por is not null or v_rdo.status not in ('rascunho','em_preenchimento','devolvido','reprovado') then
      raise exception 'RDO bloqueado: fotos e anexos não podem ser alterados neste status' using errcode = '42501';
    end if;
    if not (public.fn_tem_permissao(new.empresa_id, 'rdo', 'editar')
            or (public.fn_tem_permissao(new.empresa_id, 'rdo', 'criar') and v_rdo.criado_por = auth.uid())) then
      raise exception 'Sem permissão para anexar arquivos a este RDO' using errcode = '42501';
    end if;
  elsif not public.fn_tem_permissao(new.empresa_id, 'galeria', case when tg_op = 'INSERT' then 'criar' else 'editar' end)
        and not (tg_op = 'UPDATE' and old.criado_por = auth.uid()) then
    raise exception 'Sem permissão para enviar arquivos' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger a_carimbo before insert or update on public.arquivos for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.arquivos for each row execute function public.tg_arquivos_regras();
create trigger c_arquivamento before update on public.arquivos for each row execute function public.tg_arquivamento('galeria');
create trigger z_auditoria after insert or update or delete on public.arquivos for each row execute function public.tg_auditoria();

-- -----------------------------------------------------------------------------
-- Assinaturas manuscritas com evidências (inalteráveis depois de gravadas)
-- -----------------------------------------------------------------------------
create table public.assinaturas (
  id                          uuid primary key default gen_random_uuid(),
  empresa_id                  uuid not null references public.empresas(id) on delete cascade,
  obra_id                     uuid not null references public.obras(id),
  entidade                    text not null check (entidade in ('rdo','os')),
  entidade_id                 uuid not null,
  papel                       text not null check (length(trim(papel)) between 2 and 60),
  nome                        text not null check (length(trim(nome)) between 3 and 120),
  documento                   text check (length(documento) <= 30),
  user_id                     uuid,
  imagem                      text not null check (imagem like 'data:image/png;base64,%' and length(imagem) between 200 and 400000),
  declaracao_aceita           boolean not null check (declaracao_aceita),
  hash_conteudo               text,
  ip                          text,
  user_agent                  text,
  latitude                    numeric(9,6) check (latitude between -90 and 90),
  longitude                   numeric(9,6) check (longitude between -180 and 180),
  precisao_m                  numeric(10,1),
  assinado_no_dispositivo_em  timestamptz,
  registrado_em               timestamptz not null default now(),
  criado_em                   timestamptz not null default now(),
  criado_por                  uuid,
  unique (entidade, entidade_id, user_id)
);
create index on public.assinaturas (entidade, entidade_id);

create or replace function public.tg_assinaturas_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_rdo public.rdos; v_cab json;
begin
  if tg_op <> 'INSERT' then
    raise exception 'Assinaturas não podem ser alteradas nem excluídas' using errcode = '42501';
  end if;
  if not public.fn_tem_permissao(new.empresa_id, new.entidade, 'assinar') then
    raise exception 'Sem permissão para assinar' using errcode = '42501';
  end if;
  if new.entidade = 'rdo' then
    select * into v_rdo from public.rdos r where r.id = new.entidade_id;
    if v_rdo.id is null or v_rdo.empresa_id <> new.empresa_id or v_rdo.obra_id <> new.obra_id then
      raise exception 'RDO não encontrado' using errcode = '23503';
    end if;
    if not public.fn_pode_ver_obra_id(v_rdo.obra_id) then
      raise exception 'Sem acesso a esta obra' using errcode = '42501';
    end if;
    if v_rdo.substituido_por is not null or v_rdo.status not in ('aguardando_assinatura','aguardando_aprovacao_cliente') then
      raise exception 'Este RDO não está aguardando assinaturas' using errcode = '23514';
    end if;
    if (select count(*) from public.assinaturas a where a.entidade = 'rdo' and a.entidade_id = v_rdo.id) >= 6 then
      raise exception 'O RDO já possui o máximo de 6 assinaturas' using errcode = '23514';
    end if;
    new.hash_conteudo := encode(sha256(convert_to(public.fn_rdo_conteudo(v_rdo)::text, 'UTF8')), 'hex');
  else
    raise exception 'Assinatura de OS disponível na etapa 2B' using errcode = '23514';
  end if;
  begin v_cab := nullif(current_setting('request.headers', true), '')::json; exception when others then v_cab := null; end;
  new.ip := nullif(split_part(coalesce(v_cab->>'x-forwarded-for', v_cab->>'x-real-ip', ''), ',', 1), '');
  new.user_agent := left(coalesce(v_cab->>'user-agent', new.user_agent), 400);
  new.user_id := auth.uid();
  new.registrado_em := now();
  new.criado_em := now();
  new.criado_por := auth.uid();
  return new;
end $$;

create trigger b_regras before insert or update or delete on public.assinaturas for each row execute function public.tg_assinaturas_regras();
create trigger z_auditoria after insert on public.assinaturas for each row execute function public.tg_auditoria();

-- -----------------------------------------------------------------------------
-- Nova revisão de RDO aprovado/finalizado (preserva a versão anterior e as assinaturas)
-- -----------------------------------------------------------------------------
create or replace function public.fn_rdo_nova_revisao(p_rdo uuid, p_motivo text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v public.rdos; v_novo uuid := gen_random_uuid();
begin
  select * into v from public.rdos r where r.id = p_rdo for update;
  if v.id is null or not public.fn_pode_ver_obra_id(v.obra_id) or not public.fn_tem_permissao(v.empresa_id, 'rdo', 'ver') then
    raise exception 'RDO não encontrado' using errcode = 'P0002';
  end if;
  if public.fn_tipo_perfil(v.empresa_id) = 'cliente'
     or not (public.fn_tem_permissao(v.empresa_id, 'rdo', 'editar') or public.fn_tem_permissao(v.empresa_id, 'rdo', 'aprovar')) then
    raise exception 'Sem permissão para gerar revisão do RDO' using errcode = '42501';
  end if;
  if v.substituido_por is not null then
    raise exception 'Este RDO já possui uma revisão mais recente' using errcode = '23514';
  end if;
  if v.status not in ('aprovado','finalizado','aguardando_aprovacao_cliente','aguardando_assinatura') then
    raise exception 'Revisão só é necessária depois que o RDO foi enviado para assinatura; antes disso edite normalmente' using errcode = '23514';
  end if;
  if coalesce(length(trim(p_motivo)),0) < 5 then
    raise exception 'Informe o motivo da revisão (mínimo 5 caracteres)' using errcode = '23514';
  end if;

  perform set_config('app.provisionamento', 'on', true);
  update public.rdos set substituido_por = v_novo where id = v.id;
  insert into public.rdos (id, empresa_id, obra_id, numero, revisao, rdo_origem_id, motivo_revisao, data, status,
                           status_alterado_em, status_alterado_por, hora_inicio, hora_fim, intervalo_min, clima, mao_obra,
                           equipamentos, atividades, materiais, ocorrencias, observacoes)
  values (v_novo, v.empresa_id, v.obra_id, v.numero, v.revisao + 1, v.id, trim(p_motivo), v.data, 'em_preenchimento',
          now(), auth.uid(), v.hora_inicio, v.hora_fim, v.intervalo_min, v.clima, v.mao_obra,
          v.equipamentos, v.atividades, v.materiais, v.ocorrencias, v.observacoes);
  -- as fotos acompanham a nova revisão (o arquivo no Storage é o mesmo)
  insert into public.arquivos (empresa_id, obra_id, entidade, entidade_id, tipo, caminho, nome, mime, tamanho, sha256,
                               legenda, latitude, longitude, capturado_em, largura, altura)
  select a.empresa_id, a.obra_id, 'rdo', v_novo, a.tipo, a.caminho, a.nome, a.mime, a.tamanho, a.sha256,
         a.legenda, a.latitude, a.longitude, a.capturado_em, a.largura, a.altura
    from public.arquivos a where a.entidade = 'rdo' and a.entidade_id = v.id and a.arquivado_em is null;
  perform set_config('app.provisionamento', 'off', true);
  return v_novo;
end $$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.rdos        enable row level security;
alter table public.arquivos    enable row level security;
alter table public.assinaturas enable row level security;

-- cliente só vê o RDO depois que ele foi liberado para sua aprovação
create or replace function public.fn_pode_ver_rdo(p_empresa uuid, p_obra uuid, p_status text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.fn_tem_permissao(p_empresa, 'rdo', 'ver')
     and public.fn_pode_ver_obra_id(p_obra)
     and (public.fn_tipo_perfil(p_empresa) is distinct from 'cliente'
          or p_status in ('aguardando_aprovacao_cliente','aprovado','reprovado','finalizado'))
$$;

create policy rdos_sel on public.rdos for select to authenticated
  using (public.fn_pode_ver_rdo(empresa_id, obra_id, status));
create policy rdos_ins on public.rdos for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'rdo', 'criar') and public.fn_pode_ver_obra_id(obra_id)
              and public.fn_tipo_perfil(empresa_id) is distinct from 'cliente');
create policy rdos_upd on public.rdos for update to authenticated
  using (public.fn_pode_ver_rdo(empresa_id, obra_id, status))
  with check (public.fn_pode_ver_obra_id(obra_id));

-- arquivos: visíveis a quem vê a obra e o registro de origem
create policy arq_sel on public.arquivos for select to authenticated
  using (public.fn_pode_ver_obra_id(obra_id)
         and case when entidade = 'rdo' then exists (select 1 from public.rdos r where r.id = entidade_id)
                  else public.fn_tem_permissao(empresa_id, 'galeria', 'ver') end);
create policy arq_ins on public.arquivos for insert to authenticated
  with check (public.fn_pode_ver_obra_id(obra_id));
create policy arq_upd on public.arquivos for update to authenticated
  using (public.fn_pode_ver_obra_id(obra_id)) with check (public.fn_pode_ver_obra_id(obra_id));

create policy ass_sel on public.assinaturas for select to authenticated
  using (case when entidade = 'rdo' then exists (select 1 from public.rdos r where r.id = entidade_id) else false end);
create policy ass_ins on public.assinaturas for insert to authenticated
  with check (public.fn_pode_ver_obra_id(obra_id));

-- -----------------------------------------------------------------------------
-- Storage: fotos/anexos das obras só para quem vê a obra
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    raise notice 'Schema storage inexistente: políticas de arquivos de obra ignoradas (ambiente de teste).';
    return;
  end if;
  execute 'drop policy if exists empresa_arquivos_sel on storage.objects';
  execute $p$create policy empresa_arquivos_sel on storage.objects for select to authenticated
    using (bucket_id = 'empresa' and (
      ((storage.foldername(name))[2] is distinct from 'obras' and public.fn_is_membro(((storage.foldername(name))[1])::uuid))
      or ((storage.foldername(name))[2] = 'obras' and public.fn_pode_ver_obra_id(((storage.foldername(name))[3])::uuid))))$p$;
  execute $p$create policy empresa_obras_ins on storage.objects for insert to authenticated
    with check (bucket_id = 'empresa' and (storage.foldername(name))[2] = 'obras'
      and public.fn_pode_ver_obra_id(((storage.foldername(name))[3])::uuid)
      and public.fn_tipo_perfil(((storage.foldername(name))[1])::uuid) is distinct from 'cliente'
      and (public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'rdo', 'criar')
           or public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'rdo', 'editar')
           or public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'galeria', 'criar')))$p$;
  update storage.buckets set file_size_limit = 52428800,
    allowed_mime_types = array['image/png','image/jpeg','image/webp','image/svg+xml','application/pdf','video/mp4','video/webm','video/quicktime']
   where id = 'empresa';
end $$;

-- -----------------------------------------------------------------------------
-- Privilégios (sem DELETE)
-- -----------------------------------------------------------------------------
grant select, insert, update on public.rdos to authenticated;
grant select, insert, update on public.arquivos to authenticated;
grant select, insert on public.assinaturas to authenticated;
grant execute on function public.fn_rdo_nova_revisao(uuid, text) to authenticated;
grant execute on function public.fn_tipo_perfil(uuid) to authenticated;
grant execute on function public.fn_pode_ver_rdo(uuid, uuid, text) to authenticated;
