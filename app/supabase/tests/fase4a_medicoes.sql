-- =============================================================================
-- Testes: planilha contratual, medições e financeiro (Fase 4A)
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-000000000801','adm.m@teste.com'),
 ('00000000-0000-0000-0000-000000000802','eng.m@teste.com'),
 ('00000000-0000-0000-0000-000000000803','cli.m@teste.com'),
 ('00000000-0000-0000-0000-000000000804','fin.m@teste.com'),
 ('00000000-0000-0000-0000-000000000805','enc.m@teste.com'),
 ('00000000-0000-0000-0000-000000000806','outra.m@teste.com'),
 ('00000000-0000-0000-0000-000000000807','dir.m@teste.com');

create or replace function pg_temp.como(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p::text, false); end $$;
create or replace function pg_temp.deve_falhar(p_sql text, p_teste text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then return; end;
  raise exception '% FALHOU: operação deveria ter sido recusada', p_teste;
end $$;
create temp table ctx (k text primary key, v uuid);
grant all on ctx to authenticated;
create or replace function pg_temp.c(p text) returns uuid language sql as $$ select v from ctx where k = p $$;

set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-000000000801');
insert into ctx select 'emp', public.fn_criar_empresa('Construtora M Ltda', 'M', null, 'Adm M');
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome) select pg_temp.c('emp'),'PJ','Cliente M' returning id) insert into ctx select 'cli', id from s;
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome) select pg_temp.c('emp'),'PJ','Cliente Outro' returning id) insert into ctx select 'cli2', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra M1', pg_temp.c('cli') returning id) insert into ctx select 'o1', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra M2', pg_temp.c('cli2') returning id) insert into ctx select 'o2', id from s;
insert into public.convites (empresa_id, email, nome, perfil_id, cliente_id)
  select pg_temp.c('emp'), x.email, x.nome, p.id, case when x.perfil = 'Cliente' then pg_temp.c('cli') end
  from (values ('eng.m@teste.com','Eng','Engenheiro'),('cli.m@teste.com','Cli','Cliente'),('fin.m@teste.com','Fin','Financeiro'),('enc.m@teste.com','Enc','Encarregado'),('dir.m@teste.com','Dir','Diretor')) x(email, nome, perfil)
  join public.perfis p on p.empresa_id = pg_temp.c('emp') and p.nome = x.perfil;
select pg_temp.como('00000000-0000-0000-0000-000000000802'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000803'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000804'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000805'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000807'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000801');
insert into public.obra_membros (obra_id, membro_id, empresa_id)
  select pg_temp.c('o1'), m.id, m.empresa_id from public.membros m where m.email in ('eng.m@teste.com','enc.m@teste.com');

-- M01 planilha contratual (engenheiro)
select pg_temp.como('00000000-0000-0000-0000-000000000802');
with s as (insert into public.contrato_itens (empresa_id, obra_id, codigo, descricao, unidade, quantidade, preco_unitario, ordem)
  select pg_temp.c('emp'), pg_temp.c('o1'), '1.1', 'Alvenaria de vedação', 'm²', 1000, 85.50, 1 returning id) insert into ctx select 'i1', id from s;
with s as (insert into public.contrato_itens (empresa_id, obra_id, codigo, descricao, unidade, quantidade, preco_unitario, ordem)
  select pg_temp.c('emp'), pg_temp.c('o1'), '1.2', 'Contrapiso', 'm²', 500, 42, 2 returning id) insert into ctx select 'i2', id from s;
select pg_temp.deve_falhar($$insert into public.contrato_itens (empresa_id, obra_id, descricao, unidade, quantidade, preco_unitario) select pg_temp.c('emp'), pg_temp.c('o2'), 'Sem vínculo', 'm', 1, 1$$, 'M01 obra sem vínculo');
select pg_temp.como('00000000-0000-0000-0000-000000000805');
select pg_temp.deve_falhar($$insert into public.contrato_itens (empresa_id, obra_id, descricao, unidade, quantidade, preco_unitario) select pg_temp.c('emp'), pg_temp.c('o1'), 'Encarregado', 'm', 1, 1$$, 'M01b encarregado não edita planilha');
do $$ begin assert (select count(*) from public.contrato_itens) = 0, 'M01c encarregado não vê preços'; end $$;

-- M02 medição 1
select pg_temp.como('00000000-0000-0000-0000-000000000802');
with s as (insert into public.medicoes (empresa_id, obra_id, periodo_inicio, periodo_fim, retencao_percentual) select pg_temp.c('emp'), pg_temp.c('o1'), '2026-11-01', '2026-11-30', 5 returning id) insert into ctx select 'm1', id from s;
do $$ begin assert (select numero from public.medicoes where id = pg_temp.c('m1')) = 1, 'M02 numeração'; end $$;
select pg_temp.deve_falhar($$update public.medicoes set status = 'enviada' where id = pg_temp.c('m1')$$, 'M02b enviar sem valor');
insert into public.medicao_itens (empresa_id, obra_id, medicao_id, contrato_item_id, quantidade) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), pg_temp.c('i1'), 400;
insert into public.medicao_itens (empresa_id, obra_id, medicao_id, contrato_item_id, quantidade) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), pg_temp.c('i2'), 100;
select pg_temp.deve_falhar($$insert into public.medicao_itens (empresa_id, obra_id, medicao_id, contrato_item_id, quantidade) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), pg_temp.c('i1'), 1$$, 'M02c item repetido na medição');
select pg_temp.deve_falhar($$update public.medicao_itens set quantidade = 1001 where medicao_id = pg_temp.c('m1') and contrato_item_id = pg_temp.c('i1')$$, 'M02d acima do contratado');
select pg_temp.deve_falhar($$insert into public.medicoes (empresa_id, obra_id, periodo_inicio, periodo_fim) select pg_temp.c('emp'), pg_temp.c('o1'), '2026-11-20', '2026-12-10'$$, 'M02e período sobreposto');
select pg_temp.como('00000000-0000-0000-0000-000000000803');
do $$ begin assert (select count(*) from public.medicoes) = 0, 'M02f cliente não vê rascunho'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000802');
update public.medicoes set status = 'enviada' where id = pg_temp.c('m1');
do $$ begin
  assert (select valor_bruto from public.medicoes where id = pg_temp.c('m1')) = 38400, 'M02g bruto 400×85,50 + 100×42';
  assert (select valor_liquido from public.medicoes where id = pg_temp.c('m1')) = 36480, 'M02h líquido com 5% de retenção';
end $$;
select pg_temp.deve_falhar($$update public.medicao_itens set quantidade = 10 where medicao_id = pg_temp.c('m1') and contrato_item_id = pg_temp.c('i2')$$, 'M02i enviada não muda itens');
select pg_temp.deve_falhar($$update public.medicoes set valor_bruto = 1 where id = pg_temp.c('m1')$$, 'M02j valor congelado');

-- M03 cliente aprova; planilha trava
select pg_temp.como('00000000-0000-0000-0000-000000000803');
do $$ begin assert (select count(*) from public.medicoes) = 1 and (select count(*) from public.medicao_itens) = 2, 'M03 cliente vê medição enviada e itens'; end $$;
select pg_temp.deve_falhar($$update public.medicoes set status = 'reprovada' where id = pg_temp.c('m1')$$, 'M03b reprovar sem motivo');
update public.medicoes set status = 'aprovada' where id = pg_temp.c('m1');
do $$ begin assert (select aprovada_por from public.medicoes where id = pg_temp.c('m1')) = '00000000-0000-0000-0000-000000000803', 'M03c aprovação do cliente registrada'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000802');
select pg_temp.deve_falhar($$update public.contrato_itens set preco_unitario = 90 where id = pg_temp.c('i1')$$, 'M03d preço de item medido não muda');
select pg_temp.deve_falhar($$update public.contrato_itens set quantidade = 300 where id = pg_temp.c('i2')$$, 'M03e quantidade abaixo do medido');
update public.contrato_itens set descricao = 'Alvenaria de vedação em bloco cerâmico' where id = pg_temp.c('i1');
insert into public.contrato_itens (empresa_id, obra_id, codigo, descricao, unidade, quantidade, preco_unitario, aditivo) select pg_temp.c('emp'), pg_temp.c('o1'), '1.1A', 'Aditivo alvenaria', 'm²', 200, 85.50, true;
-- medição 2 acumula
with s as (insert into public.medicoes (empresa_id, obra_id, periodo_inicio, periodo_fim) select pg_temp.c('emp'), pg_temp.c('o1'), '2026-12-01', '2026-12-31' returning id) insert into ctx select 'm2', id from s;
select pg_temp.deve_falhar($$insert into public.medicao_itens (empresa_id, obra_id, medicao_id, contrato_item_id, quantidade) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m2'), pg_temp.c('i1'), 601$$, 'M03f acumulado 400+601 > 1000');
insert into public.medicao_itens (empresa_id, obra_id, medicao_id, contrato_item_id, quantidade) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m2'), pg_temp.c('i1'), 600;
do $$ begin assert public.fn_medido_acumulado(pg_temp.c('i1')) = 1000, 'M03g acumulado'; end $$;

-- M04 faturar gera conta a receber; financeiro
select pg_temp.deve_falhar($$update public.medicoes set status = 'faturada' where id = pg_temp.c('m1')$$, 'M04 engenheiro sem financeiro não fatura');
select pg_temp.como('00000000-0000-0000-0000-000000000804');
update public.medicoes set status = 'faturada' where id = pg_temp.c('m1');
do $$ begin
  assert (select valor from public.lancamentos where origem_id = pg_temp.c('m1') and natureza = 'receber') = 36480, 'M04b conta a receber do líquido';
end $$;
select pg_temp.deve_falhar($$update public.lancamentos set valor = 1 where origem_id = pg_temp.c('m1')$$, 'M04c valor gerado não muda');
select pg_temp.deve_falhar($$insert into public.lancamentos (empresa_id, obra_id, natureza, categoria, descricao, valor, competencia, origem_tipo, origem_id) select pg_temp.c('emp'), pg_temp.c('o1'), 'receber', 'medicao', 'Falsa', 10, '2026-12-01', 'medicao', pg_temp.c('m1')$$, 'M04d origem manual');
with s as (insert into public.lancamentos (empresa_id, obra_id, natureza, categoria, descricao, valor, competencia, vencimento) select pg_temp.c('emp'), pg_temp.c('o1'), 'pagar', 'mao_de_obra', 'Empreiteira de alvenaria - novembro', 12000, '2026-11-30', '2026-12-10' returning id) insert into ctx select 'l1', id from s;
select pg_temp.deve_falhar($$update public.lancamentos set situacao = 'liquidado' where id = pg_temp.c('l1')$$, 'M04e liquidar sem data/valor');
select pg_temp.deve_falhar($$update public.lancamentos set situacao = 'liquidado', data_liquidacao = public.fn_hoje_br() + 1, valor_liquidado = 12000 where id = pg_temp.c('l1')$$, 'M04f liquidação futura');
update public.lancamentos set situacao = 'liquidado', data_liquidacao = public.fn_hoje_br(), valor_liquidado = 12000 where id = pg_temp.c('l1');
select pg_temp.deve_falhar($$update public.lancamentos set valor = 11000 where id = pg_temp.c('l1')$$, 'M04g liquidado travado');
select pg_temp.deve_falhar($$update public.lancamentos set situacao = 'aberto' where id = pg_temp.c('l1')$$, 'M04h estorno sem motivo');
update public.lancamentos set situacao = 'aberto', motivo_status = 'Pagamento devolvido pelo banco' where id = pg_temp.c('l1');
do $$ begin assert (select data_liquidacao is null from public.lancamentos where id = pg_temp.c('l1')), 'M04i estorno limpa liquidação'; end $$;
update public.lancamentos set situacao = 'cancelado', motivo_status = 'Lançado em duplicidade' where id = pg_temp.c('l1');
select pg_temp.deve_falhar($$update public.lancamentos set descricao = 'x' where id = pg_temp.c('l1')$$, 'M04j cancelado travado');

-- M05 pedido aprovado gera conta a pagar; cancelado cancela
select pg_temp.como('00000000-0000-0000-0000-000000000801');
with s as (insert into public.fornecedores (empresa_id, nome) select pg_temp.c('emp'), 'Fornecedor M' returning id) insert into ctx select 'f', id from s;
with s as (insert into public.pedidos_compra (empresa_id, obra_id, fornecedor_id, itens, frete) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('f'), '[{"id":"a","descricao":"Bloco","quantidade":1000,"valor_unitario":3.2}]', 0 returning id) insert into ctx select 'pc', id from s;
update public.pedidos_compra set status = 'aguardando_aprovacao' where id = pg_temp.c('pc');
select pg_temp.como('00000000-0000-0000-0000-000000000807');
update public.pedidos_compra set status = 'aprovado' where id = pg_temp.c('pc');
select pg_temp.como('00000000-0000-0000-0000-000000000804');
do $$ begin assert (select valor || situacao from public.lancamentos where origem_id = pg_temp.c('pc')) = '3200.00aberto', 'M05 conta a pagar do pedido'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000807');
update public.pedidos_compra set status = 'cancelado', motivo_status = 'Fornecedor sem estoque' where id = pg_temp.c('pc');
select pg_temp.como('00000000-0000-0000-0000-000000000804');
do $$ begin assert (select situacao from public.lancamentos where origem_id = pg_temp.c('pc')) = 'cancelado', 'M05b pedido cancelado cancela a conta'; end $$;

-- M06 visibilidade
select pg_temp.como('00000000-0000-0000-0000-000000000802');
do $$ begin assert (select count(*) from public.lancamentos) = 0, 'M06 engenheiro sem financeiro não vê lançamentos'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000803');
do $$ begin assert (select count(*) from public.lancamentos) = 0, 'M06b cliente não vê financeiro'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000806');
do $$ begin assert (select count(*) from public.medicoes) + (select count(*) from public.contrato_itens) + (select count(*) from public.lancamentos) = 0, 'M06c isolamento'; end $$;

reset role;
select 'TODOS OS TESTES DA FASE 4A PASSARAM' as resultado;
