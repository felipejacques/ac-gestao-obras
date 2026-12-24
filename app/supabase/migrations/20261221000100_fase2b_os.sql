-- =============================================================================
-- FASE 2B — Ordens de serviço (OS) com execução em campo
--
-- * Numeração sequencial por obra (OS nº 1, 2, 3…).
-- * Execução: iniciar → pausar (com motivo) → retomar → finalizar. Cada passo
--   fica registrado no histórico de execução pelo servidor, com o horário do
--   aparelho (trabalho offline) e o horário em que chegou ao servidor.
-- * Finalizar exige o relato do que foi feito; checklist incompleto exige pendências.
-- * Aprovação exige ao menos uma assinatura. Reabrir e cancelar exigem motivo.
-- * Colaborador vê só as OS em que é responsável ou está na equipe;
--   cliente vê só OS finalizadas/aprovadas.
-- * Sem DELETE: OS abertas ou canceladas podem ser arquivadas com justificativa.
-- =============================================================================

create table public.ordens_servico (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete cascade,
  obra_id             uuid not null references public.obras(id),
  numero              int,
  titulo              text not null check (length(trim(titulo)) between 3 and 200),
  descricao           text check (length(descricao) <= 10000),
  tipo                text not null default 'execucao' check (tipo in ('execucao','manutencao','inspecao','instalacao','reparo','outro')),
  prioridade          text not null default 'media' check (prioridade in ('baixa','media','alta','urgente')),
  responsavel_id      uuid references public.membros(id),
  equipe              uuid[] not null default '{}',
  data_prevista       date,
  prazo               date,
  local               text check (length(local) <= 200),
  status              text not null default 'aberta' check (status in ('aberta','em_execucao','pausada','finalizada','aprovada','cancelada')),
  motivo_status       text,
  checklist           jsonb not null default '[]'::jsonb,
  materiais           jsonb not null default '[]'::jsonb,
  relato_execucao     text check (length(relato_execucao) <= 10000),
  pendencias          text check (length(pendencias) <= 5000),
  -- preenchido pelo aparelho junto com a mudança de status; o servidor consome e limpa
  evento_dispositivo  jsonb,
  execucao            jsonb not null default '[]'::jsonb,
  tempo_execucao_min  int not null default 0,
  iniciado_em         timestamptz,
  finalizado_em       timestamptz,
  aprovado_em         timestamptz,
  aprovado_por        uuid,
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
  check (prazo is null or data_prevista is null or prazo >= data_prevista),
  check (jsonb_typeof(checklist) = 'array' and jsonb_array_length(checklist) <= 100),
  check (jsonb_typeof(materiais) = 'array' and jsonb_array_length(materiais) <= 200),
  check (jsonb_typeof(execucao) = 'array')
);
create index on public.ordens_servico (empresa_id, obra_id, status);
create index on public.ordens_servico (responsavel_id);

-- Conteúdo assinável da OS (base do hash das assinaturas)
create or replace function public.fn_os_conteudo(o public.ordens_servico)
returns jsonb language sql immutable as $$
  select jsonb_build_object('id', o.id, 'obra_id', o.obra_id, 'numero', o.numero, 'titulo', o.titulo, 'descricao', o.descricao,
    'tipo', o.tipo, 'local', o.local, 'checklist', o.checklist, 'materiais', o.materiais, 'relato_execucao', o.relato_execucao,
    'pendencias', o.pendencias, 'execucao', o.execucao, 'tempo_execucao_min', o.tempo_execucao_min,
    'iniciado_em', o.iniciado_em, 'finalizado_em', o.finalizado_em)
$$;

-- É executor (responsável ou membro da equipe)?
create or replace function public.fn_executor_os(p_empresa uuid, p_resp uuid, p_equipe uuid[])
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.fn_membro_id(p_empresa) = p_resp or public.fn_membro_id(p_empresa) = any(p_equipe), false)
$$;

create or replace function public.fn_pode_ver_os(p_empresa uuid, p_obra uuid, p_status text, p_resp uuid, p_equipe uuid[])
returns boolean language sql stable security definer set search_path = '' as $$
  select public.fn_tem_permissao(p_empresa, 'os', 'ver')
     and public.fn_pode_ver_obra_id(p_obra)
     and case public.fn_tipo_perfil(p_empresa)
           when 'cliente' then p_status in ('finalizada','aprovada')
           when 'colaborador' then public.fn_executor_os(p_empresa, p_resp, p_equipe)
           else true end
$$;

create or replace function public.fn_os_validar(o public.ordens_servico)
returns void language plpgsql immutable as $$
declare it jsonb;
begin
  for it in select * from jsonb_array_elements(o.checklist) loop
    if jsonb_typeof(it) <> 'object' or coalesce(trim(it->>'item'),'') = '' then
      raise exception 'Checklist: informe a descrição de todos os itens' using errcode = '23514'; end if;
  end loop;
  for it in select * from jsonb_array_elements(o.materiais) loop
    if jsonb_typeof(it) <> 'object' or coalesce(trim(it->>'descricao'),'') = '' then
      raise exception 'Materiais: informe a descrição em todas as linhas' using errcode = '23514'; end if;
    if coalesce((it->>'quantidade')::numeric, -1) < 0 then
      raise exception 'Materiais: quantidade inválida' using errcode = '23514'; end if;
  end loop;
end $$;

create or replace function public.tg_os_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_tipo text; v_interno boolean; v_editar boolean; v_exec boolean; v_aprovar boolean; v_cancelar boolean;
  v_de text; v_para text; v_ok boolean; v_ev jsonb; v_quando timestamptz; v_evento text; v_ini timestamptz;
  v_plan_mudou boolean; v_exec_mudou boolean; v_pendente int;
begin
  perform public.fn_os_validar(new);
  if current_setting('app.provisionamento', true) = 'on' then return new; end if;

  v_tipo := public.fn_tipo_perfil(new.empresa_id);
  v_interno := v_tipo = 'interno';
  v_editar := public.fn_tem_permissao(new.empresa_id, 'os', 'editar');
  v_aprovar := public.fn_tem_permissao(new.empresa_id, 'os', 'aprovar') and v_tipo is distinct from 'cliente';
  v_cancelar := public.fn_tem_permissao(new.empresa_id, 'os', 'cancelar') and v_tipo is distinct from 'cliente';
  v_exec := v_tipo is distinct from 'cliente' and (
              (v_editar and v_interno) or (v_editar and public.fn_executor_os(new.empresa_id, coalesce(old.responsavel_id, new.responsavel_id), coalesce(old.equipe, new.equipe))));

  if new.responsavel_id is not null and not exists (select 1 from public.membros m where m.id = new.responsavel_id and m.empresa_id = new.empresa_id) then
    raise exception 'Responsável não pertence à empresa' using errcode = '23503';
  end if;
  if exists (select 1 from unnest(new.equipe) e where not exists (select 1 from public.membros m where m.id = e and m.empresa_id = new.empresa_id)) then
    raise exception 'Membro da equipe não pertence à empresa' using errcode = '23503';
  end if;

  if tg_op = 'INSERT' then
    if v_tipo is distinct from 'interno' then
      raise exception 'Somente usuários internos abrem ordens de serviço' using errcode = '42501';
    end if;
    if not exists (select 1 from public.obras o where o.id = new.obra_id and o.empresa_id = new.empresa_id) then
      raise exception 'Obra não pertence à empresa' using errcode = '23503';
    end if;
    if exists (select 1 from public.obras o where o.id = new.obra_id and o.arquivado_em is not null) then
      raise exception 'Não é possível abrir OS em obra arquivada' using errcode = '23514';
    end if;
    if new.status <> 'aberta' then
      raise exception 'Uma OS nova começa como aberta' using errcode = '23514';
    end if;
    new.numero := public.fn_proximo_numero_obra(new.empresa_id, new.obra_id, 'os');
    new.execucao := '[]'; new.tempo_execucao_min := 0; new.iniciado_em := null; new.finalizado_em := null;
    new.aprovado_em := null; new.aprovado_por := null; new.motivo_status := null; new.evento_dispositivo := null;
    new.relato_execucao := null; new.pendencias := null;
    new.status_alterado_em := now(); new.status_alterado_por := auth.uid();
    new.arquivado_em := null; new.arquivado_por := null;
    return new;
  end if;

  -- UPDATE -------------------------------------------------------------------
  if new.obra_id is distinct from old.obra_id or new.numero is distinct from old.numero
     or new.execucao is distinct from old.execucao or new.tempo_execucao_min is distinct from old.tempo_execucao_min
     or new.iniciado_em is distinct from old.iniciado_em or new.finalizado_em is distinct from old.finalizado_em
     or new.aprovado_em is distinct from old.aprovado_em or new.aprovado_por is distinct from old.aprovado_por then
    raise exception 'Campos de controle da OS não podem ser alterados' using errcode = '42501';
  end if;

  v_plan_mudou := (new.titulo, new.descricao, new.tipo, new.prioridade, new.responsavel_id, new.equipe, new.data_prevista, new.prazo, new.local)
                  is distinct from (old.titulo, old.descricao, old.tipo, old.prioridade, old.responsavel_id, old.equipe, old.data_prevista, old.prazo, old.local)
                  or (select coalesce(jsonb_agg(jsonb_build_object('id', e->>'id', 'item', e->>'item')), '[]') from jsonb_array_elements(new.checklist) e)
                     is distinct from (select coalesce(jsonb_agg(jsonb_build_object('id', e->>'id', 'item', e->>'item')), '[]') from jsonb_array_elements(old.checklist) e);
  v_exec_mudou := (new.checklist, new.materiais, new.relato_execucao, new.pendencias)
                  is distinct from (old.checklist, old.materiais, old.relato_execucao, old.pendencias);

  if v_plan_mudou then
    if not (v_editar and v_interno) then
      raise exception 'Sem permissão para alterar o planejamento da OS' using errcode = '42501';
    end if;
    if old.status not in ('aberta','em_execucao','pausada') then
      raise exception 'OS finalizada, aprovada ou cancelada não pode ser alterada' using errcode = '42501';
    end if;
  end if;
  if v_exec_mudou and not v_plan_mudou then
    if not v_exec then
      raise exception 'Somente o responsável, a equipe ou quem gerencia a OS registra a execução' using errcode = '42501';
    end if;
    if old.status not in ('em_execucao','pausada') and not (old.status = 'aberta' and v_editar and v_interno
         and new.relato_execucao is not distinct from old.relato_execucao and new.pendencias is not distinct from old.pendencias) then
      raise exception 'A execução só pode ser registrada com a OS em execução ou pausada' using errcode = '42501';
    end if;
  end if;

  if new.arquivado_em is distinct from old.arquivado_em and old.status not in ('aberta','cancelada') then
    raise exception 'Somente OS aberta ou cancelada pode ser arquivada' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    v_de := old.status; v_para := new.status;
    v_ok := case
      when v_de = 'aberta' and v_para = 'em_execucao' then v_exec
      when v_de = 'em_execucao' and v_para = 'pausada' then v_exec
      when v_de = 'pausada' and v_para = 'em_execucao' then v_exec
      when v_de = 'em_execucao' and v_para = 'finalizada' then v_exec
      when v_de = 'finalizada' and v_para = 'aprovada' then v_aprovar
      when v_de = 'finalizada' and v_para = 'em_execucao' then v_aprovar
      when v_de in ('aberta','pausada') and v_para = 'cancelada' then v_cancelar
      else null end;
    if v_ok is null then
      raise exception 'Mudança de status não permitida: % → %', v_de, v_para using errcode = '23514';
    end if;
    if not v_ok then
      raise exception 'Sem permissão para mudar a OS de % para %', v_de, v_para using errcode = '42501';
    end if;
    if v_para in ('pausada','cancelada') or (v_de = 'finalizada' and v_para = 'em_execucao') then
      if coalesce(length(trim(new.motivo_status)),0) < 5 then
        raise exception 'Informe o motivo (mínimo 5 caracteres)' using errcode = '23514';
      end if;
    elsif new.motivo_status is not distinct from old.motivo_status then
      new.motivo_status := null;
    end if;
    if v_para = 'finalizada' then
      if coalesce(length(trim(new.relato_execucao)),0) < 5 then
        raise exception 'Para finalizar, descreva o que foi executado' using errcode = '23514';
      end if;
      select count(*) into v_pendente from jsonb_array_elements(new.checklist) e where coalesce((e->>'feito')::boolean, false) = false;
      if v_pendente > 0 and coalesce(length(trim(new.pendencias)),0) < 5 then
        raise exception 'Há % item(ns) do checklist sem conclusão: registre as pendências para finalizar', v_pendente using errcode = '23514';
      end if;
    end if;
    if v_para = 'aprovada' and not exists (select 1 from public.assinaturas a where a.entidade = 'os' and a.entidade_id = old.id) then
      raise exception 'A OS precisa de pelo menos uma assinatura para ser aprovada' using errcode = '23514';
    end if;

    -- registro do evento de execução (horário do aparelho quando plausível)
    v_evento := case
      when v_de = 'aberta' and v_para = 'em_execucao' then 'iniciar'
      when v_para = 'pausada' then 'pausar'
      when v_de = 'pausada' and v_para = 'em_execucao' then 'retomar'
      when v_para = 'finalizada' then 'finalizar'
      when v_de = 'finalizada' and v_para = 'em_execucao' then 'reabrir'
      when v_para = 'aprovada' then 'aprovar'
      else 'cancelar' end;
    begin
      v_quando := (new.evento_dispositivo->>'em')::timestamptz;
    exception when others then v_quando := null; end;
    -- não aceita horário no futuro nem anterior ao último evento ou à abertura da OS
    if v_quando is null or v_quando > now() + interval '5 minutes' or v_quando < old.criado_em - interval '1 day' then
      v_quando := now();
    end if;
    select max((e->>'em')::timestamptz) into v_ini from jsonb_array_elements(old.execucao) e;
    if v_ini is not null and v_quando < v_ini then v_quando := v_ini; end if;

    v_ev := jsonb_build_object('evento', v_evento, 'em', v_quando, 'registrado_em', now(), 'por', auth.uid(), 'membro', public.fn_membro_id(new.empresa_id),
      'motivo', case when v_evento in ('pausar','cancelar','reabrir') then trim(new.motivo_status) end,
      'latitude', case when jsonb_typeof(new.evento_dispositivo->'latitude') = 'number' and abs((new.evento_dispositivo->>'latitude')::numeric) <= 90 then round((new.evento_dispositivo->>'latitude')::numeric, 6) end,
      'longitude', case when jsonb_typeof(new.evento_dispositivo->'longitude') = 'number' and abs((new.evento_dispositivo->>'longitude')::numeric) <= 180 then round((new.evento_dispositivo->>'longitude')::numeric, 6) end);
    new.execucao := old.execucao || jsonb_strip_nulls(v_ev);

    -- tempo trabalhado: soma dos intervalos em execução
    if v_de = 'em_execucao' then
      select (e->>'em')::timestamptz into v_ini from jsonb_array_elements(old.execucao) with ordinality x(e, n)
        where e->>'evento' in ('iniciar','retomar','reabrir') order by n desc limit 1;
      if v_ini is not null then
        new.tempo_execucao_min := old.tempo_execucao_min + greatest(0, floor(extract(epoch from (v_quando - v_ini)) / 60))::int;
      end if;
    end if;
    if v_evento = 'iniciar' then new.iniciado_em := v_quando; end if;
    if v_evento = 'finalizar' then new.finalizado_em := v_quando; end if;
    if v_evento = 'reabrir' then new.finalizado_em := null; end if;
    if v_para = 'aprovada' then new.aprovado_em := now(); new.aprovado_por := auth.uid(); end if;
    new.status_alterado_em := now(); new.status_alterado_por := auth.uid();
  elsif new.motivo_status is distinct from old.motivo_status then
    raise exception 'O motivo só pode ser informado junto com a mudança de status' using errcode = '23514';
  end if;
  new.evento_dispositivo := null;
  return new;
end $$;

create trigger a_carimbo before insert or update on public.ordens_servico for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.ordens_servico for each row execute function public.tg_os_regras();
create trigger c_arquivamento before update on public.ordens_servico for each row execute function public.tg_arquivamento('os');
create trigger z_auditoria after insert or update or delete on public.ordens_servico for each row execute function public.tg_auditoria();

-- -----------------------------------------------------------------------------
-- Arquivos: fotos da OS durante a execução
-- -----------------------------------------------------------------------------
create or replace function public.tg_arquivos_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_rdo public.rdos; v_os public.ordens_servico;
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
  elsif new.entidade = 'os' then
    select * into v_os from public.ordens_servico o where o.id = new.entidade_id;
    if v_os.id is null or v_os.obra_id <> new.obra_id then
      raise exception 'OS do arquivo não encontrada nesta obra' using errcode = '23503';
    end if;
    if v_os.status not in ('aberta','em_execucao','pausada') then
      raise exception 'OS encerrada: fotos não podem ser alteradas' using errcode = '42501';
    end if;
    if not public.fn_tem_permissao(new.empresa_id, 'os', 'editar')
       or not (public.fn_tipo_perfil(new.empresa_id) = 'interno' or public.fn_executor_os(new.empresa_id, v_os.responsavel_id, v_os.equipe)) then
      raise exception 'Sem permissão para anexar fotos a esta OS' using errcode = '42501';
    end if;
  elsif not public.fn_tem_permissao(new.empresa_id, 'galeria', case when tg_op = 'INSERT' then 'criar' else 'editar' end)
        and not (tg_op = 'UPDATE' and old.criado_por = auth.uid()) then
    raise exception 'Sem permissão para enviar arquivos' using errcode = '42501';
  end if;
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Assinaturas: agora também de OS finalizada
-- -----------------------------------------------------------------------------
create or replace function public.tg_assinaturas_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_rdo public.rdos; v_os public.ordens_servico; v_cab json;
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
    select * into v_os from public.ordens_servico o where o.id = new.entidade_id;
    if v_os.id is null or v_os.empresa_id <> new.empresa_id or v_os.obra_id <> new.obra_id then
      raise exception 'OS não encontrada' using errcode = '23503';
    end if;
    if not public.fn_pode_ver_os(v_os.empresa_id, v_os.obra_id, v_os.status, v_os.responsavel_id, v_os.equipe) then
      raise exception 'Sem acesso a esta OS' using errcode = '42501';
    end if;
    if v_os.status <> 'finalizada' then
      raise exception 'Somente OS finalizada pode ser assinada' using errcode = '23514';
    end if;
    if (select count(*) from public.assinaturas a where a.entidade = 'os' and a.entidade_id = v_os.id) >= 6 then
      raise exception 'A OS já possui o máximo de 6 assinaturas' using errcode = '23514';
    end if;
    new.hash_conteudo := encode(sha256(convert_to(public.fn_os_conteudo(v_os)::text, 'UTF8')), 'hex');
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

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.ordens_servico enable row level security;

create policy os_sel on public.ordens_servico for select to authenticated
  using (public.fn_pode_ver_os(empresa_id, obra_id, status, responsavel_id, equipe));
create policy os_ins on public.ordens_servico for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'os', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy os_upd on public.ordens_servico for update to authenticated
  using (public.fn_pode_ver_os(empresa_id, obra_id, status, responsavel_id, equipe))
  with check (public.fn_pode_ver_obra_id(obra_id));

drop policy arq_sel on public.arquivos;
create policy arq_sel on public.arquivos for select to authenticated
  using (public.fn_pode_ver_obra_id(obra_id)
         and case entidade
               when 'rdo' then exists (select 1 from public.rdos r where r.id = entidade_id)
               when 'os' then exists (select 1 from public.ordens_servico o where o.id = entidade_id)
               else public.fn_tem_permissao(empresa_id, 'galeria', 'ver') end);

drop policy ass_sel on public.assinaturas;
create policy ass_sel on public.assinaturas for select to authenticated
  using (case entidade
           when 'rdo' then exists (select 1 from public.rdos r where r.id = entidade_id)
           when 'os' then exists (select 1 from public.ordens_servico o where o.id = entidade_id)
           else false end);

-- Storage: executores de OS também enviam fotos da obra
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then return; end if;
  execute 'drop policy if exists empresa_obras_ins on storage.objects';
  execute $p$create policy empresa_obras_ins on storage.objects for insert to authenticated
    with check (bucket_id = 'empresa' and (storage.foldername(name))[2] = 'obras'
      and public.fn_pode_ver_obra_id(((storage.foldername(name))[3])::uuid)
      and public.fn_tipo_perfil(((storage.foldername(name))[1])::uuid) is distinct from 'cliente'
      and (public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'rdo', 'criar')
           or public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'rdo', 'editar')
           or public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'os', 'editar')
           or public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'galeria', 'criar')))$p$;
end $$;

grant select, insert, update on public.ordens_servico to authenticated;
grant execute on function public.fn_pode_ver_os(uuid, uuid, text, uuid, uuid[]) to authenticated;
grant execute on function public.fn_executor_os(uuid, uuid, uuid[]) to authenticated;
