-- =============================================================================
-- Testes: fornecedores, equipamentos, estoque, solicitações e compras (Fase 3C)
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-000000000701','adm.s@teste.com'),
 ('00000000-0000-0000-0000-000000000702','almox.s@teste.com'),
 ('00000000-0000-0000-0000-000000000703','enc.s@teste.com'),
 ('00000000-0000-0000-0000-000000000704','eng.s@teste.com'),
 ('00000000-0000-0000-0000-000000000705','colab.s@teste.com'),
 ('00000000-0000-0000-0000-000000000706','outra.s@teste.com'),
 ('00000000-0000-0000-0000-000000000707','dir.s@teste.com');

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
create or replace function pg_temp.saldo(o text, m text) returns numeric language sql as $$ select public.fn_saldo_estoque(pg_temp.c(o), pg_temp.c(m)) $$;

set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-000000000701');
insert into ctx select 'emp', public.fn_criar_empresa('Construtora S Ltda', 'S', null, 'Adm S');
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome) select pg_temp.c('emp'),'PJ','Cliente S' returning id) insert into ctx select 'cli', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra S1', pg_temp.c('cli') returning id) insert into ctx select 'o1', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra S2', pg_temp.c('cli') returning id) insert into ctx select 'o2', id from s;
insert into public.convites (empresa_id, email, nome, perfil_id)
  select pg_temp.c('emp'), x.email, x.nome, p.id from (values ('almox.s@teste.com','Almox','Almoxarife'),('enc.s@teste.com','Enc','Encarregado'),('eng.s@teste.com','Eng','Engenheiro'),
    ('colab.s@teste.com','Colab','Colaborador'),('dir.s@teste.com','Dir','Diretor')) x(email, nome, perfil)
  join public.perfis p on p.empresa_id = pg_temp.c('emp') and p.nome = x.perfil;
select pg_temp.como('00000000-0000-0000-0000-000000000702'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000703'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000704'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000705'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000707'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000701');
insert into public.obra_membros (obra_id, membro_id, empresa_id)
  select pg_temp.c('o1'), m.id, m.empresa_id from public.membros m where m.email in ('enc.s@teste.com','eng.s@teste.com','colab.s@teste.com');

-- S01 fornecedores
with s as (insert into public.fornecedores (empresa_id, tipo_pessoa, documento, nome, categorias, uf) select pg_temp.c('emp'), 'PJ', '11.444.777/0001-61', 'Depósito Bom Preço', '{cimento,agregados}', 'sp' returning id) insert into ctx select 'f1', id from s;
with s as (insert into public.fornecedores (empresa_id, tipo_pessoa, nome) select pg_temp.c('emp'), 'PJ', 'Locadora Máquinas' returning id) insert into ctx select 'f2', id from s;
do $$ begin assert (select documento || uf from public.fornecedores where id = pg_temp.c('f1')) = '11444777000161SP', 'S01 documento e UF normalizados'; end $$;
select pg_temp.deve_falhar($$insert into public.fornecedores (empresa_id, tipo_pessoa, documento, nome) select pg_temp.c('emp'), 'PJ', '11444777000162', 'CNPJ errado'$$, 'S01b CNPJ inválido');
select pg_temp.deve_falhar($$insert into public.fornecedores (empresa_id, tipo_pessoa, documento, nome) select pg_temp.c('emp'), 'PJ', '11444777000161', 'Repetido'$$, 'S01c CNPJ repetido');

-- S02 equipamentos
with s as (insert into public.equipamentos (empresa_id, nome, categoria, controla, leitura_atual, plano_manutencao)
  select pg_temp.c('emp'), 'Retroescavadeira', 'Terraplenagem', 'horimetro', 1200, '[{"descricao":"Troca de óleo do motor","intervalo_leitura":250},{"descricao":"Revisão geral","intervalo_dias":180}]' returning id) insert into ctx select 'eq1', id from s;
do $$ begin assert (select codigo from public.equipamentos where id = pg_temp.c('eq1')) ~ '^EQ-\d{4}-0001$', 'S02 código automático'; end $$;
select pg_temp.deve_falhar($$insert into public.equipamentos (empresa_id, nome, propriedade) select pg_temp.c('emp'), 'Betoneira locada', 'locado'$$, 'S02b locado sem locadora');
select pg_temp.deve_falhar($$insert into public.equipamentos (empresa_id, nome, plano_manutencao) select pg_temp.c('emp'), 'Plano ruim', '[{"descricao":"Lubrificar"}]'$$, 'S02c plano sem intervalo');
insert into public.equipamentos (empresa_id, nome, propriedade, fornecedor_id) select pg_temp.c('emp'), 'Betoneira 400 L', 'locado', pg_temp.c('f2');
select pg_temp.deve_falhar($$update public.equipamentos set leitura_atual = 1500 where id = pg_temp.c('eq1')$$, 'S02d leitura só por evento');
insert into public.equipamento_eventos (empresa_id, equipamento_id, tipo, data, obra_id) select pg_temp.c('emp'), pg_temp.c('eq1'), 'alocacao', public.fn_hoje_br(), pg_temp.c('o1');
insert into public.equipamento_eventos (empresa_id, equipamento_id, tipo, data, leitura) select pg_temp.c('emp'), pg_temp.c('eq1'), 'leitura', public.fn_hoje_br(), 1460;
do $$ begin
  assert (select obra_id = pg_temp.c('o1') and situacao = 'em_uso' and leitura_atual = 1460 from public.equipamentos where id = pg_temp.c('eq1')), 'S02e alocação e leitura';
end $$;
select pg_temp.deve_falhar($$insert into public.equipamento_eventos (empresa_id, equipamento_id, tipo, data, leitura) select pg_temp.c('emp'), pg_temp.c('eq1'), 'leitura', public.fn_hoje_br(), 1400$$, 'S02f leitura menor sem justificativa');
select pg_temp.deve_falhar($$insert into public.equipamento_eventos (empresa_id, equipamento_id, tipo, data, leitura) select pg_temp.c('emp'), pg_temp.c('eq1'), 'leitura', public.fn_hoje_br() + 1, 1500$$, 'S02g data futura');
insert into public.equipamento_eventos (empresa_id, equipamento_id, tipo, data, leitura, plano_item, custo) select pg_temp.c('emp'), pg_temp.c('eq1'), 'preventiva', public.fn_hoje_br(), 1465, 'Troca de óleo do motor', 850;
do $$ begin
  assert (select (plano_manutencao->0->>'ultima_leitura')::numeric from public.equipamentos where id = pg_temp.c('eq1')) = 1465, 'S02h preventiva atualiza o plano';
end $$;
select pg_temp.deve_falhar($$update public.equipamento_eventos set custo = 1 where equipamento_id = pg_temp.c('eq1')$$, 'S02i evento imutável');
select pg_temp.como('00000000-0000-0000-0000-000000000705');
do $$ begin assert (select count(*) from public.equipamentos) = 0 and (select count(*) from public.fornecedores) = 0, 'S02j colaborador não vê equipamentos nem fornecedores'; end $$;

-- S03 estoque
select pg_temp.como('00000000-0000-0000-0000-000000000702');
with s as (insert into public.materiais (empresa_id, nome, unidade, estoque_minimo) select pg_temp.c('emp'), 'Cimento CP II 50 kg', 'sc', 20 returning id) insert into ctx select 'm1', id from s;
with s as (insert into public.materiais (empresa_id, nome, unidade) select pg_temp.c('emp'), 'Areia média', 'm³' returning id) insert into ctx select 'm2', id from s;
select pg_temp.deve_falhar($$insert into public.materiais (empresa_id, nome, unidade) select pg_temp.c('emp'), 'cimento cp ii 50 kg', 'sc'$$, 'S03 material repetido');
insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data, valor_unitario, documento) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), 'entrada', 100, public.fn_hoje_br(), 38.5, 'NF 123';
insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data, aplicacao) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), 'saida', 30, public.fn_hoje_br(), 'Alvenaria 1º pav.';
do $$ begin assert pg_temp.saldo('o1','m1') = 70, 'S03b saldo 70'; end $$;
select pg_temp.deve_falhar($$insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), 'saida', 80, public.fn_hoje_br()$$, 'S03c saldo insuficiente');
select pg_temp.deve_falhar($$insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), 'ajuste_entrada', 5, public.fn_hoje_br()$$, 'S03d ajuste sem justificativa');
select pg_temp.deve_falhar($$insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), 'transferencia_entrada', 5, public.fn_hoje_br()$$, 'S03e entrada de transferência manual');
with s as (insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data, obra_destino_id) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), 'transferencia_saida', 20, public.fn_hoje_br(), pg_temp.c('o2') returning id) insert into ctx select 'tr', id from s;
do $$ begin assert pg_temp.saldo('o1','m1') = 50 and pg_temp.saldo('o2','m1') = 20, 'S03f transferência gera entrada no destino'; end $$;
insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data, origem_id, justificativa) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), 'estorno', 1, public.fn_hoje_br(), pg_temp.c('tr'), 'Transferência lançada por engano';
do $$ begin assert pg_temp.saldo('o1','m1') = 70 and pg_temp.saldo('o2','m1') = 0, 'S03g estorno desfaz os dois lados'; end $$;
select pg_temp.deve_falhar($$insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data, origem_id, justificativa) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), 'estorno', 1, public.fn_hoje_br(), pg_temp.c('tr'), 'De novo o mesmo estorno'$$, 'S03h estorno duplo');
insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data, justificativa) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), 'saida', 75, public.fn_hoje_br(), 'Concretagem urgente; nota de entrada ainda não lançada';
do $$ begin assert pg_temp.saldo('o1','m1') = -5 and (select bool_or(saldo_negativo) from public.estoque_movimentos), 'S03i saldo negativo justificado e marcado'; end $$;
select pg_temp.deve_falhar($$update public.estoque_movimentos set quantidade = 1 where material_id = pg_temp.c('m1')$$, 'S03j movimento imutável');
select pg_temp.como('00000000-0000-0000-0000-000000000703');
select pg_temp.deve_falhar($$insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m2'), 'entrada', 5, public.fn_hoje_br()$$, 'S03k encarregado só consulta');
do $$ begin assert (select count(*) from public.estoque_movimentos where obra_id = pg_temp.c('o2')) = 0, 'S03l encarregado não vê obra sem vínculo'; end $$;

-- S04 solicitações
select pg_temp.como('00000000-0000-0000-0000-000000000705');
with s as (insert into public.solicitacoes (empresa_id, obra_id, titulo, itens, necessidade_em, prioridade)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'Material para alvenaria', jsonb_build_array(jsonb_build_object('material_id', pg_temp.c('m1'), 'descricao', 'Cimento CP II 50 kg', 'quantidade', 40, 'unidade', 'sc')), public.fn_hoje_br() + 3, 'alta' returning id)
  insert into ctx select 's1', id from s;
select pg_temp.deve_falhar($$insert into public.solicitacoes (empresa_id, obra_id, titulo, itens) select pg_temp.c('emp'), pg_temp.c('o2'), 'Sem vínculo', '[{"descricao":"Areia","quantidade":1}]'$$, 'S04 obra sem vínculo');
select pg_temp.deve_falhar($$insert into public.solicitacoes (empresa_id, obra_id, titulo, itens) select pg_temp.c('emp'), pg_temp.c('o1'), 'Qtd zero', '[{"descricao":"Areia","quantidade":0}]'$$, 'S04b quantidade zero');
select pg_temp.deve_falhar($$update public.solicitacoes set status = 'aprovada' where id = pg_temp.c('s1')$$, 'S04c colaborador não aprova');
do $$ begin assert (select numero from public.solicitacoes where id = pg_temp.c('s1')) = 1, 'S04d numeração por obra'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000703');
insert into public.solicitacoes (empresa_id, obra_id, titulo, itens) select pg_temp.c('emp'), pg_temp.c('o1'), 'Areia', '[{"descricao":"Areia média","quantidade":6,"unidade":"m³"}]';
select pg_temp.como('00000000-0000-0000-0000-000000000705');
do $$ begin assert (select count(*) from public.solicitacoes) = 1, 'S04e colaborador vê só as próprias'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000704');
do $$ begin assert (select count(*) from public.solicitacoes) = 2, 'S04f engenheiro vê as da obra'; end $$;
select pg_temp.deve_falhar($$update public.solicitacoes set status = 'reprovada' where id = pg_temp.c('s1')$$, 'S04g reprovar sem motivo');
update public.solicitacoes set status = 'aprovada' where id = pg_temp.c('s1');
select pg_temp.deve_falhar($$update public.solicitacoes set titulo = 'Mudou depois' where id = pg_temp.c('s1')$$, 'S04h aprovada não muda');

-- S05 pedido de compra com aprovação e recebimento
with s as (insert into public.pedidos_compra (empresa_id, obra_id, fornecedor_id, solicitacao_id, itens, frete, cotacoes)
  select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('f1'), pg_temp.c('s1'),
    jsonb_build_array(jsonb_build_object('id', 'i1', 'material_id', pg_temp.c('m1'), 'descricao', 'Cimento CP II 50 kg', 'quantidade', 40, 'unidade', 'sc', 'valor_unitario', 39.9)), 120,
    jsonb_build_array(jsonb_build_object('fornecedor_id', pg_temp.c('f1'), 'valor_total', 1716, 'escolhida', true), jsonb_build_object('fornecedor', 'Outro depósito', 'valor_total', 1810))
  returning id) insert into ctx select 'pc', id from s;
do $$ begin
  assert (select valor_total from public.pedidos_compra where id = pg_temp.c('pc')) = 1716, 'S05 total = 40 × 39,90 + 120';
  assert (select codigo from public.pedidos_compra where id = pg_temp.c('pc')) ~ '^PC-\d{4}-0001$', 'S05b código';
end $$;
select pg_temp.deve_falhar($$update public.pedidos_compra set status = 'aprovado' where id = pg_temp.c('pc')$$, 'S05c pular etapa');
update public.pedidos_compra set status = 'aguardando_aprovacao' where id = pg_temp.c('pc');
select pg_temp.deve_falhar($$update public.pedidos_compra set status = 'aprovado' where id = pg_temp.c('pc')$$, 'S05d quem criou não aprova');
select pg_temp.deve_falhar($$update public.pedidos_compra set frete = 0 where id = pg_temp.c('pc')$$, 'S05e enviado não muda');
select pg_temp.como('00000000-0000-0000-0000-000000000703');
do $$ begin assert (select count(*) from public.pedidos_compra) = 0, 'S05f encarregado (só estoque) não vê pedido não aprovado'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000707');
update public.pedidos_compra set status = 'aprovado' where id = pg_temp.c('pc');
do $$ begin
  assert (select aprovado_por from public.pedidos_compra where id = pg_temp.c('pc')) = '00000000-0000-0000-0000-000000000707', 'S05g aprovador';
  assert (select status from public.solicitacoes where id = pg_temp.c('s1')) = 'em_compra', 'S05h solicitação em compra';
end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000703');
do $$ begin assert (select count(*) from public.pedidos_compra) = 1, 'S05f2 encarregado vê o pedido aprovado (para conferir a entrega)'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000702');
insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data, pedido_id, pedido_item, documento) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), 'entrada', 25, public.fn_hoje_br(), pg_temp.c('pc'), 'i1', 'NF 900';
do $$ begin
  assert (select status from public.pedidos_compra where id = pg_temp.c('pc')) = 'recebido_parcial', 'S05i recebimento parcial';
  assert (select valor_unitario from public.estoque_movimentos where pedido_id = pg_temp.c('pc')) = 39.9, 'S05j custo do pedido';
end $$;
select pg_temp.deve_falhar($$insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data, pedido_id, pedido_item) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), 'entrada', 20, public.fn_hoje_br(), pg_temp.c('pc'), 'i1'$$, 'S05k acima do pedido sem justificativa');
select pg_temp.deve_falhar($$insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data, pedido_id, pedido_item) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m2'), 'entrada', 1, public.fn_hoje_br(), pg_temp.c('pc'), 'i1'$$, 'S05l material diferente do item');
insert into public.estoque_movimentos (empresa_id, obra_id, material_id, tipo, quantidade, data, pedido_id, pedido_item, documento) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), 'entrada', 15, public.fn_hoje_br(), pg_temp.c('pc'), 'i1', 'NF 901';
do $$ begin
  assert (select status from public.pedidos_compra where id = pg_temp.c('pc')) = 'recebido', 'S05m recebido total';
  assert pg_temp.saldo('o1','m1') = 35, 'S05n saldo 35 após recebimento';
end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000704');
do $$ begin assert (select status from public.solicitacoes where id = pg_temp.c('s1')) = 'atendida', 'S05o solicitação atendida'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000707');
select pg_temp.deve_falhar($$update public.pedidos_compra set status = 'cancelado', motivo_status = 'Desistimos da compra' where id = pg_temp.c('pc')$$, 'S05p recebido não cancela');

-- S06 isolamento
select pg_temp.como('00000000-0000-0000-0000-000000000706');
do $$ begin
  assert (select count(*) from public.fornecedores) + (select count(*) from public.equipamentos) + (select count(*) from public.materiais)
       + (select count(*) from public.estoque_movimentos) + (select count(*) from public.solicitacoes) + (select count(*) from public.pedidos_compra) = 0, 'S06 isolamento';
  assert public.fn_saldo_estoque(pg_temp.c('o1'), pg_temp.c('m1')) is not null, 'S06b';
end $$;

reset role;
select 'TODOS OS TESTES DA FASE 3C PASSARAM' as resultado;
