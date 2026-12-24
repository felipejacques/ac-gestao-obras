-- =============================================================================
-- FASE 4B — Segurança do trabalho e controle de qualidade
--
-- * DDS (diálogo diário de segurança) com participantes; realizado = imutável.
-- * APR (análise preliminar de risco): etapas × perigos × medidas; aprovação
--   por quem tem "aprovar" em segurança e não é o autor (exceto administrador).
-- * PT (permissão de trabalho) para atividades críticas (NR-35, NR-10, NR-33…):
--   só é liberada com todos os itens do checklist conferidos, APR aprovada
--   (quando vinculada) e janela de no máximo 24 h.
-- * Entrega de EPI (ficha NR-6): registro imutável; só a devolução é anotada.
-- * Inspeção de qualidade (FVS): itens conforme / não conforme / não se aplica;
--   ao concluir, cada item não conforme abre uma ocorrência do tipo
--   "não conformidade" (tratativa, causa e ação corretiva no módulo Ocorrências).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tabelas
-- -----------------------------------------------------------------------------
create table public.dds (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id uuid not null references public.obras(id),
  numero int,
  data date not null,
  tema text not null check (length(trim(tema)) between 3 and 200),
  conteudo text check (length(conteudo) <= 10000),
  ministrante text not null check (length(trim(ministrante)) between 3 and 120),
  duracao_min int check (duracao_min between 1 and 240),
  participantes jsonb not null default '[]'::jsonb check (jsonb_typeof(participantes) = 'array' and jsonb_array_length(participantes) <= 300),
  status text not null default 'rascunho' check (status in ('rascunho','realizado','cancelado')),
  motivo_status text,
  historico jsonb not null default '[]'::jsonb,
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1
);
create index dds_obra_idx on public.dds (obra_id, data);
create index dds_empresa_idx on public.dds (empresa_id);

create table public.aprs (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id uuid not null references public.obras(id),
  numero int,
  atividade text not null check (length(trim(atividade)) between 3 and 200),
  local text check (length(local) <= 200),
  data date not null,
  validade_ate date,
  riscos jsonb not null default '[]'::jsonb check (jsonb_typeof(riscos) = 'array' and jsonb_array_length(riscos) <= 100),
  epis jsonb not null default '[]'::jsonb check (jsonb_typeof(epis) = 'array' and jsonb_array_length(epis) <= 50),
  equipe text check (length(equipe) <= 2000),
  status text not null default 'rascunho' check (status in ('rascunho','aprovada','encerrada','cancelada')),
  motivo_status text, aprovada_por uuid, aprovada_em timestamptz,
  historico jsonb not null default '[]'::jsonb,
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1,
  check (validade_ate is null or validade_ate >= data)
);
create index aprs_obra_idx on public.aprs (obra_id);
create index aprs_empresa_idx on public.aprs (empresa_id);

create table public.permissoes_trabalho (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id uuid not null references public.obras(id),
  numero int,
  tipo text not null check (tipo in ('altura','quente','confinado','eletricidade','escavacao','icamento','outro')),
  atividade text not null check (length(trim(atividade)) between 3 and 200),
  local text not null check (length(trim(local)) between 2 and 200),
  inicio timestamptz not null,
  fim timestamptz not null,
  apr_id uuid references public.aprs(id),
  executantes jsonb not null default '[]'::jsonb check (jsonb_typeof(executantes) = 'array' and jsonb_array_length(executantes) <= 50),
  checklist jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array' and jsonb_array_length(checklist) <= 60),
  status text not null default 'solicitada' check (status in ('solicitada','liberada','encerrada','cancelada')),
  motivo_status text, liberada_por uuid, liberada_em timestamptz, encerrada_em timestamptz,
  observacoes text check (length(observacoes) <= 2000),
  historico jsonb not null default '[]'::jsonb,
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1,
  check (fim > inicio and fim - inicio <= interval '24 hours')
);
create index pt_obra_idx on public.permissoes_trabalho (obra_id);
create index pt_empresa_idx on public.permissoes_trabalho (empresa_id);

create table public.epi_entregas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id uuid not null references public.obras(id),
  colaborador_id uuid not null references public.colaboradores(id),
  epi text not null check (length(trim(epi)) between 2 and 120),
  ca text check (ca ~ '^[0-9]{3,6}$'),
  quantidade int not null default 1 check (quantidade between 1 and 100),
  data_entrega date not null,
  troca_prevista date,
  motivo text not null default 'primeira' check (motivo in ('primeira','troca','perda','dano','outro')),
  observacao text check (length(observacao) <= 500),
  devolvido_em date,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1,
  check (troca_prevista is null or troca_prevista >= data_entrega),
  check (devolvido_em is null or devolvido_em >= data_entrega)
);
create index epi_colab_idx on public.epi_entregas (colaborador_id);
create index epi_empresa_idx on public.epi_entregas (empresa_id);

create table public.inspecoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id uuid not null references public.obras(id),
  numero int,
  servico text not null check (length(trim(servico)) between 3 and 200),
  local text check (length(local) <= 200),
  data date not null,
  itens jsonb not null default '[]'::jsonb check (jsonb_typeof(itens) = 'array' and jsonb_array_length(itens) <= 100),
  inspecao_origem_id uuid references public.inspecoes(id),
  status text not null default 'em_andamento' check (status in ('em_andamento','concluida','cancelada')),
  resultado text check (resultado in ('aprovada','reprovada')),
  motivo_status text, concluida_por uuid, concluida_em timestamptz,
  observacoes text check (length(observacoes) <= 2000),
  historico jsonb not null default '[]'::jsonb,
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1
);
create index inspecoes_obra_idx on public.inspecoes (obra_id);
create index inspecoes_empresa_idx on public.inspecoes (empresa_id);

alter table public.ocorrencias add column inspecao_id uuid references public.inspecoes(id);
create unique index ocorrencias_nc_unica on public.ocorrencias (inspecao_id, titulo) where inspecao_id is not null;

-- -----------------------------------------------------------------------------
-- Funções auxiliares
-- -----------------------------------------------------------------------------
create or replace function public.fn_eh_admin(p_empresa uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.administrador from public.membros m join public.perfis p on p.id = m.perfil_id
                    where m.empresa_id = p_empresa and m.user_id = auth.uid() and m.ativo limit 1), false)
$$;

-- regra comum: só interno com a permissão; campos de controle fixos; histórico de status
create or replace function public.fn_seg_basico(p_emp uuid, p_modulo text, p_op text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_tipo text := public.fn_tipo_perfil(p_emp);
begin
  if v_tipo = 'cliente' then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_op = 'INSERT' and not public.fn_tem_permissao(p_emp, p_modulo, 'criar') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return v_tipo;
end $$;

-- -----------------------------------------------------------------------------
-- Regras
-- -----------------------------------------------------------------------------
create or replace function public.tg_dds_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.numero is null then new.numero := public.fn_proximo_numero_obra(new.empresa_id, new.obra_id, 'dds'); end if;
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  perform public.fn_seg_basico(new.empresa_id, 'seguranca', tg_op);
  if new.data > public.fn_hoje_br() + 30 then raise exception 'Data muito distante' using errcode = '23514'; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'rascunho' and new.status <> 'realizado' then raise exception 'DDS nasce como rascunho ou realizado' using errcode = '23514'; end if;
    new.historico := jsonb_build_array(jsonb_build_object('de', null, 'para', new.status, 'em', now(), 'por', auth.uid()));
  else
    if (new.obra_id, new.numero) is distinct from (old.obra_id, old.numero) then raise exception 'Campos de controle não podem ser alterados' using errcode = '42501'; end if;
    if old.status <> 'rascunho' and new.arquivado_em is not distinct from old.arquivado_em then raise exception 'DDS realizado ou cancelado não pode ser alterado' using errcode = '42501'; end if;
    if not (public.fn_tem_permissao(new.empresa_id, 'seguranca', 'editar') or old.criado_por = auth.uid()) then raise exception 'Sem permissão' using errcode = '42501'; end if;
    if new.status <> old.status then
      if new.status = 'cancelado' and coalesce(length(trim(new.motivo_status)), 0) < 5 then raise exception 'Informe o motivo' using errcode = '23514'; end if;
      new.historico := old.historico || jsonb_build_object('de', old.status, 'para', new.status, 'em', now(), 'por', auth.uid(), 'motivo', new.motivo_status);
    end if;
  end if;
  if new.status = 'realizado' then
    if jsonb_array_length(new.participantes) = 0 then raise exception 'Registre ao menos um participante' using errcode = '23514'; end if;
    if new.data > public.fn_hoje_br() then raise exception 'DDS realizado não pode ter data futura' using errcode = '23514'; end if;
  end if;
  return new;
end $$;

create or replace function public.tg_aprs_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ok boolean;
begin
  if tg_op = 'INSERT' and new.numero is null then new.numero := public.fn_proximo_numero_obra(new.empresa_id, new.obra_id, 'apr'); end if;
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  perform public.fn_seg_basico(new.empresa_id, 'seguranca', tg_op);
  if tg_op = 'INSERT' then
    if new.status <> 'rascunho' then raise exception 'A APR nasce como rascunho' using errcode = '23514'; end if;
    new.aprovada_por := null; new.aprovada_em := null;
    new.historico := jsonb_build_array(jsonb_build_object('de', null, 'para', 'rascunho', 'em', now(), 'por', auth.uid()));
    return new;
  end if;
  if (new.obra_id, new.numero) is distinct from (old.obra_id, old.numero) then raise exception 'Campos de controle não podem ser alterados' using errcode = '42501'; end if;
  if new.status = old.status then
    if old.status <> 'rascunho' and new.arquivado_em is not distinct from old.arquivado_em then raise exception 'APR aprovada não pode ser alterada: cancele e crie uma revisão' using errcode = '42501'; end if;
    if not (public.fn_tem_permissao(new.empresa_id, 'seguranca', 'editar') or old.criado_por = auth.uid()) then raise exception 'Sem permissão' using errcode = '42501'; end if;
    new.aprovada_por := old.aprovada_por; new.aprovada_em := old.aprovada_em;
    return new;
  end if;
  v_ok := case
    when old.status = 'rascunho' and new.status = 'aprovada' then public.fn_tem_permissao(new.empresa_id, 'seguranca', 'aprovar') and (old.criado_por is distinct from auth.uid() or public.fn_eh_admin(new.empresa_id))
    when old.status = 'aprovada' and new.status = 'encerrada' then public.fn_tem_permissao(new.empresa_id, 'seguranca', 'editar')
    when old.status in ('rascunho','aprovada') and new.status = 'cancelada' then public.fn_tem_permissao(new.empresa_id, 'seguranca', 'editar') or public.fn_tem_permissao(new.empresa_id, 'seguranca', 'cancelar')
    else false end;
  if not v_ok then raise exception 'Mudança de situação não permitida: % → % (quem elabora a APR não a aprova)', old.status, new.status using errcode = '42501'; end if;
  if new.status = 'aprovada' then
    if jsonb_array_length(new.riscos) = 0 or exists (select 1 from jsonb_array_elements(new.riscos) r where coalesce(length(trim(r->>'perigo')), 0) < 2 or coalesce(length(trim(r->>'medidas')), 0) < 3) then
      raise exception 'Cada risco precisa de perigo e medida de controle' using errcode = '23514';
    end if;
    new.aprovada_por := auth.uid(); new.aprovada_em := now();
  end if;
  if new.status = 'cancelada' and coalesce(length(trim(new.motivo_status)), 0) < 5 then raise exception 'Informe o motivo' using errcode = '23514'; end if;
  new.historico := old.historico || jsonb_build_object('de', old.status, 'para', new.status, 'em', now(), 'por', auth.uid(), 'motivo', new.motivo_status);
  return new;
end $$;

create or replace function public.tg_pt_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ok boolean;
begin
  if tg_op = 'INSERT' and new.numero is null then new.numero := public.fn_proximo_numero_obra(new.empresa_id, new.obra_id, 'pt'); end if;
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  perform public.fn_seg_basico(new.empresa_id, 'seguranca', tg_op);
  if new.apr_id is not null and not exists (select 1 from public.aprs a where a.id = new.apr_id and a.obra_id = new.obra_id) then
    raise exception 'APR vinculada não pertence a esta obra' using errcode = '23503';
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'solicitada' then raise exception 'A PT nasce como solicitada' using errcode = '23514'; end if;
    new.liberada_por := null; new.liberada_em := null; new.encerrada_em := null;
    new.historico := jsonb_build_array(jsonb_build_object('de', null, 'para', 'solicitada', 'em', now(), 'por', auth.uid()));
    return new;
  end if;
  if (new.obra_id, new.numero) is distinct from (old.obra_id, old.numero) then raise exception 'Campos de controle não podem ser alterados' using errcode = '42501'; end if;
  if new.status = old.status then
    if old.status <> 'solicitada' and new.arquivado_em is not distinct from old.arquivado_em then raise exception 'PT liberada não pode ser alterada' using errcode = '42501'; end if;
    if not (public.fn_tem_permissao(new.empresa_id, 'seguranca', 'editar') or old.criado_por = auth.uid()) then raise exception 'Sem permissão' using errcode = '42501'; end if;
    return new;
  end if;
  v_ok := case
    when old.status = 'solicitada' and new.status = 'liberada' then public.fn_tem_permissao(new.empresa_id, 'seguranca', 'aprovar') and (old.criado_por is distinct from auth.uid() or public.fn_eh_admin(new.empresa_id))
    when old.status = 'liberada' and new.status = 'encerrada' then public.fn_tem_permissao(new.empresa_id, 'seguranca', 'criar')
    when old.status in ('solicitada','liberada') and new.status = 'cancelada' then public.fn_tem_permissao(new.empresa_id, 'seguranca', 'editar') or public.fn_tem_permissao(new.empresa_id, 'seguranca', 'cancelar') or old.criado_por = auth.uid()
    else false end;
  if not v_ok then raise exception 'Mudança de situação não permitida: % → % (quem solicita a PT não a libera)', old.status, new.status using errcode = '42501'; end if;
  if new.status = 'liberada' then
    if jsonb_array_length(new.checklist) = 0 or exists (select 1 from jsonb_array_elements(new.checklist) c where coalesce((c->>'ok')::boolean, false) is false) then
      raise exception 'Todos os itens do checklist precisam estar conferidos para liberar' using errcode = '23514';
    end if;
    if jsonb_array_length(new.executantes) = 0 then raise exception 'Informe os executantes' using errcode = '23514'; end if;
    if new.fim <= now() then raise exception 'A janela da PT já terminou' using errcode = '23514'; end if;
    if new.apr_id is not null and not exists (select 1 from public.aprs a where a.id = new.apr_id and a.status = 'aprovada') then raise exception 'A APR vinculada precisa estar aprovada' using errcode = '23514'; end if;
    new.liberada_por := auth.uid(); new.liberada_em := now();
  end if;
  if new.status = 'encerrada' then new.encerrada_em := now(); end if;
  if new.status = 'cancelada' and coalesce(length(trim(new.motivo_status)), 0) < 5 then raise exception 'Informe o motivo' using errcode = '23514'; end if;
  new.historico := old.historico || jsonb_build_object('de', old.status, 'para', new.status, 'em', now(), 'por', auth.uid(), 'motivo', new.motivo_status);
  return new;
end $$;

create or replace function public.tg_epi_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Somente usuários internos registram entrega de EPI' using errcode = '42501'; end if;
  if tg_op = 'INSERT' then
    if not public.fn_tem_permissao(new.empresa_id, 'seguranca', 'criar') then raise exception 'Sem permissão' using errcode = '42501'; end if;
    if not exists (select 1 from public.colaboradores c where c.id = new.colaborador_id and c.empresa_id = new.empresa_id) then raise exception 'Colaborador não pertence à empresa' using errcode = '23503'; end if;
    if new.data_entrega > public.fn_hoje_br() then raise exception 'Data de entrega futura' using errcode = '23514'; end if;
    if new.devolvido_em is not null then raise exception 'Entrega nasce sem devolução' using errcode = '23514'; end if;
    return new;
  end if;
  -- única alteração permitida: anotar a devolução uma vez
  if old.devolvido_em is not null or new.devolvido_em is null
     or (to_jsonb(new) - 'devolvido_em' - 'atualizado_em' - 'atualizado_por' - 'versao' - 'observacao') <> (to_jsonb(old) - 'devolvido_em' - 'atualizado_em' - 'atualizado_por' - 'versao' - 'observacao') then
    raise exception 'Entrega de EPI é imutável: só se registra a devolução' using errcode = '42501';
  end if;
  if new.devolvido_em > public.fn_hoje_br() then raise exception 'Data de devolução futura' using errcode = '23514'; end if;
  if not public.fn_tem_permissao(new.empresa_id, 'seguranca', 'criar') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return new;
end $$;

create or replace function public.tg_inspecoes_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_nc int;
begin
  if tg_op = 'INSERT' and new.numero is null then new.numero := public.fn_proximo_numero_obra(new.empresa_id, new.obra_id, 'fvs'); end if;
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  perform public.fn_seg_basico(new.empresa_id, 'qualidade', tg_op);
  if new.inspecao_origem_id is not null and not exists (select 1 from public.inspecoes i where i.id = new.inspecao_origem_id and i.obra_id = new.obra_id) then
    raise exception 'Inspeção de origem não pertence a esta obra' using errcode = '23503';
  end if;
  if exists (select 1 from jsonb_array_elements(new.itens) i where coalesce(length(trim(i->>'criterio')), 0) < 3
             or (i->>'resultado') is not null and (i->>'resultado') not in ('conforme','nao_conforme','na')) then
    raise exception 'Item de inspeção inválido' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'em_andamento' then raise exception 'A inspeção nasce em andamento' using errcode = '23514'; end if;
    new.resultado := null; new.concluida_por := null; new.concluida_em := null;
    new.historico := jsonb_build_array(jsonb_build_object('de', null, 'para', 'em_andamento', 'em', now(), 'por', auth.uid()));
    return new;
  end if;
  if (new.obra_id, new.numero) is distinct from (old.obra_id, old.numero) then raise exception 'Campos de controle não podem ser alterados' using errcode = '42501'; end if;
  if old.status <> 'em_andamento' and new.arquivado_em is not distinct from old.arquivado_em then raise exception 'Inspeção concluída não pode ser alterada: faça uma reinspeção' using errcode = '42501'; end if;
  if not (public.fn_tem_permissao(new.empresa_id, 'qualidade', 'editar') or old.criado_por = auth.uid()) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  new.resultado := old.resultado; new.concluida_por := old.concluida_por; new.concluida_em := old.concluida_em;
  if new.status <> old.status then
    if new.status = 'concluida' then
      if jsonb_array_length(new.itens) = 0 or exists (select 1 from jsonb_array_elements(new.itens) i where (i->>'resultado') is null) then
        raise exception 'Avalie todos os itens antes de concluir' using errcode = '23514';
      end if;
      select count(*) into v_nc from jsonb_array_elements(new.itens) i where i->>'resultado' = 'nao_conforme';
      new.resultado := case when v_nc > 0 then 'reprovada' else 'aprovada' end;
      new.concluida_por := auth.uid(); new.concluida_em := now();
    elsif new.status = 'cancelada' then
      if coalesce(length(trim(new.motivo_status)), 0) < 5 then raise exception 'Informe o motivo' using errcode = '23514'; end if;
    else
      raise exception 'Mudança de situação não permitida' using errcode = '42501';
    end if;
    new.historico := old.historico || jsonb_build_object('de', old.status, 'para', new.status, 'em', now(), 'por', auth.uid(), 'motivo', new.motivo_status);
  end if;
  return new;
end $$;

-- ao concluir com não conformidades, abre uma ocorrência por item
create or replace function public.tg_inspecoes_depois()
returns trigger language plpgsql security definer set search_path = '' as $$
declare i jsonb;
begin
  if new.status = 'concluida' and old.status <> 'concluida' then
    for i in select * from jsonb_array_elements(new.itens) loop
      if i->>'resultado' = 'nao_conforme' then
        insert into public.ocorrencias (empresa_id, obra_id, titulo, descricao, tipo, gravidade, ocorrida_em, local, inspecao_id, status)
        values (new.empresa_id, new.obra_id,
                left('NC FVS ' || new.numero || ': ' || (i->>'criterio'), 200),
                'Não conformidade na inspeção de "' || new.servico || '"' || coalesce(' (' || new.local || ')', '') || '. Critério: ' || (i->>'criterio') || coalesce('. Observação: ' || nullif(trim(i->>'observacao'), ''), ''),
                'nao_conformidade', 'media', now(), new.local, new.id, 'aberta')
        on conflict do nothing;
      end if;
    end loop;
  end if;
  return null;
end $$;

-- -----------------------------------------------------------------------------
-- Gatilhos
-- -----------------------------------------------------------------------------
create trigger a_carimbo before insert or update on public.dds for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.dds for each row execute function public.tg_dds_regras();
create trigger c_arquivamento before update on public.dds for each row execute function public.tg_arquivamento('seguranca');
create trigger e_consistencia before insert or update on public.dds for each row execute function public.tg_filho_obra_consistencia();
create trigger z_auditoria after insert or update or delete on public.dds for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.aprs for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.aprs for each row execute function public.tg_aprs_regras();
create trigger c_arquivamento before update on public.aprs for each row execute function public.tg_arquivamento('seguranca');
create trigger e_consistencia before insert or update on public.aprs for each row execute function public.tg_filho_obra_consistencia();
create trigger z_auditoria after insert or update or delete on public.aprs for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.permissoes_trabalho for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.permissoes_trabalho for each row execute function public.tg_pt_regras();
create trigger c_arquivamento before update on public.permissoes_trabalho for each row execute function public.tg_arquivamento('seguranca');
create trigger e_consistencia before insert or update on public.permissoes_trabalho for each row execute function public.tg_filho_obra_consistencia();
create trigger z_auditoria after insert or update or delete on public.permissoes_trabalho for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.epi_entregas for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.epi_entregas for each row execute function public.tg_epi_regras();
create trigger e_consistencia before insert or update on public.epi_entregas for each row execute function public.tg_filho_obra_consistencia();
create trigger y_sem_exclusao before delete on public.epi_entregas for each row execute function public.tg_imutavel();
create trigger z_auditoria after insert or update on public.epi_entregas for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.inspecoes for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.inspecoes for each row execute function public.tg_inspecoes_regras();
create trigger c_arquivamento before update on public.inspecoes for each row execute function public.tg_arquivamento('qualidade');
create trigger e_consistencia before insert or update on public.inspecoes for each row execute function public.tg_filho_obra_consistencia();
create trigger x_depois after update on public.inspecoes for each row execute function public.tg_inspecoes_depois();
create trigger z_auditoria after insert or update or delete on public.inspecoes for each row execute function public.tg_auditoria();

-- -----------------------------------------------------------------------------
-- RLS (sem DELETE). Cliente não vê segurança nem qualidade (as NCs visíveis a
-- ele seguem a regra de ocorrências). Colaborador vê só os próprios EPIs.
-- -----------------------------------------------------------------------------
alter table public.dds enable row level security;
alter table public.aprs enable row level security;
alter table public.permissoes_trabalho enable row level security;
alter table public.epi_entregas enable row level security;
alter table public.inspecoes enable row level security;

create policy dds_sel on public.dds for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'seguranca', 'ver') and public.fn_pode_ver_obra_id(obra_id) and public.fn_tipo_perfil(empresa_id) <> 'cliente');
create policy dds_ins on public.dds for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'seguranca', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy dds_upd on public.dds for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'seguranca', 'ver') and public.fn_pode_ver_obra_id(obra_id) and public.fn_tipo_perfil(empresa_id) <> 'cliente') with check (public.fn_pode_ver_obra_id(obra_id));

create policy apr_sel on public.aprs for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'seguranca', 'ver') and public.fn_pode_ver_obra_id(obra_id) and public.fn_tipo_perfil(empresa_id) <> 'cliente');
create policy apr_ins on public.aprs for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'seguranca', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy apr_upd on public.aprs for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'seguranca', 'ver') and public.fn_pode_ver_obra_id(obra_id) and public.fn_tipo_perfil(empresa_id) <> 'cliente') with check (public.fn_pode_ver_obra_id(obra_id));

create policy pt_sel on public.permissoes_trabalho for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'seguranca', 'ver') and public.fn_pode_ver_obra_id(obra_id) and public.fn_tipo_perfil(empresa_id) <> 'cliente');
create policy pt_ins on public.permissoes_trabalho for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'seguranca', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy pt_upd on public.permissoes_trabalho for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'seguranca', 'ver') and public.fn_pode_ver_obra_id(obra_id) and public.fn_tipo_perfil(empresa_id) <> 'cliente') with check (public.fn_pode_ver_obra_id(obra_id));

create policy epi_sel on public.epi_entregas for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'seguranca', 'ver') and (
    (public.fn_tipo_perfil(empresa_id) = 'interno' and public.fn_pode_ver_obra_id(obra_id))
    or (public.fn_tipo_perfil(empresa_id) = 'colaborador' and exists (select 1 from public.colaboradores c where c.id = colaborador_id and c.membro_id = public.fn_membro_id(empresa_id)))));
create policy epi_ins on public.epi_entregas for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'seguranca', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy epi_upd on public.epi_entregas for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'seguranca', 'criar') and public.fn_pode_ver_obra_id(obra_id)) with check (public.fn_pode_ver_obra_id(obra_id));

create policy insp_sel on public.inspecoes for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'qualidade', 'ver') and public.fn_pode_ver_obra_id(obra_id) and public.fn_tipo_perfil(empresa_id) <> 'cliente');
create policy insp_ins on public.inspecoes for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'qualidade', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy insp_upd on public.inspecoes for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'qualidade', 'ver') and public.fn_pode_ver_obra_id(obra_id) and public.fn_tipo_perfil(empresa_id) <> 'cliente') with check (public.fn_pode_ver_obra_id(obra_id));

grant select, insert, update on public.dds, public.aprs, public.permissoes_trabalho, public.epi_entregas, public.inspecoes to authenticated;
grant execute on function public.fn_eh_admin(uuid) to authenticated;

-- quem registra DDS e entrega de EPI precisa enxergar o cadastro de colaboradores
create or replace function public.fn_pode_ver_colaboradores(p_empresa uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.fn_tipo_perfil(p_empresa) = 'interno'
     and (public.fn_tem_permissao(p_empresa, 'equipes', 'ver') or public.fn_tem_permissao(p_empresa, 'jornada', 'criar') or public.fn_tem_permissao(p_empresa, 'seguranca', 'criar'))
$$;
