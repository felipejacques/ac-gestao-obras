-- =============================================================================
-- FASE 3B — Equipes, colaboradores de campo, apontamento de jornada e calendário
--
-- * Colaboradores de campo (próprios ou terceiros), com ou sem acesso ao app,
--   e qualificações/treinamentos com validade (NR-10, NR-35, ASO…).
-- * Equipes com encarregado e integrantes, alocadas a uma obra.
-- * Apontamento de jornada por obra e dia (horas para custo e produtividade).
--   NÃO é registro de ponto eletrônico (Portaria MTP 671/2021): é apontamento
--   operacional, aprovado pelo responsável.
-- * Eventos do calendário (reuniões, visitas, entregas, feriados locais).
-- * Sem DELETE: arquivar com justificativa.
-- =============================================================================

create table public.colaboradores (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete cascade,
  nome                text not null check (length(trim(nome)) between 3 and 150),
  cpf                 text check (cpf ~ '^\d{11}$'),
  funcao              text check (length(funcao) <= 80),
  vinculo             text not null default 'proprio' check (vinculo in ('proprio','terceiro','autonomo','empreiteiro')),
  empresa_terceira    text check (length(empresa_terceira) <= 150),
  telefone            text check (length(telefone) <= 20),
  membro_id           uuid references public.membros(id),
  qualificacoes       jsonb not null default '[]'::jsonb check (jsonb_typeof(qualificacoes) = 'array' and jsonb_array_length(qualificacoes) <= 50),
  ativo               boolean not null default true,
  observacoes         text check (length(observacoes) <= 2000),
  arquivado_em        timestamptz,
  arquivado_por       uuid,
  motivo_arquivamento text,
  criado_em           timestamptz not null default now(),
  criado_por          uuid,
  atualizado_em       timestamptz not null default now(),
  atualizado_por      uuid,
  versao              int not null default 1
);
create unique index colaboradores_cpf_uk on public.colaboradores (empresa_id, cpf) where cpf is not null and arquivado_em is null;
create unique index colaboradores_membro_uk on public.colaboradores (membro_id) where membro_id is not null and arquivado_em is null;
create index colaboradores_empresa_idx on public.colaboradores (empresa_id);

create table public.equipes (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete cascade,
  nome                text not null check (length(trim(nome)) between 2 and 100),
  obra_id             uuid references public.obras(id),
  encarregado_id      uuid references public.colaboradores(id),
  integrantes         uuid[] not null default '{}',
  arquivado_em        timestamptz,
  arquivado_por       uuid,
  motivo_arquivamento text,
  criado_em           timestamptz not null default now(),
  criado_por          uuid,
  atualizado_em       timestamptz not null default now(),
  atualizado_por      uuid,
  versao              int not null default 1
);
create index equipes_empresa_idx on public.equipes (empresa_id);

create table public.jornadas (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete cascade,
  obra_id             uuid not null references public.obras(id),
  colaborador_id      uuid not null references public.colaboradores(id),
  data                date not null,
  tipo                text not null default 'trabalho' check (tipo in ('trabalho','falta','falta_justificada','atestado','folga')),
  entrada             time,
  saida               time,
  intervalo_min       int not null default 0 check (intervalo_min between 0 and 600),
  horas               numeric(5,2),
  horas_extras        numeric(5,2),
  atividade           text check (length(atividade) <= 500),
  observacao          text check (length(observacao) <= 1000),
  status              text not null default 'registrada' check (status in ('registrada','aprovada','reprovada')),
  motivo_status       text,
  aprovada_por        uuid,
  aprovada_em         timestamptz,
  latitude            numeric(9,6),
  longitude           numeric(9,6),
  arquivado_em        timestamptz,
  arquivado_por       uuid,
  motivo_arquivamento text,
  criado_em           timestamptz not null default now(),
  criado_por          uuid,
  atualizado_em       timestamptz not null default now(),
  atualizado_por      uuid,
  versao              int not null default 1
);
create unique index jornadas_dia_uk on public.jornadas (colaborador_id, obra_id, data) where arquivado_em is null;
create index jornadas_obra_idx on public.jornadas (obra_id, data);
create index jornadas_empresa_idx on public.jornadas (empresa_id, data);

create table public.calendario_eventos (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete cascade,
  obra_id             uuid references public.obras(id),
  titulo              text not null check (length(trim(titulo)) between 3 and 150),
  tipo                text not null default 'reuniao' check (tipo in ('reuniao','visita','entrega','inspecao','feriado','outro')),
  inicio              timestamptz not null,
  fim                 timestamptz,
  dia_inteiro         boolean not null default false,
  local               text check (length(local) <= 200),
  descricao           text check (length(descricao) <= 2000),
  visivel_cliente     boolean not null default false,
  arquivado_em        timestamptz,
  arquivado_por       uuid,
  motivo_arquivamento text,
  criado_em           timestamptz not null default now(),
  criado_por          uuid,
  atualizado_em       timestamptz not null default now(),
  atualizado_por      uuid,
  versao              int not null default 1,
  constraint ev_datas check (fim is null or fim >= inicio)
);
create index calendario_eventos_empresa_idx on public.calendario_eventos (empresa_id, inicio);

-- -----------------------------------------------------------------------------
-- Funções auxiliares
-- -----------------------------------------------------------------------------
-- Dígitos verificadores do CPF
create or replace function public.fn_cpf_valido(p text)
returns boolean language plpgsql immutable set search_path = '' as $$
declare d int[]; s int; r int; i int;
begin
  if p !~ '^\d{11}$' or p ~ '^(\d)\1{10}$' then return false; end if;
  d := array(select substr(p, g, 1)::int from generate_series(1, 11) g);
  s := 0; for i in 1..9 loop s := s + d[i] * (11 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if;
  if r <> d[10] then return false; end if;
  s := 0; for i in 1..10 loop s := s + d[i] * (12 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if;
  return r = d[11];
end $$;

-- Colaborador de campo vinculado ao usuário logado (perfil colaborador)
create or replace function public.fn_meu_colaborador(p_empresa uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id from public.colaboradores c where c.empresa_id = p_empresa and c.membro_id = public.fn_membro_id(p_empresa) and c.arquivado_em is null limit 1
$$;

create or replace function public.fn_pode_ver_colaboradores(p_empresa uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.fn_tipo_perfil(p_empresa) = 'interno'
     and (public.fn_tem_permissao(p_empresa, 'equipes', 'ver') or public.fn_tem_permissao(p_empresa, 'jornada', 'criar'))
$$;

create or replace function public.fn_pode_ver_jornada(p_empresa uuid, p_obra uuid, p_colaborador uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.fn_tem_permissao(p_empresa, 'jornada', 'ver') and public.fn_pode_ver_obra_id(p_obra)
     and case public.fn_tipo_perfil(p_empresa)
           when 'interno' then true
           when 'colaborador' then p_colaborador = public.fn_meu_colaborador(p_empresa)
           else false end
$$;

-- -----------------------------------------------------------------------------
-- Regras
-- -----------------------------------------------------------------------------
create or replace function public.tg_colaboradores_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_q jsonb;
begin
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Somente usuários internos cadastram colaboradores' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' and new.empresa_id <> old.empresa_id then raise exception 'Campos de controle não podem ser alterados' using errcode = '42501'; end if;
  new.cpf := nullif(regexp_replace(coalesce(new.cpf, ''), '\D', '', 'g'), '');
  if new.cpf is not null and not public.fn_cpf_valido(new.cpf) then raise exception 'CPF inválido' using errcode = '23514'; end if;
  if new.membro_id is not null and not exists (select 1 from public.membros m where m.id = new.membro_id and m.empresa_id = new.empresa_id) then
    raise exception 'Usuário não pertence à empresa' using errcode = '23503';
  end if;
  for v_q in select * from jsonb_array_elements(new.qualificacoes) loop
    if jsonb_typeof(v_q) <> 'object' or coalesce(length(trim(v_q->>'nome')), 0) < 2
       or (v_q ? 'validade' and v_q->>'validade' is not null and (v_q->>'validade') !~ '^\d{4}-\d{2}-\d{2}$') then
      raise exception 'Qualificação inválida: informe o nome e a validade no formato de data' using errcode = '23514';
    end if;
  end loop;
  return new;
end $$;

create or replace function public.tg_equipes_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Somente usuários internos montam equipes' using errcode = '42501'; end if;
  if new.obra_id is not null and not exists (select 1 from public.obras o where o.id = new.obra_id and o.empresa_id = new.empresa_id) then
    raise exception 'Obra não pertence à empresa' using errcode = '23503';
  end if;
  if new.encarregado_id is not null and not exists (select 1 from public.colaboradores c where c.id = new.encarregado_id and c.empresa_id = new.empresa_id) then
    raise exception 'Encarregado não pertence à empresa' using errcode = '23503';
  end if;
  foreach v_id in array new.integrantes loop
    if not exists (select 1 from public.colaboradores c where c.id = v_id and c.empresa_id = new.empresa_id and c.arquivado_em is null) then
      raise exception 'Integrante não encontrado nesta empresa' using errcode = '23503';
    end if;
  end loop;
  return new;
end $$;

create or replace function public.tg_jornadas_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_tipo text; v_editar boolean; v_aprovar boolean; v_min int; v_meu uuid;
begin
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  v_tipo := public.fn_tipo_perfil(new.empresa_id);
  v_editar := public.fn_tem_permissao(new.empresa_id, 'jornada', 'editar') and v_tipo = 'interno';
  v_aprovar := public.fn_tem_permissao(new.empresa_id, 'jornada', 'aprovar') and v_tipo = 'interno';
  v_meu := public.fn_meu_colaborador(new.empresa_id);

  if not exists (select 1 from public.colaboradores c where c.id = new.colaborador_id and c.empresa_id = new.empresa_id) then
    raise exception 'Colaborador não pertence à empresa' using errcode = '23503';
  end if;
  if v_tipo = 'cliente' then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if v_tipo = 'colaborador' and new.colaborador_id is distinct from v_meu then
    raise exception 'Você só pode apontar a sua própria jornada' using errcode = '42501';
  end if;
  if new.data > public.fn_hoje_br() then raise exception 'Não é possível apontar jornada de data futura' using errcode = '23514'; end if;

  if tg_op = 'INSERT' then
    if new.status <> 'registrada' then raise exception 'A jornada nasce como registrada' using errcode = '23514'; end if;
    new.aprovada_por := null; new.aprovada_em := null;
  else
    if (new.empresa_id, new.obra_id, new.colaborador_id, new.criado_por, new.criado_em) is distinct from (old.empresa_id, old.obra_id, old.colaborador_id, old.criado_por, old.criado_em) then
      raise exception 'Campos de controle não podem ser alterados' using errcode = '42501';
    end if;
    if new.status <> old.status then
      if not v_aprovar then raise exception 'Sem permissão para aprovar jornadas' using errcode = '42501'; end if;
      if old.status = 'registrada' and new.status in ('aprovada','reprovada') then
        if new.status = 'reprovada' and coalesce(length(trim(new.motivo_status)), 0) < 5 then raise exception 'Informe o motivo da reprovação' using errcode = '23514'; end if;
      elsif old.status in ('aprovada','reprovada') and new.status = 'registrada' then
        if coalesce(length(trim(new.motivo_status)), 0) < 5 or new.motivo_status is not distinct from old.motivo_status then
          raise exception 'Informe o motivo da reabertura' using errcode = '23514';
        end if;
      else
        raise exception 'Mudança de situação não permitida' using errcode = '23514';
      end if;
      new.aprovada_por := case when new.status = 'registrada' then null else auth.uid() end;
      new.aprovada_em := case when new.status = 'registrada' then null else now() end;
    elsif old.status <> 'registrada' and new.arquivado_em is not distinct from old.arquivado_em then
      raise exception 'Jornada aprovada ou reprovada não pode ser alterada: reabra antes' using errcode = '42501';
    elsif not (v_editar or old.criado_por = auth.uid()) then
      raise exception 'Sem permissão para alterar esta jornada' using errcode = '42501';
    end if;
  end if;

  -- horas calculadas no servidor
  if new.tipo = 'trabalho' then
    if new.entrada is null or new.saida is null then raise exception 'Informe entrada e saída' using errcode = '23514'; end if;
    v_min := extract(epoch from (new.saida - new.entrada))::int / 60;
    if v_min <= 0 then v_min := v_min + 1440; end if; -- virada da meia-noite
    v_min := v_min - new.intervalo_min;
    if v_min <= 0 or v_min > 16 * 60 then raise exception 'Jornada inválida: confira entrada, saída e intervalo (máximo 16 h)' using errcode = '23514'; end if;
    new.horas := round(v_min / 60.0, 2);
    new.horas_extras := greatest(0, round((v_min - 8 * 60) / 60.0, 2));
  else
    new.entrada := null; new.saida := null; new.intervalo_min := 0; new.horas := 0; new.horas_extras := 0;
  end if;
  return new;
end $$;

create or replace function public.tg_eventos_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Somente usuários internos criam eventos' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' and not (public.fn_tem_permissao(new.empresa_id, 'calendario', 'editar') or old.criado_por = auth.uid()) then
    raise exception 'Sem permissão para alterar este evento' using errcode = '42501';
  end if;
  if new.obra_id is not null and not exists (select 1 from public.obras o where o.id = new.obra_id and o.empresa_id = new.empresa_id) then
    raise exception 'Obra não pertence à empresa' using errcode = '23503';
  end if;
  return new;
end $$;

create trigger a_carimbo before insert or update on public.colaboradores for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.colaboradores for each row execute function public.tg_colaboradores_regras();
create trigger c_arquivamento before update on public.colaboradores for each row execute function public.tg_arquivamento('equipes');
create trigger z_auditoria after insert or update or delete on public.colaboradores for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.equipes for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.equipes for each row execute function public.tg_equipes_regras();
create trigger c_arquivamento before update on public.equipes for each row execute function public.tg_arquivamento('equipes');
create trigger z_auditoria after insert or update or delete on public.equipes for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.jornadas for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.jornadas for each row execute function public.tg_jornadas_regras();
create trigger c_arquivamento before update on public.jornadas for each row execute function public.tg_arquivamento('jornada');
create trigger e_consistencia before insert or update on public.jornadas for each row execute function public.tg_filho_obra_consistencia();
create trigger z_auditoria after insert or update or delete on public.jornadas for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.calendario_eventos for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.calendario_eventos for each row execute function public.tg_eventos_regras();
create trigger c_arquivamento before update on public.calendario_eventos for each row execute function public.tg_arquivamento('calendario');
create trigger z_auditoria after insert or update or delete on public.calendario_eventos for each row execute function public.tg_auditoria();

-- -----------------------------------------------------------------------------
-- RLS e permissões (sem DELETE)
-- -----------------------------------------------------------------------------
alter table public.colaboradores enable row level security;
alter table public.equipes enable row level security;
alter table public.jornadas enable row level security;
alter table public.calendario_eventos enable row level security;

create policy col_sel on public.colaboradores for select to authenticated
  using (public.fn_pode_ver_colaboradores(empresa_id) or id = public.fn_meu_colaborador(empresa_id));
create policy col_ins on public.colaboradores for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'equipes', 'criar'));
create policy col_upd on public.colaboradores for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'equipes', 'editar') or public.fn_tem_permissao(empresa_id, 'equipes', 'arquivar'))
  with check (public.fn_tem_permissao(empresa_id, 'equipes', 'editar') or public.fn_tem_permissao(empresa_id, 'equipes', 'arquivar'));

create policy eq_sel on public.equipes for select to authenticated
  using (public.fn_pode_ver_colaboradores(empresa_id));
create policy eq_ins on public.equipes for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'equipes', 'criar'));
create policy eq_upd on public.equipes for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'equipes', 'editar') or public.fn_tem_permissao(empresa_id, 'equipes', 'arquivar'))
  with check (public.fn_tem_permissao(empresa_id, 'equipes', 'editar') or public.fn_tem_permissao(empresa_id, 'equipes', 'arquivar'));

create policy jo_sel on public.jornadas for select to authenticated
  using (public.fn_pode_ver_jornada(empresa_id, obra_id, colaborador_id));
create policy jo_ins on public.jornadas for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'jornada', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy jo_upd on public.jornadas for update to authenticated
  using (public.fn_pode_ver_jornada(empresa_id, obra_id, colaborador_id))
  with check (public.fn_pode_ver_obra_id(obra_id));

create policy ev_sel on public.calendario_eventos for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'calendario', 'ver')
         and (obra_id is null and public.fn_tipo_perfil(empresa_id) <> 'cliente' or obra_id is not null and public.fn_pode_ver_obra_id(obra_id))
         and (public.fn_tipo_perfil(empresa_id) <> 'cliente' or visivel_cliente));
create policy ev_ins on public.calendario_eventos for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'calendario', 'criar') and (obra_id is null or public.fn_pode_ver_obra_id(obra_id)));
create policy ev_upd on public.calendario_eventos for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'calendario', 'ver') and (obra_id is null or public.fn_pode_ver_obra_id(obra_id)))
  with check (obra_id is null or public.fn_pode_ver_obra_id(obra_id));

grant select, insert, update on public.colaboradores, public.equipes, public.jornadas, public.calendario_eventos to authenticated;
grant execute on function public.fn_meu_colaborador(uuid), public.fn_pode_ver_colaboradores(uuid), public.fn_pode_ver_jornada(uuid, uuid, uuid) to authenticated;
