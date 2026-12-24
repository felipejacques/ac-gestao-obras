-- =============================================================================
-- FASE 3C — Equipamentos, materiais e estoque, solicitações, compras e fornecedores
--
-- * Fornecedores com CPF/CNPJ conferido e avaliação.
-- * Equipamentos (próprios ou locados) com alocação por obra, leituras de
--   horímetro/km e plano de manutenção por data, horas ou km. Os eventos são
--   imutáveis: correção se faz com novo evento.
-- * Catálogo de materiais e movimentos de estoque por obra. Movimento é
--   imutável; corrige-se com estorno. Saldo negativo só com justificativa.
--   Transferência entre obras gera a entrada no destino no próprio servidor.
-- * Solicitações (material, serviço, equipamento) com aprovação.
-- * Pedidos de compra com cotações, aprovação e recebimento parcial/total, que
--   gera entrada no estoque e atualiza a situação do pedido.
-- * Sem DELETE.
-- =============================================================================

create or replace function public.fn_cnpj_valido(p text)
returns boolean language plpgsql immutable set search_path = '' as $$
declare d int[]; s int; r int; i int; w int[] := array[5,4,3,2,9,8,7,6,5,4,3,2];
begin
  if p !~ '^\d{14}$' or p ~ '^(\d)\1{13}$' then return false; end if;
  d := array(select substr(p, g, 1)::int from generate_series(1, 14) g);
  s := 0; for i in 1..12 loop s := s + d[i] * w[i]; end loop;
  r := s % 11; r := case when r < 2 then 0 else 11 - r end;
  if r <> d[13] then return false; end if;
  w := array[6] || w; s := 0; for i in 1..13 loop s := s + d[i] * w[i]; end loop;
  r := s % 11; r := case when r < 2 then 0 else 11 - r end;
  return r = d[14];
end $$;

-- -----------------------------------------------------------------------------
-- Tabelas
-- -----------------------------------------------------------------------------
create table public.fornecedores (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  tipo_pessoa text not null default 'PJ' check (tipo_pessoa in ('PF','PJ')),
  documento text check (documento ~ '^\d{11}$|^\d{14}$'),
  nome text not null check (length(trim(nome)) between 2 and 150),
  nome_fantasia text check (length(nome_fantasia) <= 150),
  categorias text[] not null default '{}',
  contato text check (length(contato) <= 100),
  telefone text check (length(telefone) <= 20),
  email text check (length(email) <= 150),
  cidade text check (length(cidade) <= 100),
  uf text check (uf ~ '^[A-Z]{2}$'),
  avaliacao smallint check (avaliacao between 1 and 5),
  ativo boolean not null default true,
  observacoes text check (length(observacoes) <= 2000),
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1
);
create unique index fornecedores_doc_uk on public.fornecedores (empresa_id, documento) where documento is not null and arquivado_em is null;
create index fornecedores_empresa_idx on public.fornecedores (empresa_id);

create table public.equipamentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  codigo text,
  nome text not null check (length(trim(nome)) between 2 and 150),
  categoria text check (length(categoria) <= 80),
  marca text check (length(marca) <= 80),
  modelo text check (length(modelo) <= 80),
  identificacao text check (length(identificacao) <= 60), -- placa, chassi ou nº de série
  propriedade text not null default 'proprio' check (propriedade in ('proprio','locado')),
  fornecedor_id uuid references public.fornecedores(id),
  obra_id uuid references public.obras(id),
  situacao text not null default 'disponivel' check (situacao in ('disponivel','em_uso','manutencao','inativo')),
  controla text not null default 'nenhum' check (controla in ('nenhum','horimetro','km')),
  leitura_atual numeric(12,1) not null default 0 check (leitura_atual >= 0),
  plano_manutencao jsonb not null default '[]'::jsonb check (jsonb_typeof(plano_manutencao) = 'array' and jsonb_array_length(plano_manutencao) <= 30),
  observacoes text check (length(observacoes) <= 2000),
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1
);
create index equipamentos_empresa_idx on public.equipamentos (empresa_id);

create table public.equipamento_eventos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  equipamento_id uuid not null references public.equipamentos(id),
  tipo text not null check (tipo in ('leitura','preventiva','corretiva','alocacao','devolucao','abastecimento','situacao')),
  data date not null,
  leitura numeric(12,1) check (leitura >= 0),
  obra_id uuid references public.obras(id),
  plano_item text check (length(plano_item) <= 120),
  situacao text check (situacao in ('disponivel','em_uso','manutencao','inativo')),
  descricao text check (length(descricao) <= 2000),
  custo numeric(14,2) check (custo >= 0),
  litros numeric(10,2) check (litros > 0),
  justificativa text,
  criado_em timestamptz not null default now(), criado_por uuid
);
create index equipamento_eventos_eq_idx on public.equipamento_eventos (equipamento_id, data);
create index equipamento_eventos_empresa_idx on public.equipamento_eventos (empresa_id);

create table public.materiais (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  codigo text check (length(codigo) <= 40),
  nome text not null check (length(trim(nome)) between 2 and 150),
  unidade text not null check (unidade in ('un','m','m²','m³','kg','t','L','sc','cx','pç','rl','gl','lata','barra','par','jg','vb')),
  categoria text check (length(categoria) <= 80),
  estoque_minimo numeric(14,3) not null default 0 check (estoque_minimo >= 0),
  ativo boolean not null default true,
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1
);
create unique index materiais_nome_uk on public.materiais (empresa_id, lower(nome), unidade) where arquivado_em is null;
create index materiais_empresa_idx on public.materiais (empresa_id);

create table public.solicitacoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id uuid not null references public.obras(id),
  numero int,
  tipo text not null default 'material' check (tipo in ('material','servico','equipamento')),
  titulo text not null check (length(trim(titulo)) between 3 and 150),
  itens jsonb not null default '[]'::jsonb check (jsonb_typeof(itens) = 'array' and jsonb_array_length(itens) <= 100),
  necessidade_em date,
  prioridade text not null default 'normal' check (prioridade in ('baixa','normal','alta','urgente')),
  justificativa text check (length(justificativa) <= 2000),
  status text not null default 'aberta' check (status in ('aberta','aprovada','reprovada','em_compra','atendida','cancelada')),
  motivo_status text,
  historico jsonb not null default '[]'::jsonb,
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1
);
create index solicitacoes_obra_idx on public.solicitacoes (obra_id);
create index solicitacoes_empresa_idx on public.solicitacoes (empresa_id);

create table public.pedidos_compra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  codigo text,
  obra_id uuid not null references public.obras(id),
  fornecedor_id uuid references public.fornecedores(id),
  solicitacao_id uuid references public.solicitacoes(id),
  itens jsonb not null default '[]'::jsonb check (jsonb_typeof(itens) = 'array' and jsonb_array_length(itens) <= 200),
  cotacoes jsonb not null default '[]'::jsonb check (jsonb_typeof(cotacoes) = 'array' and jsonb_array_length(cotacoes) <= 20),
  frete numeric(14,2) not null default 0 check (frete >= 0),
  valor_total numeric(14,2),
  condicao_pagamento text check (length(condicao_pagamento) <= 200),
  previsao_entrega date,
  observacoes text check (length(observacoes) <= 2000),
  status text not null default 'rascunho' check (status in ('rascunho','aguardando_aprovacao','aprovado','reprovado','recebido_parcial','recebido','cancelado')),
  motivo_status text,
  aprovado_por uuid, aprovado_em timestamptz,
  historico jsonb not null default '[]'::jsonb,
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1
);
create index pedidos_obra_idx on public.pedidos_compra (obra_id);
create index pedidos_empresa_idx on public.pedidos_compra (empresa_id);

create table public.estoque_movimentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id uuid not null references public.obras(id),
  material_id uuid not null references public.materiais(id),
  tipo text not null check (tipo in ('entrada','saida','transferencia_saida','transferencia_entrada','ajuste_entrada','ajuste_saida','estorno')),
  quantidade numeric(14,3) not null check (quantidade > 0),
  sinal smallint,
  data date not null,
  valor_unitario numeric(14,4) check (valor_unitario >= 0),
  obra_destino_id uuid references public.obras(id),
  pedido_id uuid references public.pedidos_compra(id),
  pedido_item text,
  solicitacao_id uuid references public.solicitacoes(id),
  os_id uuid references public.ordens_servico(id),
  rdo_id uuid references public.rdos(id),
  origem_id uuid references public.estoque_movimentos(id), -- estorno ou par da transferência
  documento text check (length(documento) <= 60), -- nota fiscal, requisição
  aplicacao text check (length(aplicacao) <= 300), -- onde foi aplicado
  justificativa text,
  saldo_negativo boolean not null default false,
  criado_em timestamptz not null default now(), criado_por uuid
);
create index estoque_mov_saldo_idx on public.estoque_movimentos (obra_id, material_id);
create index estoque_mov_empresa_idx on public.estoque_movimentos (empresa_id);
create unique index estoque_estorno_uk on public.estoque_movimentos (origem_id) where tipo = 'estorno';

-- -----------------------------------------------------------------------------
-- Visibilidade
-- -----------------------------------------------------------------------------
create or replace function public.fn_interno_com(p_empresa uuid, p_modulos text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select public.fn_tipo_perfil(p_empresa) = 'interno' and exists (select 1 from unnest(p_modulos) m where public.fn_tem_permissao(p_empresa, m, 'ver'))
$$;

create or replace function public.fn_saldo_estoque(p_obra uuid, p_material uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(quantidade * sinal), 0) from public.estoque_movimentos where obra_id = p_obra and material_id = p_material
$$;

-- -----------------------------------------------------------------------------
-- Regras
-- -----------------------------------------------------------------------------
create or replace function public.tg_fornecedores_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Somente usuários internos cadastram fornecedores' using errcode = '42501'; end if;
  new.documento := nullif(regexp_replace(coalesce(new.documento, ''), '\D', '', 'g'), '');
  if new.documento is not null then
    if new.tipo_pessoa = 'PJ' and not public.fn_cnpj_valido(new.documento) then raise exception 'CNPJ inválido' using errcode = '23514'; end if;
    if new.tipo_pessoa = 'PF' and not public.fn_cpf_valido(new.documento) then raise exception 'CPF inválido' using errcode = '23514'; end if;
  end if;
  new.uf := nullif(upper(trim(coalesce(new.uf, ''))), '');
  return new;
end $$;

create or replace function public.tg_equipamentos_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_p jsonb;
begin
  if tg_op = 'INSERT' and new.codigo is null then new.codigo := public.fn_proximo_codigo(new.empresa_id, 'equipamento', 'EQ'); end if;
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' or current_setting('app.evento_equipamento', true) = 'on' then return new; end if;
  if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Somente usuários internos cadastram equipamentos' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' then
    -- alocação, situação e leitura mudam só por evento
    if (new.obra_id, new.situacao, new.leitura_atual, new.codigo) is distinct from (old.obra_id, old.situacao, old.leitura_atual, old.codigo) then
      raise exception 'Alocação, situação e leitura mudam por um evento do equipamento' using errcode = '42501';
    end if;
  else
    if new.obra_id is not null and not exists (select 1 from public.obras o where o.id = new.obra_id and o.empresa_id = new.empresa_id) then
      raise exception 'Obra não pertence à empresa' using errcode = '23503';
    end if;
    if new.obra_id is not null and new.situacao = 'disponivel' then new.situacao := 'em_uso'; end if;
  end if;
  if new.fornecedor_id is not null and not exists (select 1 from public.fornecedores f where f.id = new.fornecedor_id and f.empresa_id = new.empresa_id) then
    raise exception 'Fornecedor não pertence à empresa' using errcode = '23503';
  end if;
  if new.propriedade = 'locado' and new.fornecedor_id is null then raise exception 'Equipamento locado precisa da locadora (fornecedor)' using errcode = '23514'; end if;
  for v_p in select * from jsonb_array_elements(new.plano_manutencao) loop
    if coalesce(length(trim(v_p->>'descricao')), 0) < 3
       or coalesce((v_p->>'intervalo_dias')::numeric, 0) <= 0 and coalesce((v_p->>'intervalo_leitura')::numeric, 0) <= 0 then
      raise exception 'Item do plano de manutenção precisa de descrição e de intervalo em dias ou em leitura' using errcode = '23514';
    end if;
  end loop;
  return new;
end $$;

create or replace function public.tg_equipamento_eventos_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare e public.equipamentos; v_plano jsonb; v_i int;
begin
  select * into e from public.equipamentos where id = new.equipamento_id and empresa_id = new.empresa_id for update;
  if not found then raise exception 'Equipamento não encontrado' using errcode = '23503'; end if;
  if e.arquivado_em is not null then raise exception 'Equipamento arquivado' using errcode = '23514'; end if;
  if auth.uid() is not null then
    if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Sem permissão' using errcode = '42501'; end if;
    if new.data > public.fn_hoje_br() then raise exception 'Data futura não é permitida' using errcode = '23514'; end if;
  end if;
  if new.obra_id is not null and not exists (select 1 from public.obras o where o.id = new.obra_id and o.empresa_id = new.empresa_id) then
    raise exception 'Obra não pertence à empresa' using errcode = '23503';
  end if;
  if new.tipo = 'alocacao' and new.obra_id is null then raise exception 'Informe a obra da alocação' using errcode = '23514'; end if;
  if new.tipo = 'situacao' and new.situacao is null then raise exception 'Informe a nova situação' using errcode = '23514'; end if;
  if new.tipo = 'abastecimento' and new.litros is null then raise exception 'Informe os litros abastecidos' using errcode = '23514'; end if;
  if new.tipo = 'preventiva' and coalesce(length(trim(new.plano_item)), 0) = 0 then raise exception 'Informe o item do plano atendido' using errcode = '23514'; end if;
  if new.tipo = 'leitura' and new.leitura is null then raise exception 'Informe a leitura' using errcode = '23514'; end if;
  if new.leitura is not null then
    if e.controla = 'nenhum' then raise exception 'Este equipamento não controla horímetro nem km' using errcode = '23514'; end if;
    if new.leitura < e.leitura_atual and coalesce(length(trim(new.justificativa)), 0) < 10 then
      raise exception 'Leitura menor que a atual (%): justifique (troca de painel, erro anterior)', e.leitura_atual using errcode = '23514';
    end if;
  end if;

  perform set_config('app.evento_equipamento', 'on', true);
  v_plano := e.plano_manutencao;
  if new.tipo = 'preventiva' then
    select i - 1 into v_i from jsonb_array_elements(v_plano) with ordinality x(v, i) where x.v->>'descricao' = new.plano_item limit 1;
    if v_i is null then raise exception 'Item do plano não encontrado: %', new.plano_item using errcode = '23514'; end if;
    v_plano := jsonb_set(v_plano, array[v_i::text], (v_plano->v_i) || jsonb_build_object('ultima_data', new.data, 'ultima_leitura', coalesce(new.leitura, e.leitura_atual)));
  end if;
  update public.equipamentos set
    leitura_atual = coalesce(new.leitura, leitura_atual),
    obra_id = case new.tipo when 'alocacao' then new.obra_id when 'devolucao' then null else obra_id end,
    situacao = case new.tipo when 'alocacao' then 'em_uso' when 'devolucao' then 'disponivel' when 'situacao' then new.situacao
                             when 'corretiva' then situacao else situacao end,
    plano_manutencao = v_plano
  where id = e.id;
  perform set_config('app.evento_equipamento', 'off', true);
  return new;
end $$;

create or replace function public.tg_imutavel()
returns trigger language plpgsql as $$
begin
  raise exception 'Registro imutável: corrija com um novo lançamento (estorno ou novo evento)' using errcode = '42501';
end $$;

create or replace function public.tg_materiais_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Somente usuários internos cadastram materiais' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' and new.unidade <> old.unidade and exists (select 1 from public.estoque_movimentos m where m.material_id = new.id) then
    raise exception 'A unidade não pode mudar depois que há movimentos' using errcode = '23514';
  end if;
  return new;
end $$;

create or replace function public.tg_estoque_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_saldo numeric; o public.estoque_movimentos; v_mat public.materiais; v_ped public.pedidos_compra; v_item jsonb; v_rec numeric;
begin
  select * into v_mat from public.materiais where id = new.material_id and empresa_id = new.empresa_id;
  if not found then raise exception 'Material não pertence à empresa' using errcode = '23503'; end if;
  if auth.uid() is not null and current_setting('app.transferencia', true) is distinct from 'on' then
    if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Sem permissão' using errcode = '42501'; end if;
    if new.data > public.fn_hoje_br() then raise exception 'Data futura não é permitida' using errcode = '23514'; end if;
    if new.tipo = 'transferencia_entrada' then raise exception 'A entrada da transferência é gerada pelo sistema' using errcode = '42501'; end if;
    if new.tipo like 'ajuste%' and coalesce(length(trim(new.justificativa)), 0) < 10 then raise exception 'Ajuste de inventário exige justificativa' using errcode = '23514'; end if;
  end if;
  if new.tipo = 'estorno' then
    select * into o from public.estoque_movimentos where id = new.origem_id and empresa_id = new.empresa_id;
    if not found then raise exception 'Movimento a estornar não encontrado' using errcode = '23503'; end if;
    if o.tipo = 'estorno' or o.tipo = 'transferencia_entrada' and current_setting('app.transferencia', true) is distinct from 'on' then raise exception 'Este movimento não pode ser estornado diretamente' using errcode = '23514'; end if;
    if coalesce(length(trim(new.justificativa)), 0) < 10 then raise exception 'Estorno exige justificativa' using errcode = '23514'; end if;
    new.obra_id := o.obra_id; new.material_id := o.material_id; new.quantidade := o.quantidade; new.sinal := -o.sinal; new.pedido_id := o.pedido_id; new.pedido_item := o.pedido_item;
  else
    new.sinal := case when new.tipo in ('entrada','transferencia_entrada','ajuste_entrada') then 1 else -1 end;
  end if;
  if new.tipo = 'transferencia_saida' then
    if new.obra_destino_id is null or new.obra_destino_id = new.obra_id then raise exception 'Informe a obra de destino (diferente da origem)' using errcode = '23514'; end if;
    if not exists (select 1 from public.obras ob where ob.id = new.obra_destino_id and ob.empresa_id = new.empresa_id) then raise exception 'Obra de destino não pertence à empresa' using errcode = '23503'; end if;
  end if;
  if new.pedido_id is not null and new.tipo = 'entrada' then
    select * into v_ped from public.pedidos_compra where id = new.pedido_id and empresa_id = new.empresa_id;
    if not found or v_ped.status not in ('aprovado','recebido_parcial') then raise exception 'Só se recebe pedido aprovado' using errcode = '23514'; end if;
    if v_ped.obra_id <> new.obra_id then raise exception 'O recebimento deve ser na obra do pedido' using errcode = '23514'; end if;
    select x into v_item from jsonb_array_elements(v_ped.itens) x where x->>'id' = new.pedido_item;
    if v_item is null then raise exception 'Item do pedido não encontrado' using errcode = '23514'; end if;
    if (v_item->>'material_id') is distinct from new.material_id::text then raise exception 'O material recebido não é o do item do pedido' using errcode = '23514'; end if;
    select coalesce(sum(quantidade * sinal), 0) into v_rec from public.estoque_movimentos where pedido_id = new.pedido_id and pedido_item = new.pedido_item;
    if v_rec + new.quantidade > (v_item->>'quantidade')::numeric and coalesce(length(trim(new.justificativa)), 0) < 10 then
      raise exception 'Quantidade acima do pedido (pendente: %): justifique', (v_item->>'quantidade')::numeric - v_rec using errcode = '23514';
    end if;
    new.valor_unitario := coalesce(new.valor_unitario, (v_item->>'valor_unitario')::numeric);
  end if;
  -- saldo negativo só com justificativa
  if new.sinal < 0 then
    perform pg_advisory_xact_lock(hashtext(new.obra_id::text || new.material_id::text));
    v_saldo := public.fn_saldo_estoque(new.obra_id, new.material_id) - new.quantidade;
    if v_saldo < 0 then
      if coalesce(length(trim(new.justificativa)), 0) < 10 then
        raise exception 'Saldo insuficiente de % (ficaria %): informe a justificativa', v_mat.nome, v_saldo using errcode = '23514';
      end if;
      new.saldo_negativo := true;
    end if;
  end if;
  return new;
end $$;

-- Depois do movimento: gera a entrada da transferência e atualiza a situação do pedido
create or replace function public.tg_estoque_depois()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ped public.pedidos_compra; v_total numeric; v_rec numeric; v_qtd numeric; v_novo text;
begin
  if new.tipo = 'transferencia_saida' then
    perform set_config('app.transferencia', 'on', true);
    insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data, valor_unitario, origem_id, documento, justificativa, criado_por)
    values (new.empresa_id, new.obra_destino_id, new.material_id, 'transferencia_entrada', new.quantidade, new.data, new.valor_unitario, new.id, new.documento, new.justificativa, new.criado_por);
    perform set_config('app.transferencia', 'off', true);
  elsif new.tipo = 'estorno' then
    -- estorno de transferência desfaz também a entrada no destino
    if exists (select 1 from public.estoque_movimentos o where o.id = new.origem_id and o.tipo = 'transferencia_saida') then
      perform set_config('app.transferencia', 'on', true);
      insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data, origem_id, justificativa, criado_por, sinal)
      select t.empresa_id, t.obra_id, t.material_id, 'estorno', t.quantidade, new.data, t.id, new.justificativa, new.criado_por, -1
        from public.estoque_movimentos t where t.origem_id = new.origem_id and t.tipo = 'transferencia_entrada';
      perform set_config('app.transferencia', 'off', true);
    end if;
  end if;
  if new.pedido_id is not null then
    select * into v_ped from public.pedidos_compra where id = new.pedido_id for update;
    select coalesce(sum((x->>'quantidade')::numeric), 0) into v_qtd from jsonb_array_elements(v_ped.itens) x;
    select count(*) filter (where coalesce(r.q, 0) >= (x->>'quantidade')::numeric), count(*) into v_rec, v_total
      from jsonb_array_elements(v_ped.itens) x
      left join lateral (select sum(m.quantidade * m.sinal) q from public.estoque_movimentos m where m.pedido_id = v_ped.id and m.pedido_item = x->>'id') r on true;
    v_novo := case when v_rec = v_total and v_total > 0 then 'recebido'
                   when exists (select 1 from public.estoque_movimentos m where m.pedido_id = v_ped.id group by m.pedido_item having sum(m.quantidade * m.sinal) > 0) then 'recebido_parcial'
                   else 'aprovado' end;
    if v_novo <> v_ped.status and v_ped.status in ('aprovado','recebido_parcial','recebido') then
      perform set_config('app.recebimento', 'on', true);
      update public.pedidos_compra set status = v_novo,
        historico = historico || jsonb_build_object('de', v_ped.status, 'para', v_novo, 'em', now(), 'por', auth.uid(), 'motivo', 'Recebimento no estoque')
      where id = v_ped.id;
      perform set_config('app.recebimento', 'off', true);
      if v_novo = 'recebido' and v_ped.solicitacao_id is not null then
        perform set_config('app.sistema', 'on', true);
        update public.solicitacoes set status = 'atendida',
          historico = historico || jsonb_build_object('de', status, 'para', 'atendida', 'em', now(), 'por', auth.uid(), 'motivo', 'Pedido recebido')
        where id = v_ped.solicitacao_id and status = 'em_compra';
        perform set_config('app.sistema', 'off', true);
      end if;
    end if;
  end if;
  return null;
end $$;

create or replace function public.tg_solicitacoes_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_tipo text; v_ok boolean; v_it jsonb;
begin
  if tg_op = 'INSERT' and new.numero is null then new.numero := public.fn_proximo_numero_obra(new.empresa_id, new.obra_id, 'solicitacao'); end if;
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' or current_setting('app.sistema', true) = 'on' then return new; end if;
  v_tipo := public.fn_tipo_perfil(new.empresa_id);
  for v_it in select * from jsonb_array_elements(new.itens) loop
    if coalesce(length(trim(v_it->>'descricao')), 0) < 2 or coalesce((v_it->>'quantidade')::numeric, 0) <= 0 then
      raise exception 'Cada item precisa de descrição e quantidade maior que zero' using errcode = '23514';
    end if;
  end loop;
  if tg_op = 'INSERT' then
    if new.status <> 'aberta' then raise exception 'A solicitação nasce aberta' using errcode = '23514'; end if;
    if jsonb_array_length(new.itens) = 0 and new.tipo = 'material' then raise exception 'Inclua ao menos um item' using errcode = '23514'; end if;
    return new;
  end if;
  if (new.obra_id, new.numero) is distinct from (old.obra_id, old.numero) then raise exception 'Campos de controle não podem ser alterados' using errcode = '42501'; end if;
  if new.status <> old.status then
    v_ok := case
      when old.status = 'aberta' and new.status in ('aprovada','reprovada') then public.fn_tem_permissao(new.empresa_id, 'solicitacoes', 'aprovar') and v_tipo = 'interno'
      when old.status = 'aprovada' and new.status in ('em_compra','atendida') then v_tipo = 'interno' and (public.fn_tem_permissao(new.empresa_id, 'solicitacoes', 'editar') or public.fn_tem_permissao(new.empresa_id, 'compras', 'criar') or public.fn_tem_permissao(new.empresa_id, 'estoque', 'criar'))
      when old.status = 'em_compra' and new.status = 'atendida' then v_tipo = 'interno'
      when old.status in ('aberta','aprovada') and new.status = 'cancelada' then old.criado_por = auth.uid() or public.fn_tem_permissao(new.empresa_id, 'solicitacoes', 'cancelar')
      when old.status = 'reprovada' and new.status = 'aberta' then old.criado_por = auth.uid()
      else false end;
    if not v_ok then raise exception 'Mudança de situação não permitida: % → %', old.status, new.status using errcode = '42501'; end if;
    if new.status in ('reprovada','cancelada') and coalesce(length(trim(new.motivo_status)), 0) < 5 then raise exception 'Informe o motivo' using errcode = '23514'; end if;
  elsif old.status not in ('aberta') and new.arquivado_em is not distinct from old.arquivado_em then
    raise exception 'Solicitação já analisada não pode ser alterada' using errcode = '42501';
  elsif old.criado_por is distinct from auth.uid() and not public.fn_tem_permissao(new.empresa_id, 'solicitacoes', 'editar') then
    raise exception 'Sem permissão para alterar esta solicitação' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.tg_pedidos_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_it jsonb; v_total numeric := 0; v_ok boolean;
begin
  if tg_op = 'INSERT' and new.codigo is null then new.codigo := public.fn_proximo_codigo(new.empresa_id, 'compra', 'PC'); end if;
  if current_setting('app.recebimento', true) = 'on' then return new; end if;
  -- total calculado no servidor
  for v_it in select * from jsonb_array_elements(new.itens) loop
    if coalesce(length(trim(v_it->>'id')), 0) = 0 or coalesce(length(trim(v_it->>'descricao')), 0) < 2
       or coalesce((v_it->>'quantidade')::numeric, 0) <= 0 or coalesce((v_it->>'valor_unitario')::numeric, -1) < 0 then
      raise exception 'Cada item precisa de identificação, descrição, quantidade e valor unitário' using errcode = '23514';
    end if;
    if v_it->>'material_id' is not null and not exists (select 1 from public.materiais m where m.id = (v_it->>'material_id')::uuid and m.empresa_id = new.empresa_id) then
      raise exception 'Material do item não pertence à empresa' using errcode = '23503';
    end if;
    v_total := v_total + (v_it->>'quantidade')::numeric * (v_it->>'valor_unitario')::numeric;
  end loop;
  new.valor_total := round(v_total + new.frete, 2);
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if new.fornecedor_id is not null and not exists (select 1 from public.fornecedores f where f.id = new.fornecedor_id and f.empresa_id = new.empresa_id) then
    raise exception 'Fornecedor não pertence à empresa' using errcode = '23503';
  end if;
  if new.solicitacao_id is not null and not exists (select 1 from public.solicitacoes s where s.id = new.solicitacao_id and s.obra_id = new.obra_id) then
    raise exception 'A solicitação não é desta obra' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    if new.status not in ('rascunho','aguardando_aprovacao') then raise exception 'O pedido nasce como rascunho' using errcode = '23514'; end if;
  else
    if (new.obra_id, new.codigo) is distinct from (old.obra_id, old.codigo) then raise exception 'Campos de controle não podem ser alterados' using errcode = '42501'; end if;
    if new.status <> old.status then
      v_ok := case
        when old.status = 'rascunho' and new.status = 'aguardando_aprovacao' then true
        when old.status = 'aguardando_aprovacao' and new.status in ('aprovado','reprovado') then public.fn_tem_permissao(new.empresa_id, 'compras', 'aprovar')
        when old.status in ('aguardando_aprovacao','reprovado') and new.status = 'rascunho' then true
        when old.status in ('rascunho','aguardando_aprovacao','aprovado') and new.status = 'cancelado' then public.fn_tem_permissao(new.empresa_id, 'compras', 'cancelar') or public.fn_tem_permissao(new.empresa_id, 'compras', 'aprovar') or old.criado_por = auth.uid()
        else false end;
      if not v_ok then raise exception 'Mudança de situação não permitida: % → %', old.status, new.status using errcode = '42501'; end if;
      if new.status in ('reprovado','cancelado') and coalesce(length(trim(new.motivo_status)), 0) < 5 then raise exception 'Informe o motivo' using errcode = '23514'; end if;
      if new.status = 'cancelado' and exists (select 1 from public.estoque_movimentos m where m.pedido_id = new.id) then raise exception 'Pedido com recebimento não pode ser cancelado' using errcode = '23514'; end if;
      if new.status = 'aguardando_aprovacao' then
        if new.fornecedor_id is null or jsonb_array_length(new.itens) = 0 then raise exception 'Informe fornecedor e itens antes de enviar para aprovação' using errcode = '23514'; end if;
      end if;
      if new.status = 'aprovado' then
        if new.criado_por = auth.uid() and new.valor_total > 0 and not exists (select 1 from public.membros m join public.perfis pf on pf.id = m.perfil_id where m.empresa_id = new.empresa_id and m.user_id = auth.uid() and m.ativo and pf.administrador) then
          raise exception 'Quem criou o pedido não pode aprová-lo' using errcode = '42501';
        end if;
        new.aprovado_por := auth.uid(); new.aprovado_em := now();
      else
        new.aprovado_por := null; new.aprovado_em := null;
      end if;
      if new.status = 'aprovado' and new.solicitacao_id is not null then
        perform set_config('app.sistema', 'on', true);
        update public.solicitacoes set status = 'em_compra', historico = historico || jsonb_build_object('de', status, 'para', 'em_compra', 'em', now(), 'por', auth.uid(), 'motivo', 'Pedido ' || new.codigo)
        where id = new.solicitacao_id and status = 'aprovada';
        perform set_config('app.sistema', 'off', true);
      end if;
    elsif old.status not in ('rascunho','reprovado') and new.arquivado_em is not distinct from old.arquivado_em then
      raise exception 'Pedido enviado para aprovação não pode ser alterado: volte para rascunho' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Gatilhos
-- -----------------------------------------------------------------------------
create trigger a_carimbo before insert or update on public.fornecedores for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.fornecedores for each row execute function public.tg_fornecedores_regras();
create trigger c_arquivamento before update on public.fornecedores for each row execute function public.tg_arquivamento('fornecedores');
create trigger z_auditoria after insert or update or delete on public.fornecedores for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.equipamentos for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.equipamentos for each row execute function public.tg_equipamentos_regras();
create trigger c_arquivamento before update on public.equipamentos for each row execute function public.tg_arquivamento('equipamentos');
create trigger z_auditoria after insert or update or delete on public.equipamentos for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert on public.equipamento_eventos for each row execute function public.tg_carimbo();
create trigger b_regras before insert on public.equipamento_eventos for each row execute function public.tg_equipamento_eventos_regras();
create trigger y_imutavel before update or delete on public.equipamento_eventos for each row execute function public.tg_imutavel();
create trigger z_auditoria after insert on public.equipamento_eventos for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.materiais for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.materiais for each row execute function public.tg_materiais_regras();
create trigger c_arquivamento before update on public.materiais for each row execute function public.tg_arquivamento('estoque');
create trigger z_auditoria after insert or update or delete on public.materiais for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert on public.estoque_movimentos for each row execute function public.tg_carimbo();
create trigger b_regras before insert on public.estoque_movimentos for each row execute function public.tg_estoque_regras();
create trigger e_consistencia before insert on public.estoque_movimentos for each row execute function public.tg_filho_obra_consistencia();
create trigger x_depois after insert on public.estoque_movimentos for each row execute function public.tg_estoque_depois();
create trigger y_imutavel before update or delete on public.estoque_movimentos for each row execute function public.tg_imutavel();
create trigger z_auditoria after insert on public.estoque_movimentos for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.solicitacoes for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.solicitacoes for each row execute function public.tg_solicitacoes_regras();
create trigger c_arquivamento before update on public.solicitacoes for each row execute function public.tg_arquivamento('solicitacoes');
create trigger e_consistencia before insert or update on public.solicitacoes for each row execute function public.tg_filho_obra_consistencia();
create trigger z_auditoria after insert or update or delete on public.solicitacoes for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.pedidos_compra for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.pedidos_compra for each row execute function public.tg_pedidos_regras();
create trigger c_arquivamento before update on public.pedidos_compra for each row execute function public.tg_arquivamento('compras');
create trigger e_consistencia before insert or update on public.pedidos_compra for each row execute function public.tg_filho_obra_consistencia();
create trigger z_auditoria after insert or update or delete on public.pedidos_compra for each row execute function public.tg_auditoria();

-- -----------------------------------------------------------------------------
-- RLS (sem DELETE)
-- -----------------------------------------------------------------------------
alter table public.fornecedores enable row level security;
alter table public.equipamentos enable row level security;
alter table public.equipamento_eventos enable row level security;
alter table public.materiais enable row level security;
alter table public.estoque_movimentos enable row level security;
alter table public.solicitacoes enable row level security;
alter table public.pedidos_compra enable row level security;

create policy fo_sel on public.fornecedores for select to authenticated using (public.fn_interno_com(empresa_id, array['fornecedores','compras','equipamentos']));
create policy fo_ins on public.fornecedores for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'fornecedores', 'criar'));
create policy fo_upd on public.fornecedores for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'fornecedores', 'editar') or public.fn_tem_permissao(empresa_id, 'fornecedores', 'arquivar'))
  with check (public.fn_tem_permissao(empresa_id, 'fornecedores', 'editar') or public.fn_tem_permissao(empresa_id, 'fornecedores', 'arquivar'));

create policy eqp_sel on public.equipamentos for select to authenticated using (public.fn_interno_com(empresa_id, array['equipamentos']));
create policy eqp_ins on public.equipamentos for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'equipamentos', 'criar'));
create policy eqp_upd on public.equipamentos for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'equipamentos', 'editar') or public.fn_tem_permissao(empresa_id, 'equipamentos', 'arquivar'))
  with check (public.fn_tem_permissao(empresa_id, 'equipamentos', 'editar') or public.fn_tem_permissao(empresa_id, 'equipamentos', 'arquivar'));
create policy eqe_sel on public.equipamento_eventos for select to authenticated using (public.fn_interno_com(empresa_id, array['equipamentos']));
create policy eqe_ins on public.equipamento_eventos for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'equipamentos', 'criar') or public.fn_tem_permissao(empresa_id, 'equipamentos', 'editar'));

create policy mat_sel on public.materiais for select to authenticated using (public.fn_interno_com(empresa_id, array['estoque','compras','solicitacoes']));
create policy mat_ins on public.materiais for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'estoque', 'criar') or public.fn_tem_permissao(empresa_id, 'compras', 'criar'));
create policy mat_upd on public.materiais for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'estoque', 'editar') or public.fn_tem_permissao(empresa_id, 'estoque', 'arquivar'))
  with check (public.fn_tem_permissao(empresa_id, 'estoque', 'editar') or public.fn_tem_permissao(empresa_id, 'estoque', 'arquivar'));

create policy mov_sel on public.estoque_movimentos for select to authenticated
  using (public.fn_interno_com(empresa_id, array['estoque','compras']) and public.fn_pode_ver_obra_id(obra_id));
create policy mov_ins on public.estoque_movimentos for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'estoque', 'criar') and public.fn_pode_ver_obra_id(obra_id)
              and (tipo <> 'estorno' or public.fn_tem_permissao(empresa_id, 'estoque', 'cancelar')));

create policy sol_sel on public.solicitacoes for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'solicitacoes', 'ver') and public.fn_pode_ver_obra_id(obra_id)
         and (public.fn_tipo_perfil(empresa_id) = 'interno' or criado_por = auth.uid())
         or public.fn_interno_com(empresa_id, array['compras']) and public.fn_pode_ver_obra_id(obra_id));
create policy sol_ins on public.solicitacoes for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'solicitacoes', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy sol_upd on public.solicitacoes for update to authenticated
  using (public.fn_pode_ver_obra_id(obra_id) and (criado_por = auth.uid() or public.fn_interno_com(empresa_id, array['solicitacoes','compras'])))
  with check (public.fn_pode_ver_obra_id(obra_id));

create policy pc_sel on public.pedidos_compra for select to authenticated
  using (public.fn_interno_com(empresa_id, array['compras']) and public.fn_pode_ver_obra_id(obra_id)
         or public.fn_interno_com(empresa_id, array['estoque']) and public.fn_pode_ver_obra_id(obra_id) and status in ('aprovado','recebido_parcial','recebido'));
create policy pc_ins on public.pedidos_compra for insert to authenticated
  with check (public.fn_tem_permissao(empresa_id, 'compras', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy pc_upd on public.pedidos_compra for update to authenticated
  using (public.fn_interno_com(empresa_id, array['compras']) and public.fn_pode_ver_obra_id(obra_id))
  with check (public.fn_pode_ver_obra_id(obra_id));

grant select, insert, update on public.fornecedores, public.equipamentos, public.materiais, public.solicitacoes, public.pedidos_compra to authenticated;
grant select, insert on public.equipamento_eventos, public.estoque_movimentos to authenticated;
grant execute on function public.fn_interno_com(uuid, text[]), public.fn_saldo_estoque(uuid, uuid), public.fn_cnpj_valido(text) to authenticated;

-- Diretório passa a expor o user_id para exibir nomes de quem aprovou (campos *_por guardam auth.uid())
create or replace view public.v_membros_diretorio as
select m.id, m.empresa_id, m.nome, m.cargo, m.ativo, m.user_id
  from public.membros m
 where public.fn_is_membro(m.empresa_id);
