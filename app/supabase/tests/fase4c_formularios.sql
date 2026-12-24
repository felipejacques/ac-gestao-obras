-- Testes: formulários personalizados (Fase 4C)
\set ON_ERROR_STOP 1
set client_min_messages = warning;
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-000000000a01','adm.fq@teste.com'),
 ('00000000-0000-0000-0000-000000000a02','enc.fq@teste.com'),
 ('00000000-0000-0000-0000-000000000a03','col.fq@teste.com'),
 ('00000000-0000-0000-0000-000000000a04','cli.fq@teste.com'),
 ('00000000-0000-0000-0000-000000000a05','col2.fq@teste.com');
create or replace function pg_temp.como(p uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', p::text, false); end $$;
create or replace function pg_temp.deve_falhar(p_sql text, p_teste text) returns void language plpgsql as $$
begin begin execute p_sql; exception when others then return; end; raise exception '% FALHOU: operação deveria ter sido recusada', p_teste; end $$;
create temp table ctx (k text primary key, v uuid);
grant all on ctx to authenticated;
create or replace function pg_temp.c(p text) returns uuid language sql as $$ select v from ctx where k = p $$;

-- perfis de empresas antigas recebem o módulo novo
do $$ begin assert exists (select 1 from public.perfil_permissoes pp join public.perfis p on p.id = pp.perfil_id where p.nome = 'Encarregado' and pp.modulo = 'formularios' and pp.acao = 'criar'), 'F00 backfill'; end $$;

set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-000000000a01');
insert into ctx select 'emp', public.fn_criar_empresa('Construtora F Ltda', 'F', null, 'Adm F');
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome) select pg_temp.c('emp'),'PJ','Cliente F' returning id) insert into ctx select 'cli', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra F1', pg_temp.c('cli') returning id) insert into ctx select 'o1', id from s;
insert into public.convites (empresa_id, email, nome, perfil_id, cliente_id)
  select pg_temp.c('emp'), x.email, x.nome, p.id, case when x.perfil = 'Cliente' then pg_temp.c('cli') end
  from (values ('enc.fq@teste.com','Enc','Encarregado'),('col.fq@teste.com','Col','Colaborador'),('cli.fq@teste.com','Cli','Cliente'),('col2.fq@teste.com','Col2','Colaborador')) x(email, nome, perfil)
  join public.perfis p on p.empresa_id = pg_temp.c('emp') and p.nome = x.perfil;
select pg_temp.como('00000000-0000-0000-0000-000000000a02'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000a03'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000a04'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000a05'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000a01');
insert into public.obra_membros (obra_id, membro_id, empresa_id) select pg_temp.c('o1'), m.id, m.empresa_id from public.membros m where m.email in ('enc.fq@teste.com','col.fq@teste.com','col2.fq@teste.com');

-- F01 modelo
select pg_temp.deve_falhar($$insert into public.formularios_modelos (empresa_id, nome, campos) select pg_temp.c('emp'), 'Ruim', '[{"id":"a","tipo":"escolha","rotulo":"Só uma","opcoes":["x"]}]'$$, 'F01 escolha com 1 opção');
select pg_temp.deve_falhar($$insert into public.formularios_modelos (empresa_id, nome, campos) select pg_temp.c('emp'), 'Ruim', '[{"id":"a","tipo":"texto","rotulo":"A"},{"id":"a","tipo":"texto","rotulo":"B"}]'$$, 'F01b id repetido');
with s as (insert into public.formularios_modelos (empresa_id, nome, categoria, campos) select pg_temp.c('emp'), 'Checklist de betoneira', 'checklist',
  '[{"id":"s1","tipo":"secao","rotulo":"Inspeção"},{"id":"prot","tipo":"sim_nao","rotulo":"Proteção das partes móveis","obrigatorio":true},{"id":"horim","tipo":"numero","rotulo":"Horímetro"},{"id":"estado","tipo":"escolha","rotulo":"Estado geral","opcoes":["Bom","Regular","Ruim"],"obrigatorio":true},{"id":"itens","tipo":"multipla","rotulo":"Itens trocados","opcoes":["Correia","Cabo","Plugue"]},{"id":"obs","tipo":"texto_longo","rotulo":"Observações"}]' returning id) insert into ctx select 'm1', id from s;
select pg_temp.como('00000000-0000-0000-0000-000000000a02');
update public.formularios_modelos set nome = 'X x x' where id = pg_temp.c('m1');
do $$ begin assert (select nome from public.formularios_modelos where id = pg_temp.c('m1')) = 'Checklist de betoneira', 'F01c encarregado não edita modelo'; end $$;

-- F02 preenchimento
with s as (insert into public.formularios_respostas (empresa_id, obra_id, modelo_id, data, respostas, campos) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), public.fn_hoje_br(), '{"prot":true}', '[]' returning id) insert into ctx select 'r1', id from s;
do $$ begin assert (select jsonb_array_length(campos) = 6 and modelo_versao = 1 and numero = 1 from public.formularios_respostas where id = pg_temp.c('r1')), 'F02 cópia do modelo pelo servidor'; end $$;
select pg_temp.deve_falhar($$update public.formularios_respostas set status = 'enviado' where id = pg_temp.c('r1')$$, 'F02b obrigatório faltando');
select pg_temp.deve_falhar($$update public.formularios_respostas set respostas = '{"prot":true,"estado":"Ótimo"}', status = 'enviado' where id = pg_temp.c('r1')$$, 'F02c opção inválida');
select pg_temp.deve_falhar($$update public.formularios_respostas set respostas = '{"prot":true,"estado":"Bom","horim":"mil"}', status = 'enviado' where id = pg_temp.c('r1')$$, 'F02d número inválido');
select pg_temp.deve_falhar($$update public.formularios_respostas set respostas = '{"prot":true,"estado":"Bom","itens":["Correia","Motor"]}', status = 'enviado' where id = pg_temp.c('r1')$$, 'F02e múltipla inválida');
select pg_temp.deve_falhar($$update public.formularios_respostas set campos = '[]' where id = pg_temp.c('r1')$$, 'F02f campos fixos');
update public.formularios_respostas set respostas = '{"prot":true,"estado":"Bom","horim":1520.5,"itens":["Correia"]}', status = 'enviado' where id = pg_temp.c('r1');
do $$ begin assert (select enviado_em is not null from public.formularios_respostas where id = pg_temp.c('r1')), 'F02g envio registrado'; end $$;
select pg_temp.deve_falhar($$update public.formularios_respostas set respostas = '{}' where id = pg_temp.c('r1')$$, 'F02h enviado imutável');

-- F03 nova versão do modelo não altera o histórico
select pg_temp.como('00000000-0000-0000-0000-000000000a01');
update public.formularios_modelos set campos = campos || '[{"id":"resp","tipo":"texto","rotulo":"Responsável","obrigatorio":true}]' where id = pg_temp.c('m1');
do $$ begin
  assert (select versao_modelo from public.formularios_modelos where id = pg_temp.c('m1')) = 2, 'F03 versão do modelo';
  assert (select jsonb_array_length(campos) from public.formularios_respostas where id = pg_temp.c('r1')) = 6, 'F03b histórico preservado';
end $$;

-- F04 colaborador preenche e vê só os seus; cliente não vê
select pg_temp.como('00000000-0000-0000-0000-000000000a03');
insert into public.formularios_respostas (empresa_id, obra_id, modelo_id, data, respostas, status) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), public.fn_hoje_br(), '{"prot":false,"estado":"Ruim","resp":"Col"}', 'enviado';
do $$ begin assert (select count(*) from public.formularios_respostas) = 1, 'F04 colaborador vê só o próprio'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000a05');
do $$ begin assert (select count(*) from public.formularios_respostas) = 0, 'F04b outro colaborador não vê'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000a04');
do $$ begin assert (select count(*) from public.formularios_respostas) + (select count(*) from public.formularios_modelos) = 0, 'F04c cliente não vê'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000a01');
update public.formularios_modelos set ativo = false where id = pg_temp.c('m1');
select pg_temp.como('00000000-0000-0000-0000-000000000a02');
select pg_temp.deve_falhar($$insert into public.formularios_respostas (empresa_id, obra_id, modelo_id, data) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), public.fn_hoje_br()$$, 'F05 modelo inativo');
reset role;
select 'TODOS OS TESTES DA FASE 4C PASSARAM' as resultado;
