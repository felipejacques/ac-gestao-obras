-- =============================================================================
-- Testes de segurança e regras: cronograma (Fase 3A)
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-000000000501','adm.p@teste.com'),
 ('00000000-0000-0000-0000-000000000502','colab.p@teste.com'),
 ('00000000-0000-0000-0000-000000000503','cli.p@teste.com'),
 ('00000000-0000-0000-0000-000000000504','eng.p@teste.com'),
 ('00000000-0000-0000-0000-000000000505','outra.p@teste.com');

create or replace function pg_temp.como(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p::text, false); end $$;
create or replace function pg_temp.deve_falhar(p_sql text, p_teste text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then return; end;
  raise exception '% FALHOU: operação deveria ter sido recusada', p_teste;
end $$;
create temp table ctx (k text primary key, v uuid);
grant all on ctx to authenticated;
create or replace function pg_temp.c(p text) returns uuid language sql as $$ select v from ctx where k = p $$;
create or replace function pg_temp.dep(p text, tipo text default 'TI', def int default 0) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('id', pg_temp.c(p), 'tipo', tipo, 'defasagem', def)) $$;

set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-000000000501');
insert into ctx select 'emp', public.fn_criar_empresa('Construtora P Ltda', 'P', null, 'Adm P');
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome) select pg_temp.c('emp'),'PJ','Cliente P' returning id) insert into ctx select 'cli', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra P1', pg_temp.c('cli') returning id) insert into ctx select 'o1', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra P2', pg_temp.c('cli') returning id) insert into ctx select 'o2', id from s;
insert into public.convites (empresa_id, email, nome, perfil_id)
  select pg_temp.c('emp'), 'colab.p@teste.com', 'Colab P', p.id from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Colaborador';
insert into public.convites (empresa_id, email, nome, perfil_id)
  select pg_temp.c('emp'), 'eng.p@teste.com', 'Eng P', p.id from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Engenheiro';
insert into public.convites (empresa_id, email, nome, perfil_id, cliente_id)
  select pg_temp.c('emp'), 'cli.p@teste.com', 'Cliente P', p.id, pg_temp.c('cli') from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Cliente';
select pg_temp.como('00000000-0000-0000-0000-000000000502'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000503'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000504'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000501');
insert into public.obra_membros (obra_id, membro_id, empresa_id)
  select pg_temp.c('o1'), m.id, m.empresa_id from public.membros m where m.email in ('colab.p@teste.com','eng.p@teste.com');
update public.obras set percentual_conclusao = 7 where id = pg_temp.c('o1');

-- P01 estrutura: grupo, tarefas, marco; regras de datas e tipo
with s as (insert into public.cronograma_tarefas (empresa_id, obra_id, tipo, nome, ordem) select pg_temp.c('emp'), pg_temp.c('o1'), 'grupo', 'Fundações', 1 returning id) insert into ctx select 'g1', id from s;
with s as (insert into public.cronograma_tarefas (empresa_id, obra_id, parent_id, nome, inicio, fim, peso, ordem)
  select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('g1'), 'Escavação', '2027-01-04', '2027-01-08', 1, 1 returning id) insert into ctx select 't1', id from s;
with s as (insert into public.cronograma_tarefas (empresa_id, obra_id, parent_id, nome, inicio, fim, peso, ordem, predecessoras)
  select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('g1'), 'Sapatas', '2027-01-11', '2027-01-20', 3, 2, pg_temp.dep('t1') returning id) insert into ctx select 't2', id from s;
with s as (insert into public.cronograma_tarefas (empresa_id, obra_id, tipo, nome, inicio, fim, ordem, predecessoras)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'marco', 'Fundação concluída', '2027-01-21', '2027-02-10', 3, pg_temp.dep('t2') returning id) insert into ctx select 'm1', id from s;
with s as (insert into public.cronograma_tarefas (empresa_id, obra_id, nome, inicio, fim) select pg_temp.c('emp'), pg_temp.c('o2'), 'Tarefa obra 2', '2027-01-04', '2027-01-05' returning id) insert into ctx select 'x1', id from s;
do $$ begin
  assert (select fim from public.cronograma_tarefas where id = pg_temp.c('m1')) = '2027-01-21', 'P01 marco tem término = início';
end $$;
select pg_temp.deve_falhar($$insert into public.cronograma_tarefas (empresa_id, obra_id, nome, inicio, fim) select pg_temp.c('emp'), pg_temp.c('o1'), 'Datas invertidas', '2027-02-01', '2027-01-01'$$, 'P01b término antes do início');
select pg_temp.deve_falhar($$insert into public.cronograma_tarefas (empresa_id, obra_id, nome) select pg_temp.c('emp'), pg_temp.c('o1'), 'Sem datas'$$, 'P01c tarefa sem datas');
select pg_temp.deve_falhar($$insert into public.cronograma_tarefas (empresa_id, obra_id, parent_id, nome, inicio, fim) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('t1'), 'Filha de tarefa', '2027-01-04', '2027-01-05'$$, 'P01d pai precisa ser grupo');
select pg_temp.deve_falhar($$insert into public.cronograma_tarefas (empresa_id, obra_id, parent_id, nome, inicio, fim) select pg_temp.c('emp'), pg_temp.c('o2'), pg_temp.c('g1'), 'Grupo de outra obra', '2027-01-04', '2027-01-05'$$, 'P01e grupo de outra obra');
select pg_temp.deve_falhar($$update public.cronograma_tarefas set percentual = 50 where id = pg_temp.c('m1')$$, 'P01f marco é 0 ou 100');

-- P02 dependências: outra obra, a si mesma, grupo, ciclo, formato
select pg_temp.deve_falhar($$update public.cronograma_tarefas set predecessoras = pg_temp.dep('x1') where id = pg_temp.c('t2')$$, 'P02 predecessora de outra obra');
select pg_temp.deve_falhar($$update public.cronograma_tarefas set predecessoras = pg_temp.dep('t1') where id = pg_temp.c('t1')$$, 'P02b depende de si mesma');
select pg_temp.deve_falhar($$update public.cronograma_tarefas set predecessoras = pg_temp.dep('g1') where id = pg_temp.c('t1')$$, 'P02c grupo como predecessora');
select pg_temp.deve_falhar($$update public.cronograma_tarefas set predecessoras = pg_temp.dep('m1') where id = pg_temp.c('t1')$$, 'P02d ciclo t1→t2→m1→t1');
do $$ begin
  assert public.fn_cronograma_tem_ciclo(pg_temp.c('t1'), pg_temp.dep('m1')), 'P02d2 ciclo detectado';
  assert not public.fn_cronograma_tem_ciclo(pg_temp.c('m1'), pg_temp.dep('t1')), 'P02d3 sem ciclo';
end $$;
select pg_temp.deve_falhar($$update public.cronograma_tarefas set predecessoras = '[{"id":"00000000-0000-0000-0000-000000000000","tipo":"XX"}]' where id = pg_temp.c('t1')$$, 'P02e formato inválido');
select pg_temp.deve_falhar($$update public.cronograma_tarefas set parent_id = pg_temp.c('g1') where id = pg_temp.c('g1')$$, 'P02f grupo dentro de si');
update public.cronograma_tarefas set predecessoras = pg_temp.dep('t1', 'II', 2) where id = pg_temp.c('t2');
do $$ begin assert (select predecessoras->0->>'tipo' from public.cronograma_tarefas where id = pg_temp.c('t2')) = 'II', 'P02g início→início aceito'; end $$;

-- P03 avanço: histórico por dia, percentual da obra calculado e protegido
update public.cronograma_tarefas set percentual = 40 where id = pg_temp.c('t1');
update public.cronograma_tarefas set percentual = 100 where id = pg_temp.c('t1');
update public.cronograma_tarefas set percentual = 20 where id = pg_temp.c('t2');
do $$ begin
  assert (select jsonb_array_length(historico_avanco) from public.cronograma_tarefas where id = pg_temp.c('t1')) = 1, 'P03 um ponto por dia';
  assert (select (historico_avanco->0->>'pct')::numeric from public.cronograma_tarefas where id = pg_temp.c('t1')) = 100, 'P03b último do dia prevalece';
  -- (1×100 + 3×20 + 1×0) / 5 = 32
  assert (select percentual_conclusao from public.obras where id = pg_temp.c('o1')) = 32, 'P03c obra = média ponderada';
end $$;
update public.obras set percentual_conclusao = 90 where id = pg_temp.c('o1');
do $$ begin assert (select percentual_conclusao from public.obras where id = pg_temp.c('o1')) = 32, 'P03d percentual manual ignorado com cronograma'; end $$;
select pg_temp.deve_falhar($$update public.cronograma_tarefas set historico_avanco = '[]' where id = pg_temp.c('t1')$$, 'P03e histórico imutável');

-- P04 linha de base: só pela função, com aprovar; histórico
select pg_temp.deve_falhar($$update public.cronograma_tarefas set linha_base_inicio = '2027-01-01' where id = pg_temp.c('t1')$$, 'P04 linha de base direta');
select public.fn_salvar_linha_base(pg_temp.c('o1'), 'Linha de base contratual');
update public.cronograma_tarefas set fim = '2027-01-25' where id = pg_temp.c('t2');
do $$ begin
  assert (select linha_base_fim from public.cronograma_tarefas where id = pg_temp.c('t2')) = '2027-01-20', 'P04b linha de base preservada';
  assert (select count(*) from public.cronograma_linhas_base where obra_id = pg_temp.c('o1')) = 1, 'P04c histórico da linha de base';
  assert (select jsonb_array_length(tarefas) from public.cronograma_linhas_base where obra_id = pg_temp.c('o1')) = 3, 'P04d cópia das tarefas';
end $$;

-- P05 arquivamento: grupo com itens e tarefa com dependentes
select pg_temp.deve_falhar($$update public.cronograma_tarefas set arquivado_em = now(), motivo_arquivamento = 'Revisão do escopo' where id = pg_temp.c('g1')$$, 'P05 grupo com itens');
select pg_temp.deve_falhar($$update public.cronograma_tarefas set arquivado_em = now(), motivo_arquivamento = 'Revisão do escopo' where id = pg_temp.c('t1')$$, 'P05b tarefa com dependentes');
update public.cronograma_tarefas set arquivado_em = now(), motivo_arquivamento = 'Marco duplicado' where id = pg_temp.c('m1');
do $$ begin assert (select percentual_conclusao from public.obras where id = pg_temp.c('o1')) = 40, 'P05c arquivado sai do cálculo (1×100+3×20)/4'; end $$;
select pg_temp.deve_falhar($$update public.cronograma_tarefas set nome = 'Alterado' where id = pg_temp.c('m1')$$, 'P05d arquivado não é alterado');

-- P06 engenheiro da obra edita; colaborador não vê; cliente só vê
select pg_temp.como('00000000-0000-0000-0000-000000000504');
update public.cronograma_tarefas set percentual = 50 where id = pg_temp.c('t2');
select pg_temp.deve_falhar($$insert into public.cronograma_tarefas (empresa_id, obra_id, nome, inicio, fim) select pg_temp.c('emp'), pg_temp.c('o2'), 'Obra sem vínculo', '2027-01-04', '2027-01-05'$$, 'P06 engenheiro fora da obra');
select pg_temp.como('00000000-0000-0000-0000-000000000502');
do $$ begin assert (select count(*) from public.cronograma_tarefas) = 0, 'P06b colaborador sem módulo de planejamento'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000503');
do $$ begin
  assert (select count(*) from public.cronograma_tarefas where arquivado_em is null) = 4, 'P06c cliente vê o cronograma das suas obras';
  assert (select count(*) from public.cronograma_linhas_base) = 2 - 1, 'P06d cliente vê linha de base';
end $$;
select pg_temp.deve_falhar($$update public.cronograma_tarefas set percentual = 100 where id = pg_temp.c('t2')$$, 'P06e cliente não altera');
select pg_temp.deve_falhar($$select public.fn_salvar_linha_base(pg_temp.c('o1'), 'Tentativa do cliente')$$, 'P06f cliente não salva linha de base');

-- P07 isolamento
select pg_temp.como('00000000-0000-0000-0000-000000000505');
do $$ begin assert (select count(*) from public.cronograma_tarefas) = 0, 'P07 outro usuário não vê nada'; end $$;
select pg_temp.deve_falhar($$insert into public.cronograma_tarefas (empresa_id, obra_id, nome, inicio, fim) select pg_temp.c('emp'), pg_temp.c('o1'), 'Intruso', '2027-01-04', '2027-01-05'$$, 'P07b outro usuário não cria');

reset role;
select 'TODOS OS TESTES DA FASE 3A PASSARAM' as resultado;
