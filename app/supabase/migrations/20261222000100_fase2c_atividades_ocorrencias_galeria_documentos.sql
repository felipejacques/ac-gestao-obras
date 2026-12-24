-- =============================================================================
-- FASE 2C — Atividades (Kanban), ocorrências, galeria e documentos
--
-- * Atividades: quadro Kanban por obra (A fazer → Em andamento → Em revisão →
--   Concluída) com regras de transição no servidor. Colaborador só move as
--   atividades em que é responsável ou está na equipe, e não conclui: envia para
--   revisão. Concluir exige checklist completo. Reabrir e cancelar exigem motivo.
-- * Ocorrências: registro de problemas/NC com gravidade, tratativa e
--   encerramento. Cliente só vê ocorrências marcadas como visíveis ao cliente.
-- * Galeria: fotos e vídeos gerais da obra (entidade 'obra') com marcação
--   antes/durante/depois e álbum. As fotos de RDO, OS, ocorrências e atividades
--   aparecem na galeria seguindo a visibilidade do registro de origem.
-- * Documentos: arquivo + metadados, com controle de versões (nova versão
--   substitui a anterior, que fica no histórico) e validade.
-- * Sem DELETE em nenhuma tabela: arquivar com justificativa.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Arquivos: novas entidades e marcações
-- -----------------------------------------------------------------------------
alter table public.arquivos drop constraint arquivos_entidade_check;
alter table public.arquivos add constraint arquivos_entidade_check
  check (entidade in ('rdo','os','obra','ocorrencia','atividade','documento'));
alter table public.arquivos add column etapa text check (etapa in ('antes','durante','depois'));
alter table public.arquivos add column album text check (length(album) <= 80);
alter table public.arquivos add column marcado boolean not null default false;

-- -----------------------------------------------------------------------------
-- Atividades
-- -----------------------------------------------------------------------------
create table public.atividades (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete cascade,
  obra_id             uuid not null references public.obras(id),
  numero              int,
  titulo              text not null check (length(trim(titulo)) between 3 and 200),
  descricao           text check (length(descricao) <= 10000),
  status              text not null default 'a_fazer' check (status in ('a_fazer','em_andamento','em_revisao','concluida','cancelada')),
  ordem               numeric not null default 0,
  prioridade          text not null default 'media' check (prioridade in ('baixa','media','alta','urgente')),
  responsavel_id      uuid references public.membros(id),
  equipe              uuid[] not null default '{}',
  data_inicio         date,
  data_fim            date,
  percentual          int not null default 0 check (percentual between 0 and 100),
  checklist           jsonb not null default '[]'::jsonb,
  etiquetas           text[] not null default '{}',
  motivo_status       text,
  historico           jsonb not null default '[]'::jsonb,
  concluida_em        timestamptz,
  concluida_por       uuid,
  status_alterado_em  timestamptz,
  status_alterado_por uuid,
  arquivado_em        timestamptz,
  arquivado_por       uuid,
  motivo_arquivamento text,
  criado_em           timestamptz not null default now(),
  criado_por          uuid,
  atualizado_em       timestamptz not null default now(),
  atualizado_por      uuid,
  versao              int not null default 1,
  check (data_fim is null or data_inicio is null or data_fim >= data_inicio),
  check (jsonb_typeof(checklist) = 'array' and jsonb_array_length(checklist) <= 100),
  check (jsonb_typeof(historico) = 'array'),
  check (cardinality(etiquetas) <= 10)
);
create index on public.atividades (empresa_id, obra_id, status, ordem);
create index on public.atividades (responsavel_id);

create or replace function public.fn_pode_ver_atividade(p_empresa uuid, p_obra uuid, p_resp uuid, p_equipe uuid[])
returns boolean language sql stable security definer set search_path = '' as $$
  select public.fn_tem_permissao(p_empresa, 'atividades', 'ver')
     and public.fn_pode_ver_obra_id(p_obra)
     and case public.fn_tipo_perfil(p_empresa)
           when 'interno' then true
           when 'colaborador' then public.fn_executor_os(p_empresa, p_resp, p_equipe)
           else false end
$$;

create or replace function public.tg_atividades_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_tipo text; v_interno boolean; v_editar boolean; v_exec boolean; v_aprovar boolean; v_cancelar boolean;
  v_de text; v_para text; v_ok boolean; v_plan_mudou boolean; v_pendente int; it jsonb;
begin
  for it in select * from jsonb_array_elements(new.checklist) loop
    if jsonb_typeof(it) <> 'object' or coalesce(trim(it->>'item'),'') = '' then
      raise exception 'Checklist: informe a descrição de todos os itens' using errcode = '23514'; end if;
  end loop;
  if exists (select 1 from unnest(new.etiquetas) e where length(trim(e)) not between 1 and 30) then
    raise exception 'Etiquetas devem ter de 1 a 30 caracteres' using errcode = '23514';
  end if;
  if current_setting('app.provisionamento', true) = 'on' then return new; end if;

  v_tipo := public.fn_tipo_perfil(new.empresa_id);
  v_interno := v_tipo = 'interno';
  v_editar := public.fn_tem_permissao(new.empresa_id, 'atividades', 'editar');
  v_aprovar := public.fn_tem_permissao(new.empresa_id, 'atividades', 'aprovar') and v_interno;
  v_cancelar := public.fn_tem_permissao(new.empresa_id, 'atividades', 'cancelar') and v_interno;
  v_exec := v_editar and (v_interno or (v_tipo = 'colaborador' and public.fn_executor_os(new.empresa_id,
              coalesce(old.responsavel_id, new.responsavel_id), coalesce(old.equipe, new.equipe))));

  if new.responsavel_id is not null and not exists (select 1 from public.membros m where m.id = new.responsavel_id and m.empresa_id = new.empresa_id) then
    raise exception 'Responsável não pertence à empresa' using errcode = '23503';
  end if;
  if exists (select 1 from unnest(new.equipe) e where not exists (select 1 from public.membros m where m.id = e and m.empresa_id = new.empresa_id)) then
    raise exception 'Membro da equipe não pertence à empresa' using errcode = '23503';
  end if;

  if tg_op = 'INSERT' then
    if not v_interno then
      raise exception 'Somente usuários internos criam atividades' using errcode = '42501';
    end if;
    if not exists (select 1 from public.obras o where o.id = new.obra_id and o.empresa_id = new.empresa_id and o.arquivado_em is null) then
      raise exception 'Obra não encontrada ou arquivada' using errcode = '23503';
    end if;
    if new.status not in ('a_fazer','em_andamento') then
      raise exception 'Uma atividade nova começa em "A fazer" ou "Em andamento"' using errcode = '23514';
    end if;
    new.numero := public.fn_proximo_numero_obra(new.empresa_id, new.obra_id, 'atividade');
    new.historico := jsonb_build_array(jsonb_build_object('de', null, 'para', new.status, 'em', now(), 'por', auth.uid(), 'membro', public.fn_membro_id(new.empresa_id)));
    new.concluida_em := null; new.concluida_por := null; new.motivo_status := null;
    new.status_alterado_em := now(); new.status_alterado_por := auth.uid();
    new.arquivado_em := null; new.arquivado_por := null;
    return new;
  end if;

  if new.obra_id is distinct from old.obra_id or new.numero is distinct from old.numero
     or new.historico is distinct from old.historico or new.concluida_em is distinct from old.concluida_em
     or new.concluida_por is distinct from old.concluida_por then
    raise exception 'Campos de controle da atividade não podem ser alterados' using errcode = '42501';
  end if;

  v_plan_mudou := (new.titulo, new.descricao, new.prioridade, new.responsavel_id, new.equipe, new.data_inicio, new.data_fim, new.etiquetas)
                  is distinct from (old.titulo, old.descricao, old.prioridade, old.responsavel_id, old.equipe, old.data_inicio, old.data_fim, old.etiquetas)
                  or (select coalesce(jsonb_agg(jsonb_build_object('id', e->>'id', 'item', e->>'item')), '[]') from jsonb_array_elements(new.checklist) e)
                     is distinct from (select coalesce(jsonb_agg(jsonb_build_object('id', e->>'id', 'item', e->>'item')), '[]') from jsonb_array_elements(old.checklist) e);
  if v_plan_mudou and not (v_editar and v_interno) then
    raise exception 'Sem permissão para alterar o planejamento da atividade' using errcode = '42501';
  end if;
  if (v_plan_mudou or new.checklist is distinct from old.checklist or new.percentual is distinct from old.percentual)
     and old.status in ('concluida','cancelada') and new.status is not distinct from old.status then
    raise exception 'Atividade concluída ou cancelada não pode ser alterada; reabra antes' using errcode = '42501';
  end if;
  if (new.checklist is distinct from old.checklist or new.percentual is distinct from old.percentual or new.ordem is distinct from old.ordem)
     and not v_exec then
    raise exception 'Somente o responsável, a equipe ou quem gerencia a atividade registra o andamento' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    v_de := old.status; v_para := new.status;
    v_ok := case
      when v_de = 'a_fazer' and v_para = 'em_andamento' then v_exec
      when v_de = 'em_andamento' and v_para = 'a_fazer' then v_exec
      when v_de = 'em_andamento' and v_para = 'em_revisao' then v_exec
      when v_de = 'em_revisao' and v_para = 'em_andamento' then v_editar and v_interno
      when v_de in ('em_andamento','em_revisao') and v_para = 'concluida' then v_editar and v_interno
      when v_de = 'concluida' and v_para = 'em_andamento' then v_aprovar
      when v_de in ('a_fazer','em_andamento','em_revisao') and v_para = 'cancelada' then v_cancelar
      when v_de = 'cancelada' and v_para = 'a_fazer' then v_cancelar
      else null end;
    if v_ok is null then
      raise exception 'Mudança de etapa não permitida: % → %', v_de, v_para using errcode = '23514';
    end if;
    if not v_ok then
      raise exception 'Sem permissão para mover a atividade de % para %', v_de, v_para using errcode = '42501';
    end if;
    if v_para = 'cancelada' or (v_de = 'concluida') or (v_de = 'em_revisao' and v_para = 'em_andamento') or (v_de = 'cancelada') then
      if coalesce(length(trim(new.motivo_status)),0) < 5 then
        raise exception 'Informe o motivo (mínimo 5 caracteres)' using errcode = '23514';
      end if;
    elsif new.motivo_status is not distinct from old.motivo_status then
      new.motivo_status := null;
    end if;
    if v_para = 'concluida' then
      select count(*) into v_pendente from jsonb_array_elements(new.checklist) e where coalesce((e->>'feito')::boolean, false) = false;
      if v_pendente > 0 then
        raise exception 'Há % item(ns) do checklist sem conclusão', v_pendente using errcode = '23514';
      end if;
      new.percentual := 100; new.concluida_em := now(); new.concluida_por := auth.uid();
    elsif v_de = 'concluida' then
      new.concluida_em := null; new.concluida_por := null;
    end if;
    new.historico := old.historico || jsonb_strip_nulls(jsonb_build_object('de', v_de, 'para', v_para, 'em', now(), 'por', auth.uid(),
      'membro', public.fn_membro_id(new.empresa_id), 'motivo', case when new.motivo_status is distinct from old.motivo_status then trim(new.motivo_status) end));
    new.status_alterado_em := now(); new.status_alterado_por := auth.uid();
  elsif new.motivo_status is distinct from old.motivo_status then
    raise exception 'O motivo só pode ser informado junto com a mudança de etapa' using errcode = '23514';
  end if;

  if new.arquivado_em is distinct from old.arquivado_em and old.status not in ('concluida','cancelada','a_fazer') then
    raise exception 'Somente atividade a fazer, concluída ou cancelada pode ser arquivada' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger a_carimbo before insert or update on public.atividades for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.atividades for each row execute function public.tg_atividades_regras();
create trigger c_arquivamento before update on public.atividades for each row execute function public.tg_arquivamento('atividades');
create trigger z_auditoria after insert or update or delete on public.atividades for each row execute function public.tg_auditoria();

-- -----------------------------------------------------------------------------
-- Ocorrências
-- -----------------------------------------------------------------------------
create table public.ocorrencias (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete cascade,
  obra_id             uuid not null references public.obras(id),
  numero              int,
  titulo              text not null check (length(trim(titulo)) between 3 and 200),
  descricao           text not null check (length(trim(descricao)) between 5 and 10000),
  tipo                text not null default 'outro' check (tipo in ('seguranca','acidente','quase_acidente','qualidade','nao_conformidade',
                        'ambiental','atraso','clima','material','equipamento','projeto','cliente','outro')),
  gravidade           text not null default 'media' check (gravidade in ('baixa','media','alta','critica')),
  ocorrida_em         timestamptz not null default now(),
  local               text check (length(local) <= 200),
  rdo_id              uuid references public.rdos(id),
  os_id               uuid references public.ordens_servico(id),
  atividade_id        uuid references public.atividades(id),
  responsavel_id      uuid references public.membros(id),
  acao_imediata       text check (length(acao_imediata) <= 5000),
  causa               text check (length(causa) <= 5000),
  acao_corretiva      text check (length(acao_corretiva) <= 5000),
  prazo_tratativa     date,
  visivel_cliente     boolean not null default false,
  status              text not null default 'aberta' check (status in ('aberta','em_tratativa','resolvida','encerrada','cancelada')),
  motivo_status       text,
  historico           jsonb not null default '[]'::jsonb,
  resolvida_em        timestamptz,
  encerrada_em        timestamptz,
  encerrada_por       uuid,
  latitude            numeric(9,6) check (latitude between -90 and 90),
  longitude           numeric(9,6) check (longitude between -180 and 180),
  arquivado_em        timestamptz,
  arquivado_por       uuid,
  motivo_arquivamento text,
  criado_em           timestamptz not null default now(),
  criado_por          uuid,
  atualizado_em       timestamptz not null default now(),
  atualizado_por      uuid,
  versao              int not null default 1
);
create index on public.ocorrencias (empresa_id, obra_id, status);
create index on public.ocorrencias (responsavel_id);

create or replace function public.fn_pode_ver_ocorrencia(p_empresa uuid, p_obra uuid, p_visivel boolean, p_status text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.fn_tem_permissao(p_empresa, 'ocorrencias', 'ver')
     and public.fn_pode_ver_obra_id(p_obra)
     and (public.fn_tipo_perfil(p_empresa) is distinct from 'cliente' or (p_visivel and p_status <> 'cancelada'))
$$;

create or replace function public.tg_ocorrencias_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_tipo text; v_interno boolean; v_editar boolean; v_aprovar boolean; v_cancelar boolean; v_autor boolean;
  v_de text; v_para text; v_ok boolean; v_conteudo_mudou boolean; v_trat_mudou boolean;
begin
  if current_setting('app.provisionamento', true) = 'on' then return new; end if;
  v_tipo := public.fn_tipo_perfil(new.empresa_id);
  v_interno := v_tipo = 'interno';
  v_editar := public.fn_tem_permissao(new.empresa_id, 'ocorrencias', 'editar') and v_tipo is distinct from 'cliente';
  v_aprovar := public.fn_tem_permissao(new.empresa_id, 'ocorrencias', 'aprovar') and v_tipo is distinct from 'cliente';
  v_cancelar := public.fn_tem_permissao(new.empresa_id, 'ocorrencias', 'cancelar') and v_tipo is distinct from 'cliente';
  v_autor := tg_op = 'UPDATE' and old.criado_por = auth.uid();

  if new.responsavel_id is not null and not exists (select 1 from public.membros m where m.id = new.responsavel_id and m.empresa_id = new.empresa_id) then
    raise exception 'Responsável não pertence à empresa' using errcode = '23503';
  end if;
  if new.rdo_id is not null and not exists (select 1 from public.rdos r where r.id = new.rdo_id and r.obra_id = new.obra_id) then
    raise exception 'RDO vinculado não pertence a esta obra' using errcode = '23503';
  end if;
  if new.os_id is not null and not exists (select 1 from public.ordens_servico o where o.id = new.os_id and o.obra_id = new.obra_id) then
    raise exception 'OS vinculada não pertence a esta obra' using errcode = '23503';
  end if;
  if new.atividade_id is not null and not exists (select 1 from public.atividades a where a.id = new.atividade_id and a.obra_id = new.obra_id) then
    raise exception 'Atividade vinculada não pertence a esta obra' using errcode = '23503';
  end if;
  if new.ocorrida_em > now() + interval '5 minutes' then
    raise exception 'A data da ocorrência não pode estar no futuro' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    if v_tipo = 'cliente' then
      raise exception 'Usuários do tipo cliente não registram ocorrências' using errcode = '42501';
    end if;
    if not exists (select 1 from public.obras o where o.id = new.obra_id and o.empresa_id = new.empresa_id and o.arquivado_em is null) then
      raise exception 'Obra não encontrada ou arquivada' using errcode = '23503';
    end if;
    if new.status <> 'aberta' then
      raise exception 'Uma ocorrência nova começa como aberta' using errcode = '23514';
    end if;
    -- quem não gerencia ocorrências não define tratativa nem visibilidade ao cliente
    if not v_editar then
      new.responsavel_id := null; new.causa := null; new.acao_corretiva := null; new.prazo_tratativa := null; new.visivel_cliente := false;
    end if;
    new.numero := public.fn_proximo_numero_obra(new.empresa_id, new.obra_id, 'ocorrencia');
    new.historico := jsonb_build_array(jsonb_build_object('de', null, 'para', 'aberta', 'em', now(), 'por', auth.uid(), 'membro', public.fn_membro_id(new.empresa_id)));
    new.resolvida_em := null; new.encerrada_em := null; new.encerrada_por := null; new.motivo_status := null;
    new.arquivado_em := null; new.arquivado_por := null;
    return new;
  end if;

  if new.obra_id is distinct from old.obra_id or new.numero is distinct from old.numero or new.historico is distinct from old.historico
     or new.resolvida_em is distinct from old.resolvida_em or new.encerrada_em is distinct from old.encerrada_em
     or new.encerrada_por is distinct from old.encerrada_por then
    raise exception 'Campos de controle da ocorrência não podem ser alterados' using errcode = '42501';
  end if;

  v_conteudo_mudou := (new.titulo, new.descricao, new.tipo, new.gravidade, new.ocorrida_em, new.local, new.rdo_id, new.os_id, new.atividade_id,
                       new.acao_imediata, new.latitude, new.longitude)
                      is distinct from (old.titulo, old.descricao, old.tipo, old.gravidade, old.ocorrida_em, old.local, old.rdo_id, old.os_id, old.atividade_id,
                       old.acao_imediata, old.latitude, old.longitude);
  v_trat_mudou := (new.responsavel_id, new.causa, new.acao_corretiva, new.prazo_tratativa, new.visivel_cliente)
                  is distinct from (old.responsavel_id, old.causa, old.acao_corretiva, old.prazo_tratativa, old.visivel_cliente);
  if v_conteudo_mudou and not (v_editar or (v_autor and old.status = 'aberta')) then
    raise exception 'Sem permissão para alterar esta ocorrência' using errcode = '42501';
  end if;
  if v_trat_mudou and not v_editar then
    raise exception 'Somente quem gerencia ocorrências registra a tratativa' using errcode = '42501';
  end if;
  if (v_conteudo_mudou or v_trat_mudou) and old.status in ('encerrada','cancelada') then
    raise exception 'Ocorrência encerrada ou cancelada não pode ser alterada' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    v_de := old.status; v_para := new.status;
    v_ok := case
      when v_de = 'aberta' and v_para = 'em_tratativa' then v_editar
      when v_de in ('aberta','em_tratativa') and v_para = 'resolvida' then v_editar
      when v_de = 'resolvida' and v_para = 'encerrada' then v_aprovar
      when v_de = 'resolvida' and v_para = 'em_tratativa' then v_aprovar
      when v_de = 'encerrada' and v_para = 'em_tratativa' then v_aprovar
      when v_de in ('aberta','em_tratativa') and v_para = 'cancelada' then v_cancelar
      else null end;
    if v_ok is null then
      raise exception 'Mudança de status não permitida: % → %', v_de, v_para using errcode = '23514';
    end if;
    if not v_ok then
      raise exception 'Sem permissão para mudar a ocorrência de % para %', v_de, v_para using errcode = '42501';
    end if;
    if v_para = 'cancelada' or (v_para = 'em_tratativa' and v_de in ('resolvida','encerrada')) then
      if coalesce(length(trim(new.motivo_status)),0) < 5 then
        raise exception 'Informe o motivo (mínimo 5 caracteres)' using errcode = '23514';
      end if;
    elsif new.motivo_status is not distinct from old.motivo_status then
      new.motivo_status := null;
    end if;
    if v_para = 'resolvida' then
      if coalesce(length(trim(new.acao_corretiva)),0) < 5 then
        raise exception 'Para resolver, descreva a ação corretiva' using errcode = '23514';
      end if;
      new.resolvida_em := now();
    end if;
    if v_para = 'encerrada' then new.encerrada_em := now(); new.encerrada_por := auth.uid(); end if;
    if v_para = 'em_tratativa' then new.resolvida_em := null; new.encerrada_em := null; new.encerrada_por := null; end if;
    new.historico := old.historico || jsonb_strip_nulls(jsonb_build_object('de', v_de, 'para', v_para, 'em', now(), 'por', auth.uid(),
      'membro', public.fn_membro_id(new.empresa_id), 'motivo', case when new.motivo_status is distinct from old.motivo_status then trim(new.motivo_status) end));
  elsif new.motivo_status is distinct from old.motivo_status then
    raise exception 'O motivo só pode ser informado junto com a mudança de status' using errcode = '23514';
  end if;

  if new.arquivado_em is distinct from old.arquivado_em and old.status not in ('encerrada','cancelada') then
    raise exception 'Somente ocorrência encerrada ou cancelada pode ser arquivada' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger a_carimbo before insert or update on public.ocorrencias for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.ocorrencias for each row execute function public.tg_ocorrencias_regras();
create trigger c_arquivamento before update on public.ocorrencias for each row execute function public.tg_arquivamento('ocorrencias');
create trigger z_auditoria after insert or update or delete on public.ocorrencias for each row execute function public.tg_auditoria();

-- -----------------------------------------------------------------------------
-- Documentos (com versões)
-- -----------------------------------------------------------------------------
create table public.documentos (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete cascade,
  obra_id             uuid not null references public.obras(id),
  titulo              text not null check (length(trim(titulo)) between 3 and 200),
  categoria           text not null default 'outro' check (categoria in ('projeto','contrato','aditivo','art_rrt','alvara_licenca','memorial',
                        'orcamento','cronograma','laudo','manual','seguranca','nota_fiscal','outro')),
  descricao           text check (length(descricao) <= 5000),
  revisao             text check (length(revisao) <= 20),
  versao_doc          int not null default 1,
  documento_origem_id uuid references public.documentos(id),
  substituido_por     uuid references public.documentos(id) deferrable initially deferred,
  validade            date,
  visivel_cliente     boolean not null default false,
  arquivo_id          uuid not null,
  arquivado_em        timestamptz,
  arquivado_por       uuid,
  motivo_arquivamento text,
  criado_em           timestamptz not null default now(),
  criado_por          uuid,
  atualizado_em       timestamptz not null default now(),
  atualizado_por      uuid,
  versao              int not null default 1
);
create index on public.documentos (empresa_id, obra_id, categoria);
create unique index documentos_um_vigente_por_origem on public.documentos (coalesce(documento_origem_id, id)) where substituido_por is null;

create or replace function public.fn_pode_ver_documento(p_empresa uuid, p_obra uuid, p_visivel boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.fn_tem_permissao(p_empresa, 'documentos', 'ver')
     and public.fn_pode_ver_obra_id(p_obra)
     and (public.fn_tipo_perfil(p_empresa) is distinct from 'cliente' or p_visivel)
$$;

create or replace function public.tg_documentos_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ant public.documentos; v_tipo text;
begin
  if current_setting('app.provisionamento', true) = 'on' then return new; end if;
  v_tipo := public.fn_tipo_perfil(new.empresa_id);
  if v_tipo = 'cliente' then
    raise exception 'Usuários do tipo cliente não alteram documentos' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    if not public.fn_tem_permissao(new.empresa_id, 'documentos', 'criar') then
      raise exception 'Sem permissão para enviar documentos' using errcode = '42501';
    end if;
    if not exists (select 1 from public.obras o where o.id = new.obra_id and o.empresa_id = new.empresa_id and o.arquivado_em is null) then
      raise exception 'Obra não encontrada ou arquivada' using errcode = '23503';
    end if;
    new.substituido_por := null; new.arquivado_em := null; new.arquivado_por := null;
    if new.documento_origem_id is null then
      new.versao_doc := 1;
    else
      -- nova versão: a origem é sempre a primeira versão; a vigente passa a ser substituída
      select * into v_ant from public.documentos d
        where coalesce(d.documento_origem_id, d.id) = new.documento_origem_id and d.substituido_por is null for update;
      if v_ant.id is null or v_ant.obra_id <> new.obra_id then
        raise exception 'Documento original não encontrado nesta obra' using errcode = '23503';
      end if;
      if not public.fn_tem_permissao(new.empresa_id, 'documentos', 'editar') then
        raise exception 'Sem permissão para enviar nova versão' using errcode = '42501';
      end if;
      new.documento_origem_id := coalesce(v_ant.documento_origem_id, v_ant.id);
      new.versao_doc := v_ant.versao_doc + 1;
      perform set_config('app.doc_substituicao', 'on', true);
      update public.documentos set substituido_por = new.id where id = v_ant.id;
      perform set_config('app.doc_substituicao', 'off', true);
    end if;
    return new;
  end if;

  if current_setting('app.doc_substituicao', true) = 'on' and new.substituido_por is not null and old.substituido_por is null then
    return new;
  end if;
  if new.obra_id is distinct from old.obra_id or new.arquivo_id is distinct from old.arquivo_id or new.versao_doc is distinct from old.versao_doc
     or new.documento_origem_id is distinct from old.documento_origem_id or new.substituido_por is distinct from old.substituido_por then
    raise exception 'O arquivo do documento não pode ser trocado: envie uma nova versão' using errcode = '42501';
  end if;
  if (new.titulo, new.categoria, new.descricao, new.revisao, new.validade, new.visivel_cliente)
     is distinct from (old.titulo, old.categoria, old.descricao, old.revisao, old.validade, old.visivel_cliente) then
    if not public.fn_tem_permissao(new.empresa_id, 'documentos', 'editar') then
      raise exception 'Sem permissão para alterar documentos' using errcode = '42501';
    end if;
    if old.substituido_por is not null then
      raise exception 'Versão substituída não pode ser alterada' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger a_carimbo before insert or update on public.documentos for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.documentos for each row execute function public.tg_documentos_regras();
create trigger c_arquivamento before update on public.documentos for each row execute function public.tg_arquivamento('documentos');
create trigger z_auditoria after insert or update or delete on public.documentos for each row execute function public.tg_auditoria();

-- -----------------------------------------------------------------------------
-- Arquivos: regras por entidade (substitui a versão da 2B)
-- -----------------------------------------------------------------------------
create or replace function public.tg_arquivos_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_rdo public.rdos; v_os public.ordens_servico; v_at public.atividades; v_oc public.ocorrencias; v_tipo text;
begin
  if current_setting('app.provisionamento', true) = 'on' then return new; end if;
  v_tipo := public.fn_tipo_perfil(new.empresa_id);
  if not exists (select 1 from public.obras o where o.id = new.obra_id and o.empresa_id = new.empresa_id) then
    raise exception 'Obra não pertence à empresa' using errcode = '23503';
  end if;
  if v_tipo = 'cliente' then
    raise exception 'Usuários do tipo cliente não enviam arquivos' using errcode = '42501';
  end if;
  if new.tipo = 'video' and new.tamanho > 52428800 then
    raise exception 'Vídeo acima de 50 MB' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    if new.caminho not like new.empresa_id || '/obras/' || new.obra_id || '/%' then
      raise exception 'Caminho do arquivo inválido' using errcode = '23514';
    end if;
  elsif new.caminho is distinct from old.caminho or new.entidade is distinct from old.entidade
     or new.entidade_id is distinct from old.entidade_id or new.obra_id is distinct from old.obra_id
     or new.sha256 is distinct from old.sha256 or new.tamanho is distinct from old.tamanho or new.marcado is distinct from old.marcado then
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
  elsif new.entidade = 'os' then
    select * into v_os from public.ordens_servico o where o.id = new.entidade_id;
    if v_os.id is null or v_os.obra_id <> new.obra_id then
      raise exception 'OS do arquivo não encontrada nesta obra' using errcode = '23503';
    end if;
    if v_os.status not in ('aberta','em_execucao','pausada') then
      raise exception 'OS encerrada: fotos não podem ser alteradas' using errcode = '42501';
    end if;
    if not public.fn_tem_permissao(new.empresa_id, 'os', 'editar')
       or not (v_tipo = 'interno' or public.fn_executor_os(new.empresa_id, v_os.responsavel_id, v_os.equipe)) then
      raise exception 'Sem permissão para anexar fotos a esta OS' using errcode = '42501';
    end if;
  elsif new.entidade = 'atividade' then
    select * into v_at from public.atividades a where a.id = new.entidade_id;
    if v_at.id is null or v_at.obra_id <> new.obra_id then
      raise exception 'Atividade do arquivo não encontrada nesta obra' using errcode = '23503';
    end if;
    if v_at.status in ('concluida','cancelada') then
      raise exception 'Atividade concluída ou cancelada: fotos não podem ser alteradas' using errcode = '42501';
    end if;
    if not public.fn_tem_permissao(new.empresa_id, 'atividades', 'editar')
       or not (v_tipo = 'interno' or public.fn_executor_os(new.empresa_id, v_at.responsavel_id, v_at.equipe)) then
      raise exception 'Sem permissão para anexar fotos a esta atividade' using errcode = '42501';
    end if;
  elsif new.entidade = 'ocorrencia' then
    select * into v_oc from public.ocorrencias o where o.id = new.entidade_id;
    if v_oc.id is null or v_oc.obra_id <> new.obra_id then
      raise exception 'Ocorrência do arquivo não encontrada nesta obra' using errcode = '23503';
    end if;
    if v_oc.status in ('encerrada','cancelada') then
      raise exception 'Ocorrência encerrada: fotos não podem ser alteradas' using errcode = '42501';
    end if;
    if not (public.fn_tem_permissao(new.empresa_id, 'ocorrencias', 'editar')
            or (public.fn_tem_permissao(new.empresa_id, 'ocorrencias', 'criar') and v_oc.criado_por = auth.uid())) then
      raise exception 'Sem permissão para anexar fotos a esta ocorrência' using errcode = '42501';
    end if;
  elsif new.entidade = 'documento' then
    if new.tipo <> 'documento' then
      raise exception 'Arquivo de documento deve ser do tipo documento' using errcode = '23514';
    end if;
    if tg_op = 'INSERT' and not public.fn_tem_permissao(new.empresa_id, 'documentos', 'criar') then
      raise exception 'Sem permissão para enviar documentos' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and not public.fn_tem_permissao(new.empresa_id, 'documentos', 'editar') then
      raise exception 'Sem permissão para alterar documentos' using errcode = '42501';
    end if;
  else -- 'obra': galeria geral
    if not public.fn_tem_permissao(new.empresa_id, 'galeria', case when tg_op = 'INSERT' then 'criar' else 'editar' end)
       and not (tg_op = 'UPDATE' and old.criado_por = auth.uid()) then
      raise exception 'Sem permissão para enviar fotos à galeria' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- Arquivamento de arquivos: módulo conforme a entidade (o autor pode retirar a própria foto)
create or replace function public.tg_arquivos_arquivamento()
returns trigger language plpgsql as $$
declare v_modulo text := case new.entidade when 'rdo' then 'rdo' when 'os' then 'os' when 'atividade' then 'atividades'
                          when 'ocorrencia' then 'ocorrencias' when 'documento' then 'documentos' else 'galeria' end;
begin
  if new.arquivado_em is distinct from old.arquivado_em then
    if auth.uid() is not null and not public.fn_tem_permissao(new.empresa_id, v_modulo, 'arquivar')
       and not (new.entidade in ('rdo','os','atividade','ocorrencia') and public.fn_tem_permissao(new.empresa_id, v_modulo, 'editar'))
       and old.criado_por is distinct from auth.uid() then
      raise exception 'Sem permissão para retirar este arquivo' using errcode = '42501';
    end if;
    if new.arquivado_em is not null then
      if coalesce(length(trim(new.motivo_arquivamento)),0) < 5 then
        raise exception 'Informe a justificativa (mínimo 5 caracteres)' using errcode = '23514';
      end if;
      new.arquivado_em := now(); new.arquivado_por := auth.uid();
    else
      new.arquivado_por := null; new.motivo_arquivamento := null;
    end if;
  end if;
  return new;
end $$;
drop trigger c_arquivamento on public.arquivos;
create trigger c_arquivamento before update on public.arquivos for each row execute function public.tg_arquivos_arquivamento();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.atividades enable row level security;
alter table public.ocorrencias enable row level security;
alter table public.documentos enable row level security;

create policy at_sel on public.atividades for select to authenticated
  using (public.fn_pode_ver_atividade(empresa_id, obra_id, responsavel_id, equipe));
create policy at_ins on public.atividades for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'atividades', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy at_upd on public.atividades for update to authenticated
  using (public.fn_pode_ver_atividade(empresa_id, obra_id, responsavel_id, equipe))
  with check (public.fn_pode_ver_obra_id(obra_id));

create policy oc_sel on public.ocorrencias for select to authenticated
  using (public.fn_pode_ver_ocorrencia(empresa_id, obra_id, visivel_cliente, status));
create policy oc_ins on public.ocorrencias for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'ocorrencias', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy oc_upd on public.ocorrencias for update to authenticated
  using (public.fn_pode_ver_ocorrencia(empresa_id, obra_id, visivel_cliente, status))
  with check (public.fn_pode_ver_obra_id(obra_id));

create policy doc_sel on public.documentos for select to authenticated
  using (public.fn_pode_ver_documento(empresa_id, obra_id, visivel_cliente));
create policy doc_ins on public.documentos for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'documentos', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy doc_upd on public.documentos for update to authenticated
  using (public.fn_pode_ver_documento(empresa_id, obra_id, visivel_cliente))
  with check (public.fn_pode_ver_obra_id(obra_id));

-- Arquivos visíveis conforme o registro de origem
drop policy arq_sel on public.arquivos;
create policy arq_sel on public.arquivos for select to authenticated
  using (public.fn_pode_ver_obra_id(obra_id)
         and case entidade
               when 'rdo' then exists (select 1 from public.rdos r where r.id = entidade_id)
               when 'os' then exists (select 1 from public.ordens_servico o where o.id = entidade_id)
               when 'atividade' then exists (select 1 from public.atividades a where a.id = entidade_id)
               when 'ocorrencia' then exists (select 1 from public.ocorrencias o where o.id = entidade_id)
               when 'documento' then exists (select 1 from public.documentos d where d.arquivo_id = arquivos.id)
                                     or (criado_por = auth.uid() and public.fn_tem_permissao(empresa_id, 'documentos', 'criar'))
               else public.fn_tem_permissao(empresa_id, 'galeria', 'ver') end);

-- Storage: leitura segue a tabela arquivos; envio para quem pode anexar em algum módulo
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then return; end if;
  -- documentos (PDF, DWG, planilhas…) e vídeos: até 50 MB, qualquer tipo (bucket privado;
  -- o limite por tipo é aplicado pelo app e pela tabela arquivos)
  update storage.buckets set file_size_limit = 52428800, allowed_mime_types = null where id = 'empresa';
  execute 'drop policy if exists empresa_obras_ins on storage.objects';
  execute $p$create policy empresa_obras_ins on storage.objects for insert to authenticated
    with check (bucket_id = 'empresa' and (storage.foldername(name))[2] = 'obras'
      and public.fn_pode_ver_obra_id(((storage.foldername(name))[3])::uuid)
      and public.fn_tipo_perfil(((storage.foldername(name))[1])::uuid) is distinct from 'cliente'
      and (public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'rdo', 'criar')
           or public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'rdo', 'editar')
           or public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'os', 'editar')
           or public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'atividades', 'editar')
           or public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'ocorrencias', 'criar')
           or public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'documentos', 'criar')
           or public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'galeria', 'criar')))$p$;
end $$;

grant select, insert, update on public.atividades, public.ocorrencias, public.documentos to authenticated;
grant execute on function public.fn_pode_ver_atividade(uuid, uuid, uuid, uuid[]) to authenticated;
grant execute on function public.fn_pode_ver_ocorrencia(uuid, uuid, boolean, text) to authenticated;
grant execute on function public.fn_pode_ver_documento(uuid, uuid, boolean) to authenticated;
