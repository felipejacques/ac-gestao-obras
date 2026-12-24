-- Testes: notificações internas (Fase 5A)
\set ON_ERROR_STOP 1
set client_min_messages = warning;
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-000000000b01','adm.nt@teste.com'),
 ('00000000-0000-0000-0000-000000000b02','enc.nt@teste.com'),
 ('00000000-0000-0000-0000-000000000b03','cli.nt@teste.com'),
 ('00000000-0000-0000-0000-000000000b05','enc2.nt@teste.com');
create or replace function pg_temp.como(p uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', p::text, false); end $$;
create or replace function pg_temp.deve_falhar(p_sql text, p_teste text) returns void language plpgsql as $$
begin begin execute p_sql; exception when others then return; end; raise exception '% FALHOU: operação deveria ter sido recusada', p_teste; end $$;
create temp table ctx (k text primary key, v uuid);
grant all on ctx to authenticated;
create or replace function pg_temp.c(p text) returns uuid language sql as $$ select v from ctx where k = p $$;

set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-000000000b01');
insert into ctx select 'emp', public.fn_criar_empresa('Construtora N Ltda', 'N', null, 'Adm N');
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome) select pg_temp.c('emp'),'PJ','Cliente N' returning id) insert into ctx select 'cli', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra N1', pg_temp.c('cli') returning id) insert into ctx select 'o1', id from s;
insert into public.convites (empresa_id, email, nome, perfil_id, cliente_id)
  select pg_temp.c('emp'), x.email, x.nome, p.id, case when x.perfil = 'Cliente' then pg_temp.c('cli') end
  from (values ('enc.nt@teste.com','Enc','Encarregado'),('cli.nt@teste.com','Cli','Cliente'),('enc2.nt@teste.com','Enc2','Encarregado')) x(email, nome, perfil)
  join public.perfis p on p.empresa_id = pg_temp.c('emp') and p.nome = x.perfil;
select pg_temp.como('00000000-0000-0000-0000-000000000b02'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000b03'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000b05'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000b01');
insert into public.obra_membros (obra_id, membro_id, empresa_id) select pg_temp.c('o1'), m.id, m.empresa_id from public.membros m where m.email = 'enc.nt@teste.com';
insert into ctx select 'enc', id from public.membros where email = 'enc.nt@teste.com';
insert into ctx select 'enc2', id from public.membros where email = 'enc2.nt@teste.com';

-- N01 atribuição gera notificação só para o responsável (quem atribuiu não recebe)
with s as (insert into public.atividades (empresa_id, obra_id, titulo, responsavel_id) select pg_temp.c('emp'), pg_temp.c('o1'), 'Chapisco', pg_temp.c('enc') returning id) insert into ctx select 'a1', id from s;
do $$ begin assert (select count(*) from public.notificacoes) = 0, 'N01 autor da ação não é notificado'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000b02');
do $$ begin assert (select count(*) from public.notificacoes where tipo = 'atividade_atribuida' and rota = '/atividades/' || pg_temp.c('a1') and lida_em is null) = 1, 'N01b responsável notificado'; end $$;

-- N02 quem não vê a obra não é notificado
select pg_temp.como('00000000-0000-0000-0000-000000000b01');
with s as (insert into public.atividades (empresa_id, obra_id, titulo, responsavel_id) select pg_temp.c('emp'), pg_temp.c('o1'), 'Reboco', pg_temp.c('enc2') returning id) insert into ctx select 'a2', id from s;
select pg_temp.como('00000000-0000-0000-0000-000000000b05');
do $$ begin assert (select count(*) from public.notificacoes) = 0, 'N02 sem acesso à obra, sem notificação'; end $$;

-- N03 o destinatário só marca como lida; não cria nem altera o conteúdo; não vê as dos outros
select pg_temp.como('00000000-0000-0000-0000-000000000b02');
select pg_temp.deve_falhar($$insert into public.notificacoes (empresa_id, membro_id, tipo, titulo) select pg_temp.c('emp'), pg_temp.c('enc'), 'x', 'Falsa'$$, 'N03 inserir');
select pg_temp.deve_falhar($$update public.notificacoes set titulo = 'Alterada'$$, 'N03b alterar título');
update public.notificacoes set lida_em = '2000-01-01' where tipo = 'atividade_atribuida';
do $$ begin assert (select lida_em > now() - interval '1 minute' from public.notificacoes where tipo = 'atividade_atribuida'), 'N03c lida com horário do servidor'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000b05');
update public.notificacoes set lida_em = now();
select pg_temp.como('00000000-0000-0000-0000-000000000b01');
do $$ begin assert (select count(*) from public.notificacoes) = 0, 'N03d não vê as dos outros'; end $$;

-- N04 reatribuir reabre a notificação lida
update public.atividades set responsavel_id = pg_temp.c('enc2') where id = pg_temp.c('a1');
update public.atividades set responsavel_id = pg_temp.c('enc') where id = pg_temp.c('a1');
select pg_temp.como('00000000-0000-0000-0000-000000000b02');
do $$ begin assert (select count(*) from public.notificacoes where tipo = 'atividade_atribuida' and lida_em is null) = 1, 'N04 reaberta, sem duplicar'; end $$;

-- N05 solicitação aberta avisa quem aprova
with s as (insert into public.solicitacoes (empresa_id, obra_id, titulo, itens) select pg_temp.c('emp'), pg_temp.c('o1'), 'Areia', '[{"descricao":"Areia média","quantidade":5,"unidade":"m³"}]' returning id) insert into ctx select 's1', id from s;
select pg_temp.como('00000000-0000-0000-0000-000000000b01');
do $$ begin assert (select count(*) from public.notificacoes where tipo = 'solicitacao_aprovacao' and origem_id = pg_temp.c('s1')) = 1, 'N05 aprovador notificado'; end $$;

-- N06 medição enviada avisa o cliente; encarregado (sem acesso a medições) não recebe
with s as (insert into public.contrato_itens (empresa_id, obra_id, codigo, descricao, unidade, quantidade, preco_unitario, ordem)
  select pg_temp.c('emp'), pg_temp.c('o1'), '1', 'Alvenaria', 'm²', 100, 80, 1 returning id) insert into ctx select 'i1', id from s;
with s as (insert into public.medicoes (empresa_id, obra_id, periodo_inicio, periodo_fim) select pg_temp.c('emp'), pg_temp.c('o1'), '2026-11-01', '2026-11-30' returning id) insert into ctx select 'm1', id from s;
insert into public.medicao_itens (empresa_id, obra_id, medicao_id, contrato_item_id, quantidade) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('m1'), pg_temp.c('i1'), 10;
update public.medicoes set status = 'enviada' where id = pg_temp.c('m1');
select pg_temp.como('00000000-0000-0000-0000-000000000b03');
do $$ begin assert (select count(*) from public.notificacoes where tipo = 'medicao_aprovacao' and titulo like 'Medição nº 1%') = 1, 'N06 cliente notificado'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000b02');
do $$ begin assert (select count(*) from public.notificacoes where tipo like 'medicao%') = 0, 'N06b sem permissão do módulo, sem notificação'; end $$;

-- N07 aprovação do cliente avisa o autor
select pg_temp.como('00000000-0000-0000-0000-000000000b03');
update public.medicoes set status = 'aprovada' where id = pg_temp.c('m1');
select pg_temp.como('00000000-0000-0000-0000-000000000b01');
do $$ begin assert (select count(*) from public.notificacoes where tipo = 'medicao_retorno' and titulo = 'Medição nº 1 aprovada') = 1, 'N07 autor notificado da aprovação'; end $$;

-- N08 funções internas não ficam expostas
select pg_temp.deve_falhar($$select public.fn_notificar(pg_temp.c('emp'), null, array[pg_temp.c('enc')], null, 'x', 'x', null, null, null, gen_random_uuid())$$, 'N08 fn_notificar');
select pg_temp.deve_falhar($$select public.fn_destinos(pg_temp.c('emp'), 'rdo', 'ver')$$, 'N08b fn_destinos');
reset role;
select 'TODOS OS TESTES DA FASE 5A PASSARAM' as resultado;
