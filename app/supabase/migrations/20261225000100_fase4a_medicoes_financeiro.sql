-- =============================================================================
-- FASE 4A — Medições (planilha contratual e boletins) e financeiro da obra
--
-- * Planilha contratual por obra (itens com unidade, quantidade e preço).
-- * Medição por período: rascunho → enviada → aprovada/reprovada → faturada.
--   O acumulado medido não passa do contratado (aditivo = novo item).
--   Valores (bruto, retenção, líquido) calculados no servidor.
-- * Lançamentos financeiros por obra (a pagar / a receber), com liquidação.
--   Pedido de compra aprovado gera a conta a pagar; medição faturada gera a
--   conta a receber. Nada é apagado: cancelar exige motivo.
-- =============================================================================

create table public.contrato_itens (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id uuid not null references public.obras(id),
  codigo text check (length(codigo) <= 30),
  descricao text not null check (length(trim(descricao)) between 2 and 300),
  unidade text not null check (length(trim(unidade)) between 1 and 10),
  quantidade numeric(14,3) not null check (quantidade > 0),
  preco_unitario numeric(14,2) not null check (preco_unitario >= 0),
  ordem numeric not null default 0,
  aditivo boolean not null default false,
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1
);
create index contrato_itens_obra_idx on public.contrato_itens (obra_id);
create index contrato_itens_empresa_idx on public.contrato_itens (empresa_id);

create table public.medicoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id uuid not null references public.obras(id),
  numero int,
  periodo_inicio date not null,
  periodo_fim date not null,
  retencao_percentual numeric(5,2) not null default 0 check (retencao_percentual between 0 and 30),
  valor_bruto numeric(14,2) not null default 0,
  valor_retencao numeric(14,2) not null default 0,
  valor_liquido numeric(14,2) not null default 0,
  status text not null default 'rascunho' check (status in ('rascunho','enviada','aprovada','reprovada','faturada','cancelada')),
  motivo_status text,
  enviada_em timestamptz, aprovada_por uuid, aprovada_em timestamptz,
  observacoes text check (length(observacoes) <= 2000),
  historico jsonb not null default '[]'::jsonb,
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1,
  check (periodo_fim >= periodo_inicio)
);
create index medicoes_obra_idx on public.medicoes (obra_id);
create index medicoes_empresa_idx on public.medicoes (empresa_id);

create table public.medicao_itens (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id uuid not null references public.obras(id),
  medicao_id uuid not null references public.medicoes(id),
  contrato_item_id uuid not null references public.contrato_itens(id),
  quantidade numeric(14,3) not null check (quantidade >= 0),
  observacao text check (length(observacao) <= 500),
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1,
  unique (medicao_id, contrato_item_id)
);
create index medicao_itens_empresa_idx on public.medicao_itens (empresa_id);
create index medicao_itens_item_idx on public.medicao_itens (contrato_item_id);

create table public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id uuid not null references public.obras(id),
  natureza text not null check (natureza in ('pagar','receber')),
  categoria text not null check (categoria in ('material','mao_de_obra','equipamento','servico','administrativo','imposto','medicao','outros')),
  descricao text not null check (length(trim(descricao)) between 2 and 300),
  valor numeric(14,2) not null check (valor > 0),
  competencia date not null,
  vencimento date,
  situacao text not null default 'aberto' check (situacao in ('previsto','aberto','liquidado','cancelado')),
  data_liquidacao date,
  valor_liquidado numeric(14,2) check (valor_liquidado >= 0),
  documento text check (length(documento) <= 60),
  fornecedor_id uuid references public.fornecedores(id),
  origem_tipo text check (origem_tipo in ('pedido','medicao')),
  origem_id uuid,
  motivo_status text,
  observacoes text check (length(observacoes) <= 2000),
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1
);
create unique index lancamentos_origem_uk on public.lancamentos (origem_tipo, origem_id) where origem_id is not null and situacao <> 'cancelado';
create index lancamentos_obra_idx on public.lancamentos (obra_id);
create index lancamentos_empresa_idx on public.lancamentos (empresa_id);

-- -----------------------------------------------------------------------------
-- Funções
-- -----------------------------------------------------------------------------
create or replace function public.fn_medido_acumulado(p_item uuid, p_exceto uuid default null)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(mi.quantidade), 0) from public.medicao_itens mi join public.medicoes m on m.id = mi.medicao_id
   where mi.contrato_item_id = p_item and m.status not in ('reprovada','cancelada') and (p_exceto is null or m.id <> p_exceto)
$$;

create or replace function public.fn_valor_medicao(p_medicao uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(round(sum(mi.quantidade * ci.preco_unitario), 2), 0)
    from public.medicao_itens mi join public.contrato_itens ci on ci.id = mi.contrato_item_id where mi.medicao_id = p_medicao
$$;

-- -----------------------------------------------------------------------------
-- Regras
-- -----------------------------------------------------------------------------
create or replace function public.tg_contrato_itens_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Somente usuários internos editam a planilha contratual' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' then
    if new.obra_id <> old.obra_id then raise exception 'Campos de controle não podem ser alterados' using errcode = '42501'; end if;
    if (new.quantidade, new.preco_unitario, new.unidade) is distinct from (old.quantidade, old.preco_unitario, old.unidade)
       and exists (select 1 from public.medicao_itens mi join public.medicoes m on m.id = mi.medicao_id where mi.contrato_item_id = new.id and m.status in ('aprovada','faturada') and mi.quantidade > 0) then
      raise exception 'Item já medido em medição aprovada: quantidade, unidade e preço não mudam (lance um aditivo)' using errcode = '23514';
    end if;
    if new.quantidade < public.fn_medido_acumulado(new.id) then raise exception 'Quantidade menor que o já medido' using errcode = '23514'; end if;
    if new.arquivado_em is not null and old.arquivado_em is null and public.fn_medido_acumulado(new.id) > 0 then
      raise exception 'Item com medição não pode ser arquivado' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create or replace function public.tg_medicoes_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_tipo text; v_ok boolean;
begin
  if tg_op = 'INSERT' and new.numero is null then new.numero := public.fn_proximo_numero_obra(new.empresa_id, new.obra_id, 'medicao'); end if;
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' or current_setting('app.sistema', true) = 'on' then return new; end if;
  v_tipo := public.fn_tipo_perfil(new.empresa_id);
  if tg_op = 'INSERT' then
    if v_tipo <> 'interno' then raise exception 'Sem permissão' using errcode = '42501'; end if;
    if new.status <> 'rascunho' then raise exception 'A medição nasce como rascunho' using errcode = '23514'; end if;
    new.valor_bruto := 0; new.valor_retencao := 0; new.valor_liquido := 0;
  else
    if (new.obra_id, new.numero) is distinct from (old.obra_id, old.numero) then
      raise exception 'Campos de controle não podem ser alterados' using errcode = '42501';
    end if;
    new.valor_bruto := old.valor_bruto; new.valor_retencao := old.valor_retencao; new.valor_liquido := old.valor_liquido;
    if new.status <> old.status then
      v_ok := case
        when old.status in ('rascunho') and new.status = 'enviada' then v_tipo = 'interno' and public.fn_tem_permissao(new.empresa_id, 'medicoes', 'editar')
        when old.status = 'enviada' and new.status in ('aprovada','reprovada') then public.fn_tem_permissao(new.empresa_id, 'medicoes', 'aprovar')
        when old.status = 'reprovada' and new.status = 'rascunho' then v_tipo = 'interno'
        when old.status = 'aprovada' and new.status = 'faturada' then v_tipo = 'interno' and (public.fn_tem_permissao(new.empresa_id, 'financeiro', 'editar') or public.fn_tem_permissao(new.empresa_id, 'financeiro', 'criar'))
        when old.status in ('rascunho','enviada') and new.status = 'cancelada' then v_tipo = 'interno' and public.fn_tem_permissao(new.empresa_id, 'medicoes', 'editar')
        else false end;
      if not v_ok then raise exception 'Mudança de situação não permitida: % → %', old.status, new.status using errcode = '42501'; end if;
      if new.status in ('reprovada','cancelada') and coalesce(length(trim(new.motivo_status)), 0) < 5 then raise exception 'Informe o motivo' using errcode = '23514'; end if;
      if new.status = 'enviada' then
        -- valores congelados no envio (calculados no servidor a partir dos itens)
        new.valor_bruto := public.fn_valor_medicao(new.id);
        if new.valor_bruto <= 0 then raise exception 'Medição sem valor: lance as quantidades antes de enviar' using errcode = '23514'; end if;
        new.valor_retencao := round(new.valor_bruto * new.retencao_percentual / 100, 2);
        new.valor_liquido := new.valor_bruto - new.valor_retencao;
        new.enviada_em := now();
      end if;
      if new.status in ('aprovada','reprovada') then new.aprovada_por := auth.uid(); new.aprovada_em := now(); end if;
      if new.status = 'rascunho' then new.aprovada_por := null; new.aprovada_em := null; new.enviada_em := null; end if;
      new.historico := old.historico || jsonb_build_object('de', old.status, 'para', new.status, 'em', now(), 'por', auth.uid(), 'motivo', new.motivo_status);
    elsif old.status not in ('rascunho') and new.arquivado_em is not distinct from old.arquivado_em then
      raise exception 'Medição enviada não pode ser alterada' using errcode = '42501';
    elsif v_tipo <> 'interno' or not public.fn_tem_permissao(new.empresa_id, 'medicoes', 'editar') then
      raise exception 'Sem permissão' using errcode = '42501';
    end if;
  end if;
  -- períodos não se sobrepõem
  if exists (select 1 from public.medicoes m where m.obra_id = new.obra_id and m.id <> new.id and m.status not in ('reprovada','cancelada')
             and daterange(m.periodo_inicio, m.periodo_fim, '[]') && daterange(new.periodo_inicio, new.periodo_fim, '[]')) and new.status not in ('reprovada','cancelada') then
    raise exception 'O período se sobrepõe a outra medição desta obra' using errcode = '23514';
  end if;
  return new;
end $$;

create or replace function public.tg_medicoes_depois()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'faturada' and old.status <> 'faturada' and new.valor_liquido > 0 then
    perform set_config('app.sistema', 'on', true);
    insert into public.lancamentos (empresa_id, obra_id, natureza, categoria, descricao, valor, competencia, vencimento, situacao, origem_tipo, origem_id, criado_por)
    values (new.empresa_id, new.obra_id, 'receber', 'medicao', 'Medição nº ' || new.numero || ' (' || to_char(new.periodo_inicio, 'DD/MM/YYYY') || ' a ' || to_char(new.periodo_fim, 'DD/MM/YYYY') || ')',
            new.valor_liquido, new.periodo_fim, public.fn_hoje_br() + 30, 'aberto', 'medicao', new.id, auth.uid());
    perform set_config('app.sistema', 'off', true);
  end if;
  return null;
end $$;

create or replace function public.tg_medicao_itens_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare m public.medicoes; ci public.contrato_itens; v_acum numeric;
begin
  select * into m from public.medicoes where id = new.medicao_id and empresa_id = new.empresa_id;
  if not found then raise exception 'Medição não encontrada' using errcode = '23503'; end if;
  select * into ci from public.contrato_itens where id = new.contrato_item_id and obra_id = m.obra_id;
  if not found then raise exception 'O item não é da planilha desta obra' using errcode = '23514'; end if;
  new.obra_id := m.obra_id;
  if auth.uid() is not null then
    if m.status <> 'rascunho' then raise exception 'Só se altera medição em rascunho' using errcode = '42501'; end if;
    if public.fn_tipo_perfil(new.empresa_id) <> 'interno' or not public.fn_tem_permissao(new.empresa_id, 'medicoes', 'editar') then raise exception 'Sem permissão' using errcode = '42501'; end if;
    if tg_op = 'UPDATE' and (new.medicao_id, new.contrato_item_id) is distinct from (old.medicao_id, old.contrato_item_id) then raise exception 'Campos de controle não podem ser alterados' using errcode = '42501'; end if;
  end if;
  v_acum := public.fn_medido_acumulado(new.contrato_item_id, new.medicao_id) + new.quantidade;
  if v_acum > ci.quantidade then
    raise exception 'Acumulado (%) passaria do contratado (%) no item %: lance um aditivo', v_acum, ci.quantidade, coalesce(ci.codigo, ci.descricao) using errcode = '23514';
  end if;
  return new;
end $$;

create or replace function public.tg_lancamentos_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' or current_setting('app.sistema', true) = 'on' then return new; end if;
  if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if new.fornecedor_id is not null and not exists (select 1 from public.fornecedores f where f.id = new.fornecedor_id and f.empresa_id = new.empresa_id) then
    raise exception 'Fornecedor não pertence à empresa' using errcode = '23503';
  end if;
  if tg_op = 'INSERT' then
    if new.origem_id is not null then raise exception 'Lançamentos de pedido e medição são gerados pelo sistema' using errcode = '42501'; end if;
    if new.situacao = 'liquidado' and (new.data_liquidacao is null or new.valor_liquidado is null) then raise exception 'Informe data e valor da liquidação' using errcode = '23514'; end if;
    if new.situacao = 'cancelado' then raise exception 'Lançamento não nasce cancelado' using errcode = '23514'; end if;
  else
    if (new.obra_id, new.natureza, new.origem_tipo, new.origem_id) is distinct from (old.obra_id, old.natureza, old.origem_tipo, old.origem_id) then raise exception 'Campos de controle não podem ser alterados' using errcode = '42501'; end if;
    if old.origem_id is not null and (new.valor, new.categoria) is distinct from (old.valor, old.categoria) then raise exception 'Valor de lançamento gerado por pedido ou medição não muda aqui' using errcode = '42501'; end if;
    if old.situacao = 'cancelado' then raise exception 'Lançamento cancelado não pode ser alterado' using errcode = '42501'; end if;
    if old.situacao = 'liquidado' and new.situacao = 'liquidado' and (new.valor, new.data_liquidacao, new.valor_liquidado) is distinct from (old.valor, old.data_liquidacao, old.valor_liquidado) then
      raise exception 'Lançamento liquidado: estorne a liquidação antes de alterar' using errcode = '42501';
    end if;
    if new.situacao <> old.situacao then
      if new.situacao = 'liquidado' then
        if new.data_liquidacao is null or new.valor_liquidado is null then raise exception 'Informe data e valor da liquidação' using errcode = '23514'; end if;
        if new.data_liquidacao > public.fn_hoje_br() then raise exception 'Data de liquidação futura' using errcode = '23514'; end if;
      elsif old.situacao = 'liquidado' then
        if coalesce(length(trim(new.motivo_status)), 0) < 5 or new.motivo_status is not distinct from old.motivo_status then raise exception 'Informe o motivo do estorno da liquidação' using errcode = '23514'; end if;
        new.data_liquidacao := null; new.valor_liquidado := null;
      end if;
      if new.situacao = 'cancelado' and coalesce(length(trim(new.motivo_status)), 0) < 5 then raise exception 'Informe o motivo do cancelamento' using errcode = '23514'; end if;
    end if;
  end if;
  return new;
end $$;

-- Pedido aprovado gera conta a pagar; pedido cancelado cancela a conta ainda não paga
create or replace function public.tg_pedidos_financeiro()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'aprovado' and old.status = 'aguardando_aprovacao' and coalesce(new.valor_total, 0) > 0 then
    perform set_config('app.sistema', 'on', true);
    insert into public.lancamentos (empresa_id, obra_id, natureza, categoria, descricao, valor, competencia, vencimento, situacao, fornecedor_id, origem_tipo, origem_id, criado_por)
    values (new.empresa_id, new.obra_id, 'pagar', 'material', 'Pedido ' || coalesce(new.codigo, '') , new.valor_total, public.fn_hoje_br(),
            coalesce(new.previsao_entrega, public.fn_hoje_br()) + 30, 'aberto', new.fornecedor_id, 'pedido', new.id, auth.uid())
    on conflict do nothing;
    perform set_config('app.sistema', 'off', true);
  elsif new.status = 'cancelado' and old.status <> 'cancelado' then
    perform set_config('app.sistema', 'on', true);
    update public.lancamentos set situacao = 'cancelado', motivo_status = 'Pedido cancelado: ' || coalesce(new.motivo_status, '')
     where origem_tipo = 'pedido' and origem_id = new.id and situacao in ('previsto','aberto');
    perform set_config('app.sistema', 'off', true);
  end if;
  return null;
end $$;

-- -----------------------------------------------------------------------------
-- Gatilhos
-- -----------------------------------------------------------------------------
create trigger a_carimbo before insert or update on public.contrato_itens for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.contrato_itens for each row execute function public.tg_contrato_itens_regras();
create trigger c_arquivamento before update on public.contrato_itens for each row execute function public.tg_arquivamento('medicoes');
create trigger e_consistencia before insert or update on public.contrato_itens for each row execute function public.tg_filho_obra_consistencia();
create trigger z_auditoria after insert or update or delete on public.contrato_itens for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.medicoes for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.medicoes for each row execute function public.tg_medicoes_regras();
create trigger c_arquivamento before update on public.medicoes for each row execute function public.tg_arquivamento('medicoes');
create trigger e_consistencia before insert or update on public.medicoes for each row execute function public.tg_filho_obra_consistencia();
create trigger x_depois after update on public.medicoes for each row execute function public.tg_medicoes_depois();
create trigger z_auditoria after insert or update or delete on public.medicoes for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.medicao_itens for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.medicao_itens for each row execute function public.tg_medicao_itens_regras();
create trigger z_auditoria after insert or update or delete on public.medicao_itens for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.lancamentos for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.lancamentos for each row execute function public.tg_lancamentos_regras();
create trigger c_arquivamento before update on public.lancamentos for each row execute function public.tg_arquivamento('financeiro');
create trigger e_consistencia before insert or update on public.lancamentos for each row execute function public.tg_filho_obra_consistencia();
create trigger z_auditoria after insert or update or delete on public.lancamentos for each row execute function public.tg_auditoria();

create trigger y_financeiro after update on public.pedidos_compra for each row execute function public.tg_pedidos_financeiro();

-- -----------------------------------------------------------------------------
-- RLS (sem DELETE). Cliente vê a planilha e as medições enviadas das suas obras.
-- -----------------------------------------------------------------------------
alter table public.contrato_itens enable row level security;
alter table public.medicoes enable row level security;
alter table public.medicao_itens enable row level security;
alter table public.lancamentos enable row level security;

create policy ci_sel on public.contrato_itens for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'medicoes', 'ver') and public.fn_pode_ver_obra_id(obra_id) and public.fn_tipo_perfil(empresa_id) in ('interno','cliente'));
create policy ci_ins on public.contrato_itens for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'medicoes', 'editar') and public.fn_pode_ver_obra_id(obra_id));
create policy ci_upd on public.contrato_itens for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'medicoes', 'editar') and public.fn_pode_ver_obra_id(obra_id))
  with check (public.fn_pode_ver_obra_id(obra_id));

create policy me_sel on public.medicoes for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'medicoes', 'ver') and public.fn_pode_ver_obra_id(obra_id)
         and (public.fn_tipo_perfil(empresa_id) = 'interno' or public.fn_tipo_perfil(empresa_id) = 'cliente' and status not in ('rascunho','cancelada')));
create policy me_ins on public.medicoes for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'medicoes', 'editar') and public.fn_pode_ver_obra_id(obra_id));
create policy me_upd on public.medicoes for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'medicoes', 'ver') and public.fn_pode_ver_obra_id(obra_id)
         and (public.fn_tipo_perfil(empresa_id) = 'interno' or status = 'enviada'))
  with check (public.fn_pode_ver_obra_id(obra_id));

create policy mi_sel on public.medicao_itens for select to authenticated
  using (exists (select 1 from public.medicoes m where m.id = medicao_id));
create policy mi_ins on public.medicao_itens for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'medicoes', 'editar') and public.fn_pode_ver_obra_id(obra_id));
create policy mi_upd on public.medicao_itens for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'medicoes', 'editar') and public.fn_pode_ver_obra_id(obra_id))
  with check (public.fn_pode_ver_obra_id(obra_id));

create policy la_sel on public.lancamentos for select to authenticated
  using (public.fn_interno_com(empresa_id, array['financeiro']) and public.fn_pode_ver_obra_id(obra_id));
create policy la_ins on public.lancamentos for insert to authenticated
  with check ((public.fn_tem_permissao(empresa_id, 'financeiro', 'criar') or public.fn_tem_permissao(empresa_id, 'financeiro', 'editar')) and public.fn_pode_ver_obra_id(obra_id));
create policy la_upd on public.lancamentos for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'financeiro', 'editar') and public.fn_pode_ver_obra_id(obra_id))
  with check (public.fn_pode_ver_obra_id(obra_id));

grant select, insert, update on public.contrato_itens, public.medicoes, public.medicao_itens, public.lancamentos to authenticated;
grant execute on function public.fn_medido_acumulado(uuid, uuid), public.fn_valor_medicao(uuid) to authenticated;
