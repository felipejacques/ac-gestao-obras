-- Fase 5A — notificações internas geradas pelo servidor
-- As notificações são criadas só por gatilhos (nenhum usuário insere), e cada pessoa
-- vê e marca como lidas apenas as suas. O destinatário precisa poder ver o módulo e a obra.

create table public.notificacoes (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references public.empresas(id),
  membro_id     uuid not null references public.membros(id),
  obra_id       uuid references public.obras(id),
  tipo          text not null,
  titulo        text not null check (length(titulo) between 1 and 200),
  texto         text check (texto is null or length(texto) <= 500),
  rota          text check (rota is null or rota ~ '^/[A-Za-z0-9/_?=&-]*$'),
  origem_tabela text,
  origem_id     uuid,
  lida_em       timestamptz,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  versao        int not null default 1
);
create unique index notificacoes_unica on public.notificacoes (membro_id, tipo, origem_id);
create index on public.notificacoes (empresa_id, membro_id, criado_em desc);
create index on public.notificacoes (empresa_id, atualizado_em);

-- só o horário de leitura pode mudar, e só pelo próprio destinatário (RLS)
create or replace function public.tg_notificacoes_protecao() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('app.sistema', true), '') = 'on' then
    new.atualizado_em := now();
    if tg_op = 'UPDATE' then new.versao := old.versao + 1; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    raise exception 'Notificações são geradas pelo sistema' using errcode = '42501';
  end if;
  new.id := old.id; new.empresa_id := old.empresa_id; new.membro_id := old.membro_id; new.obra_id := old.obra_id;
  new.tipo := old.tipo; new.titulo := old.titulo; new.texto := old.texto; new.rota := old.rota;
  new.origem_tabela := old.origem_tabela; new.origem_id := old.origem_id; new.criado_em := old.criado_em;
  if new.lida_em is not null and old.lida_em is null then new.lida_em := now(); end if;
  new.atualizado_em := now();
  new.versao := old.versao + 1;
  return new;
end $$;
create trigger tg_notificacoes_protecao before insert or update on public.notificacoes
  for each row execute function public.tg_notificacoes_protecao();

alter table public.notificacoes enable row level security;
create policy notificacoes_ver on public.notificacoes for select to authenticated
  using (membro_id = public.fn_membro_id(empresa_id) and public.fn_tem_permissao(empresa_id, 'notificacoes', 'ver'));
create policy notificacoes_ler on public.notificacoes for update to authenticated
  using (membro_id = public.fn_membro_id(empresa_id))
  with check (membro_id = public.fn_membro_id(empresa_id));
grant select on public.notificacoes to authenticated;
grant update (lida_em) on public.notificacoes to authenticated;

-- Permissão efetiva de um membro qualquer (mesma regra de fn_tem_permissao)
create or replace function public.fn_membro_pode(p_membro uuid, p_modulo text, p_acao text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_perfil uuid; v_admin boolean; v_exc boolean;
begin
  select m.perfil_id, p.administrador into v_perfil, v_admin
    from public.membros m join public.perfis p on p.id = m.perfil_id
   where m.id = p_membro and m.ativo;
  if v_perfil is null then return false; end if;
  select mp.permitido into v_exc from public.membro_permissoes mp
   where mp.membro_id = p_membro and mp.modulo = p_modulo and mp.acao = p_acao;
  if v_exc is not null then return v_exc; end if;
  if v_admin then return true; end if;
  return exists (select 1 from public.perfil_permissoes pp where pp.perfil_id = v_perfil and pp.modulo = p_modulo and pp.acao = p_acao);
end $$;

-- Visibilidade de obra de um membro qualquer (mesma regra de fn_pode_ver_obra)
create or replace function public.fn_membro_ve_obra(p_membro uuid, p_obra uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_tipo text; v_admin boolean; v_todas boolean; v_cliente uuid; v_obra_cliente uuid;
begin
  if p_obra is null then return true; end if;
  select p.tipo, p.administrador, p.todas_obras, m.cliente_id into v_tipo, v_admin, v_todas, v_cliente
    from public.membros m join public.perfis p on p.id = m.perfil_id where m.id = p_membro and m.ativo;
  if v_tipo is null or not public.fn_membro_pode(p_membro, 'obras', 'ver') then return false; end if;
  select o.cliente_id into v_obra_cliente from public.obras o where o.id = p_obra;
  if v_tipo = 'cliente' then return v_cliente is not null and v_cliente = v_obra_cliente; end if;
  if v_admin or v_todas then return true; end if;
  return exists (select 1 from public.obra_membros om where om.obra_id = p_obra and om.membro_id = p_membro);
end $$;
revoke execute on function public.fn_membro_pode(uuid, text, text) from public, authenticated, anon;
revoke execute on function public.fn_membro_ve_obra(uuid, uuid) from public, authenticated, anon;

-- Destinatários: membros ativos com a permissão (opcionalmente filtrando o tipo de perfil)
create or replace function public.fn_destinos(p_empresa uuid, p_modulo text, p_acao text, p_tipo text default null)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.id), '{}') from public.membros m join public.perfis p on p.id = m.perfil_id
   where m.empresa_id = p_empresa and m.ativo and (p_tipo is null or p.tipo = p_tipo)
     and public.fn_membro_pode(m.id, p_modulo, p_acao)
$$;
create or replace function public.fn_membro_do_usuario(p_empresa uuid, p_user uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.id), '{}') from public.membros m where m.empresa_id = p_empresa and m.user_id = p_user and m.ativo
$$;
revoke execute on function public.fn_destinos(uuid, text, text, text) from public, authenticated, anon;
revoke execute on function public.fn_membro_do_usuario(uuid, uuid) from public, authenticated, anon;

-- Cria (ou reabre) a notificação para cada destinatário que pode ver o módulo e a obra.
-- Quem fez a ação não é notificado.
create or replace function public.fn_notificar(p_empresa uuid, p_obra uuid, p_destinos uuid[], p_modulo text,
  p_tipo text, p_titulo text, p_texto text, p_rota text, p_tabela text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ant text := coalesce(current_setting('app.sistema', true), '');
begin
  if p_destinos is null or cardinality(p_destinos) = 0 then return; end if;
  perform set_config('app.sistema', 'on', true);
  insert into public.notificacoes (empresa_id, membro_id, obra_id, tipo, titulo, texto, rota, origem_tabela, origem_id)
  select p_empresa, d, p_obra, p_tipo, left(p_titulo, 200), left(p_texto, 500), p_rota, p_tabela, p_id
    from (select distinct unnest(p_destinos) d) x
    join public.membros m on m.id = x.d and m.empresa_id = p_empresa and m.ativo
   where (auth.uid() is null or m.user_id is distinct from auth.uid())
     and public.fn_membro_pode(d, 'notificacoes', 'ver')
     and (p_modulo is null or public.fn_membro_pode(d, p_modulo, 'ver'))
     and public.fn_membro_ve_obra(d, p_obra)
  on conflict (membro_id, tipo, origem_id) do update
    set titulo = excluded.titulo, texto = excluded.texto, rota = excluded.rota, lida_em = null, criado_em = now();
  perform set_config('app.sistema', v_ant, true);
end $$;
revoke execute on function public.fn_notificar(uuid, uuid, uuid[], text, text, text, text, text, text, uuid) from public, authenticated, anon;

create or replace function public.fn_nome_obra(p_obra uuid) returns text
language sql stable security definer set search_path = '' as $$ select coalesce((select nome from public.obras where id = p_obra), '') $$;
revoke execute on function public.fn_nome_obra(uuid) from public, authenticated, anon;

-- ---------------------------------------------------------------------------
-- Eventos que geram notificação
-- ---------------------------------------------------------------------------
create or replace function public.tg_notificar_eventos() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_mudou_status boolean := tg_op = 'INSERT' or new.status is distinct from old.status;
  v_obra text := public.fn_nome_obra(new.obra_id);
  v_autor uuid[] := public.fn_membro_do_usuario(new.empresa_id, new.criado_por);
begin
  if tg_table_name = 'rdos' and v_mudou_status then
    if new.status = 'aguardando_revisao' then
      perform public.fn_notificar(new.empresa_id, new.obra_id, public.fn_destinos(new.empresa_id, 'rdo', 'aprovar', 'interno'), 'rdo',
        'rdo_revisao', format('RDO nº %s aguardando revisão', new.numero), v_obra, '/rdos/' || new.id, 'rdos', new.id);
    elsif new.status = 'aguardando_aprovacao_cliente' then
      perform public.fn_notificar(new.empresa_id, new.obra_id, public.fn_destinos(new.empresa_id, 'rdo', 'aprovar', 'cliente'), 'rdo',
        'rdo_aprovacao', format('RDO nº %s aguardando sua aprovação', new.numero), v_obra, '/rdos/' || new.id, 'rdos', new.id);
    elsif new.status in ('devolvido', 'aprovado', 'reprovado') then
      perform public.fn_notificar(new.empresa_id, new.obra_id, v_autor, 'rdo', 'rdo_retorno',
        format('RDO nº %s: %s', new.numero, replace(new.status, '_', ' ')), coalesce(new.motivo_status, v_obra), '/rdos/' || new.id, 'rdos', new.id);
    end if;

  elsif tg_table_name = 'medicoes' and v_mudou_status then
    if new.status = 'enviada' then
      perform public.fn_notificar(new.empresa_id, new.obra_id, public.fn_destinos(new.empresa_id, 'medicoes', 'aprovar'), 'medicoes',
        'medicao_aprovacao', format('Medição nº %s aguardando aprovação', new.numero), v_obra, '/medicoes', 'medicoes', new.id);
    elsif new.status in ('aprovada', 'reprovada') then
      perform public.fn_notificar(new.empresa_id, new.obra_id, v_autor, 'medicoes', 'medicao_retorno',
        format('Medição nº %s %s', new.numero, new.status), coalesce(new.motivo_status, v_obra), '/medicoes', 'medicoes', new.id);
    end if;

  elsif tg_table_name = 'pedidos_compra' and v_mudou_status then
    if new.status = 'aguardando_aprovacao' then
      perform public.fn_notificar(new.empresa_id, new.obra_id, public.fn_destinos(new.empresa_id, 'compras', 'aprovar', 'interno'), 'compras',
        'pedido_aprovacao', format('Pedido %s aguardando aprovação', coalesce(new.codigo, '')), v_obra, '/compras', 'pedidos_compra', new.id);
    elsif new.status in ('aprovado', 'reprovado') then
      perform public.fn_notificar(new.empresa_id, new.obra_id, v_autor, 'compras', 'pedido_retorno',
        format('Pedido %s %s', coalesce(new.codigo, ''), new.status), coalesce(new.motivo_status, v_obra), '/compras', 'pedidos_compra', new.id);
    end if;

  elsif tg_table_name = 'solicitacoes' and v_mudou_status then
    if new.status = 'aberta' then
      perform public.fn_notificar(new.empresa_id, new.obra_id, public.fn_destinos(new.empresa_id, 'solicitacoes', 'aprovar', 'interno'), 'solicitacoes',
        'solicitacao_aprovacao', format('Solicitação nº %s: %s', new.numero, new.titulo), v_obra, '/solicitacoes', 'solicitacoes', new.id);
    elsif new.status in ('aprovada', 'reprovada', 'atendida') then
      perform public.fn_notificar(new.empresa_id, new.obra_id, v_autor, 'solicitacoes', 'solicitacao_retorno',
        format('Solicitação nº %s %s', new.numero, new.status), coalesce(new.motivo_status, new.titulo), '/solicitacoes', 'solicitacoes', new.id);
    end if;

  elsif tg_table_name = 'permissoes_trabalho' and v_mudou_status then
    if new.status = 'solicitada' then
      perform public.fn_notificar(new.empresa_id, new.obra_id, public.fn_destinos(new.empresa_id, 'seguranca', 'aprovar', 'interno'), 'seguranca',
        'pt_liberacao', format('PT nº %s aguardando liberação', new.numero), v_obra, '/seguranca?aba=pt', 'permissoes_trabalho', new.id);
    elsif new.status = 'liberada' then
      perform public.fn_notificar(new.empresa_id, new.obra_id, v_autor, 'seguranca', 'pt_retorno',
        format('PT nº %s liberada', new.numero), v_obra, '/seguranca?aba=pt', 'permissoes_trabalho', new.id);
    end if;

  elsif tg_table_name = 'ordens_servico' then
    if new.responsavel_id is not null and (tg_op = 'INSERT' or new.responsavel_id is distinct from old.responsavel_id) then
      perform public.fn_notificar(new.empresa_id, new.obra_id, array[new.responsavel_id], 'os',
        'os_atribuida', format('OS nº %s atribuída a você: %s', new.numero, new.titulo), v_obra, '/os/' || new.id, 'ordens_servico', new.id);
    end if;
    if v_mudou_status and new.status = 'finalizada' then
      perform public.fn_notificar(new.empresa_id, new.obra_id, public.fn_destinos(new.empresa_id, 'os', 'aprovar', 'interno'), 'os',
        'os_aprovacao', format('OS nº %s finalizada, aguardando aprovação', new.numero), v_obra, '/os/' || new.id, 'ordens_servico', new.id);
    end if;

  elsif tg_table_name = 'atividades' then
    if new.responsavel_id is not null and (tg_op = 'INSERT' or new.responsavel_id is distinct from old.responsavel_id) then
      perform public.fn_notificar(new.empresa_id, new.obra_id, array[new.responsavel_id], 'atividades',
        'atividade_atribuida', format('Atividade atribuída a você: %s', new.titulo), v_obra, '/atividades/' || new.id, 'atividades', new.id);
    end if;

  elsif tg_table_name = 'ocorrencias' then
    if new.responsavel_id is not null and (tg_op = 'INSERT' or new.responsavel_id is distinct from old.responsavel_id) then
      perform public.fn_notificar(new.empresa_id, new.obra_id, array[new.responsavel_id], 'ocorrencias',
        'ocorrencia_atribuida', format('Ocorrência nº %s sob sua responsabilidade: %s', new.numero, new.titulo), v_obra, '/ocorrencias/' || new.id, 'ocorrencias', new.id);
    end if;
  end if;
  return null;
end $$;

create trigger tg_notificar after insert or update of status on public.rdos for each row execute function public.tg_notificar_eventos();
create trigger tg_notificar after insert or update of status on public.medicoes for each row execute function public.tg_notificar_eventos();
create trigger tg_notificar after insert or update of status on public.pedidos_compra for each row execute function public.tg_notificar_eventos();
create trigger tg_notificar after insert or update of status on public.solicitacoes for each row execute function public.tg_notificar_eventos();
create trigger tg_notificar after insert or update of status on public.permissoes_trabalho for each row execute function public.tg_notificar_eventos();
create trigger tg_notificar after insert or update of status, responsavel_id on public.ordens_servico for each row execute function public.tg_notificar_eventos();
create trigger tg_notificar after insert or update of responsavel_id on public.atividades for each row execute function public.tg_notificar_eventos();
create trigger tg_notificar after insert or update of responsavel_id on public.ocorrencias for each row execute function public.tg_notificar_eventos();
