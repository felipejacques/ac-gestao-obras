-- =============================================================================
-- FASE 3A — Planejamento e cronograma
--
-- * EAP em árvore (grupos, tarefas e marcos) por obra, com datas, duração em dias
--   corridos, peso para o avanço físico, responsável e predecessoras
--   (TI = término→início, II = início→início, com defasagem em dias).
-- * Dependências validadas no servidor: mesma obra, sem a própria tarefa, sem
--   grupo como predecessora e sem ciclo.
-- * Avanço físico (%) com histórico por dia (base da curva S realizada).
-- * Linha de base: cópia das datas e pesos aprovada por quem tem "aprovar",
--   gravada só pela função fn_salvar_linha_base (com histórico das linhas de base).
-- * O percentual de conclusão da obra passa a ser calculado pelo cronograma
--   (média ponderada das tarefas e marcos) quando a obra tem cronograma.
-- * Sem DELETE: arquivar com justificativa (grupo só com filhos arquivados).
-- =============================================================================

create table public.cronograma_tarefas (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete cascade,
  obra_id             uuid not null references public.obras(id),
  parent_id           uuid references public.cronograma_tarefas(id),
  ordem               numeric not null default 0,
  tipo                text not null default 'tarefa' check (tipo in ('grupo','tarefa','marco')),
  nome                text not null check (length(trim(nome)) between 2 and 200),
  descricao           text check (length(descricao) <= 5000),
  inicio              date,
  fim                 date,
  peso                numeric(12,2) not null default 1 check (peso > 0),
  percentual          numeric(5,2) not null default 0 check (percentual between 0 and 100),
  responsavel_id      uuid references public.membros(id),
  predecessoras       jsonb not null default '[]'::jsonb,
  historico_avanco    jsonb not null default '[]'::jsonb,
  linha_base_inicio   date,
  linha_base_fim      date,
  linha_base_peso     numeric(12,2),
  arquivado_em        timestamptz,
  arquivado_por       uuid,
  motivo_arquivamento text,
  criado_em           timestamptz not null default now(),
  criado_por          uuid,
  atualizado_em       timestamptz not null default now(),
  atualizado_por      uuid,
  versao              int not null default 1,
  constraint ct_datas check (fim is null or inicio is null or fim >= inicio),
  constraint ct_predecessoras_array check (jsonb_typeof(predecessoras) = 'array' and jsonb_array_length(predecessoras) <= 30)
);
create index cronograma_tarefas_obra_idx on public.cronograma_tarefas (obra_id, ordem);
create index cronograma_tarefas_empresa_idx on public.cronograma_tarefas (empresa_id);

create table public.cronograma_linhas_base (
  id         uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id    uuid not null references public.obras(id),
  descricao  text not null check (length(trim(descricao)) between 3 and 200),
  tarefas    jsonb not null,
  criado_em  timestamptz not null default now(),
  criado_por uuid
);
create index cronograma_linhas_base_obra_idx on public.cronograma_linhas_base (obra_id, criado_em desc);

-- Data de hoje no fuso de Brasília (histórico do avanço)
create or replace function public.fn_hoje_br() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

create or replace function public.fn_pode_ver_cronograma(p_empresa uuid, p_obra uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.fn_tem_permissao(p_empresa, 'planejamento', 'ver') and public.fn_pode_ver_obra_id(p_obra)
$$;

-- Ciclo: a tarefa p_id passaria a depender (direta ou indiretamente) de si mesma?
create or replace function public.fn_cronograma_tem_ciclo(p_id uuid, p_predecessoras jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  with recursive cadeia(id, caminho) as (
    select (e->>'id')::uuid, array[p_id] from jsonb_array_elements(p_predecessoras) e
    union all
    select (e->>'id')::uuid, c.caminho || c.id
      from cadeia c
      join public.cronograma_tarefas t on t.id = c.id
      cross join lateral jsonb_array_elements(t.predecessoras) e
     where not c.id = any(c.caminho) and array_length(c.caminho, 1) < 500
  )
  select exists (select 1 from cadeia where id = p_id)
$$;

create or replace function public.tg_cronograma_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_interno boolean;
  v_editar boolean;
  v_pai public.cronograma_tarefas;
  v_pred jsonb;
  v_ids uuid[] := '{}';
  v_hoje date := public.fn_hoje_br();
  v_hist jsonb;
  v_conteudo boolean;
begin
  if v_uid is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  v_interno := public.fn_tipo_perfil(new.empresa_id) = 'interno';
  v_editar := public.fn_tem_permissao(new.empresa_id, 'planejamento', 'editar') and v_interno;

  if tg_op = 'UPDATE' then
    if new.empresa_id <> old.empresa_id or new.obra_id <> old.obra_id or new.criado_por is distinct from old.criado_por
       or new.criado_em <> old.criado_em then
      raise exception 'Campos de controle não podem ser alterados' using errcode = '42501';
    end if;
    if (new.linha_base_inicio, new.linha_base_fim, new.linha_base_peso) is distinct from (old.linha_base_inicio, old.linha_base_fim, old.linha_base_peso)
       and coalesce(current_setting('app.linha_base', true), '') <> 'on' then
      raise exception 'A linha de base só é alterada pela função "Salvar linha de base"' using errcode = '42501';
    end if;
    if new.historico_avanco is distinct from old.historico_avanco then
      raise exception 'O histórico do avanço é gerado pelo sistema' using errcode = '42501';
    end if;
    if old.arquivado_em is not null and new.arquivado_em is not null then
      raise exception 'Item arquivado: desarquive antes de alterar' using errcode = '42501';
    end if;
    v_conteudo := (new.parent_id, new.ordem, new.tipo, new.nome, new.descricao, new.inicio, new.fim, new.peso, new.responsavel_id, new.predecessoras, new.percentual)
      is distinct from (old.parent_id, old.ordem, old.tipo, old.nome, old.descricao, old.inicio, old.fim, old.peso, old.responsavel_id, old.predecessoras, old.percentual);
    if v_conteudo and not v_editar and coalesce(current_setting('app.linha_base', true), '') <> 'on' then
      raise exception 'Sem permissão para alterar o cronograma' using errcode = '42501';
    end if;
    if new.tipo <> old.tipo and old.tipo = 'grupo' and exists (select 1 from public.cronograma_tarefas f where f.parent_id = old.id and f.arquivado_em is null) then
      raise exception 'Um grupo com itens não pode virar tarefa ou marco' using errcode = '23514';
    end if;
  else
    if not (public.fn_tem_permissao(new.empresa_id, 'planejamento', 'criar') and v_interno) then
      raise exception 'Sem permissão para criar itens do cronograma' using errcode = '42501';
    end if;
    if new.linha_base_inicio is not null or new.linha_base_fim is not null or new.linha_base_peso is not null then
      raise exception 'A linha de base só é gravada pela função "Salvar linha de base"' using errcode = '42501';
    end if;
    new.historico_avanco := '[]'::jsonb;
  end if;

  -- hierarquia: pai da mesma obra, do tipo grupo, sem ciclo
  if new.parent_id is not null then
    select * into v_pai from public.cronograma_tarefas where id = new.parent_id;
    if v_pai.id is null or v_pai.obra_id <> new.obra_id then
      raise exception 'O grupo informado não pertence a esta obra' using errcode = '23503';
    end if;
    if v_pai.tipo <> 'grupo' then raise exception 'Só um grupo pode conter outros itens' using errcode = '23514'; end if;
    if new.parent_id = new.id or exists (
      with recursive acima(id, parent_id) as (
        select id, parent_id from public.cronograma_tarefas where id = new.parent_id
        union all select t.id, t.parent_id from public.cronograma_tarefas t join acima a on t.id = a.parent_id
      ) select 1 from acima where id = new.id) then
      raise exception 'Um grupo não pode ficar dentro de si mesmo' using errcode = '23514';
    end if;
  end if;

  -- datas e tipo
  if new.tipo = 'grupo' then
    -- datas, peso e avanço do grupo são calculados a partir dos itens
    new.percentual := 0; new.predecessoras := '[]'::jsonb;
  else
    if new.inicio is null or new.fim is null then
      raise exception 'Informe início e término' using errcode = '23514';
    end if;
    if new.tipo = 'marco' then
      new.fim := new.inicio;
      if new.percentual not in (0, 100) then raise exception 'Marco é 0%% ou 100%%' using errcode = '23514'; end if;
    end if;
  end if;

  -- predecessoras
  for v_pred in select * from jsonb_array_elements(new.predecessoras) loop
    if jsonb_typeof(v_pred) <> 'object' or not (v_pred ? 'id') or coalesce(v_pred->>'tipo', '') not in ('TI','II')
       or coalesce((v_pred->>'defasagem')::int, 0) not between -365 and 365 then
      raise exception 'Predecessora inválida' using errcode = '23514';
    end if;
    if (v_pred->>'id')::uuid = new.id then raise exception 'Uma tarefa não pode depender de si mesma' using errcode = '23514'; end if;
    if (v_pred->>'id')::uuid = any(v_ids) then raise exception 'Predecessora repetida' using errcode = '23514'; end if;
    v_ids := v_ids || (v_pred->>'id')::uuid;
    if not exists (select 1 from public.cronograma_tarefas t where t.id = (v_pred->>'id')::uuid and t.obra_id = new.obra_id and t.tipo <> 'grupo') then
      raise exception 'Predecessora deve ser tarefa ou marco desta obra' using errcode = '23503';
    end if;
  end loop;
  if jsonb_array_length(new.predecessoras) > 0 and public.fn_cronograma_tem_ciclo(new.id, new.predecessoras) then
    raise exception 'Dependência circular: a sequência voltaria para esta tarefa' using errcode = '23514';
  end if;

  if new.responsavel_id is not null and not exists (select 1 from public.membros m where m.id = new.responsavel_id and m.empresa_id = new.empresa_id) then
    raise exception 'Responsável não pertence à empresa' using errcode = '23503';
  end if;

  -- histórico do avanço físico: um ponto por dia (o último do dia prevalece)
  if new.tipo <> 'grupo' and (tg_op = 'INSERT' and new.percentual > 0 or tg_op = 'UPDATE' and new.percentual <> old.percentual) then
    v_hist := coalesce((select jsonb_agg(e) from jsonb_array_elements(new.historico_avanco) e where e->>'data' <> v_hoje::text), '[]'::jsonb);
    new.historico_avanco := v_hist || jsonb_build_array(jsonb_build_object('data', v_hoje, 'pct', new.percentual, 'por', v_uid));
  end if;
  return new;
end $$;

-- grupo só é arquivado sem itens ativos; item arquivado sai das predecessoras das outras tarefas pela tela
create or replace function public.tg_cronograma_arquivamento()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.arquivado_em is not null and old.arquivado_em is null and new.tipo = 'grupo'
     and exists (select 1 from public.cronograma_tarefas f where f.parent_id = new.id and f.arquivado_em is null) then
    raise exception 'Arquive antes os itens deste grupo' using errcode = '23514';
  end if;
  if new.arquivado_em is not null and old.arquivado_em is null
     and exists (select 1 from public.cronograma_tarefas t where t.obra_id = new.obra_id and t.arquivado_em is null and t.id <> new.id
                  and t.predecessoras @> jsonb_build_array(jsonb_build_object('id', new.id))) then
    raise exception 'Outras tarefas dependem deste item: retire a dependência antes de arquivar' using errcode = '23514';
  end if;
  return new;
end $$;

-- percentual da obra = média ponderada pelo peso das tarefas e marcos ativos
create or replace function public.fn_recalcular_avanco_obra(p_obra uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_pct numeric;
begin
  select round(sum(t.peso * t.percentual) / nullif(sum(t.peso), 0), 2) into v_pct
    from public.cronograma_tarefas t where t.obra_id = p_obra and t.tipo <> 'grupo' and t.arquivado_em is null;
  if v_pct is null then return; end if;
  update public.obras set percentual_conclusao = v_pct where id = p_obra and percentual_conclusao is distinct from v_pct;
end $$;

create or replace function public.tg_cronograma_avanco_obra()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or (new.percentual, new.peso, new.arquivado_em, new.tipo) is distinct from (old.percentual, old.peso, old.arquivado_em, old.tipo) then
    perform public.fn_recalcular_avanco_obra(new.obra_id);
  end if;
  return null;
end $$;

-- O percentual da obra é calculado pelo cronograma quando ela tem cronograma
create or replace function public.tg_obras_percentual_cronograma()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.percentual_conclusao is distinct from old.percentual_conclusao
     and pg_trigger_depth() = 1
     and exists (select 1 from public.cronograma_tarefas t where t.obra_id = new.id and t.tipo <> 'grupo' and t.arquivado_em is null) then
    new.percentual_conclusao := old.percentual_conclusao;
  end if;
  return new;
end $$;
create trigger b_percentual_cronograma before update on public.obras for each row execute function public.tg_obras_percentual_cronograma();

create trigger a_carimbo before insert or update on public.cronograma_tarefas for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.cronograma_tarefas for each row execute function public.tg_cronograma_regras();
create trigger c_arquivamento before update on public.cronograma_tarefas for each row execute function public.tg_arquivamento('planejamento');
create trigger d_arquivamento_regras before update on public.cronograma_tarefas for each row execute function public.tg_cronograma_arquivamento();
create trigger e_consistencia before insert or update on public.cronograma_tarefas for each row execute function public.tg_filho_obra_consistencia();
create trigger y_avanco_obra after insert or update on public.cronograma_tarefas for each row execute function public.tg_cronograma_avanco_obra();
create trigger z_auditoria after insert or update or delete on public.cronograma_tarefas for each row execute function public.tg_auditoria();

-- Linha de base: copia datas e pesos atuais e guarda o histórico
create or replace function public.fn_salvar_linha_base(p_obra uuid, p_descricao text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_emp uuid; v_id uuid;
begin
  select empresa_id into v_emp from public.obras where id = p_obra;
  if v_emp is null or not public.fn_pode_ver_obra_id(p_obra)
     or not public.fn_tem_permissao(v_emp, 'planejamento', 'aprovar') or public.fn_tipo_perfil(v_emp) <> 'interno' then
    raise exception 'Sem permissão para salvar a linha de base' using errcode = '42501';
  end if;
  if coalesce(length(trim(p_descricao)), 0) < 3 then raise exception 'Descreva a linha de base' using errcode = '23514'; end if;
  if exists (select 1 from public.cronograma_tarefas where obra_id = p_obra and tipo <> 'grupo' and arquivado_em is null and (inicio is null or fim is null)) then
    raise exception 'Há tarefas sem datas' using errcode = '23514';
  end if;
  insert into public.cronograma_linhas_base (empresa_id, obra_id, descricao, tarefas, criado_por)
  select v_emp, p_obra, trim(p_descricao),
         coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'inicio', inicio, 'fim', fim, 'peso', peso) order by ordem), '[]'::jsonb), auth.uid()
    from public.cronograma_tarefas where obra_id = p_obra and arquivado_em is null and tipo <> 'grupo'
  returning id into v_id;
  perform set_config('app.linha_base', 'on', true);
  update public.cronograma_tarefas set linha_base_inicio = inicio, linha_base_fim = fim, linha_base_peso = peso
   where obra_id = p_obra and arquivado_em is null and tipo <> 'grupo';
  perform set_config('app.linha_base', 'off', true);
  return v_id;
end $$;

-- -----------------------------------------------------------------------------
-- RLS e permissões (sem DELETE)
-- -----------------------------------------------------------------------------
alter table public.cronograma_tarefas enable row level security;
alter table public.cronograma_linhas_base enable row level security;

create policy ct_sel on public.cronograma_tarefas for select to authenticated
  using (public.fn_pode_ver_cronograma(empresa_id, obra_id));
create policy ct_ins on public.cronograma_tarefas for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'planejamento', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy ct_upd on public.cronograma_tarefas for update to authenticated
  using (public.fn_pode_ver_cronograma(empresa_id, obra_id))
  with check (public.fn_pode_ver_obra_id(obra_id));
create policy clb_sel on public.cronograma_linhas_base for select to authenticated
  using (public.fn_pode_ver_cronograma(empresa_id, obra_id));

grant select, insert, update on public.cronograma_tarefas to authenticated;
grant select on public.cronograma_linhas_base to authenticated;
grant execute on function public.fn_salvar_linha_base(uuid, text) to authenticated;
grant execute on function public.fn_pode_ver_cronograma(uuid, uuid) to authenticated;
grant execute on function public.fn_hoje_br() to authenticated;
