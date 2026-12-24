-- =============================================================================
-- Testes de segurança e regras das ordens de serviço (Fase 2B)
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-000000000301','adm.os@teste.com'),
 ('00000000-0000-0000-0000-000000000302','colab.os@teste.com'),
 ('00000000-0000-0000-0000-000000000303','cli.os@teste.com'),
 ('00000000-0000-0000-0000-000000000304','colab2.os@teste.com'),
 ('00000000-0000-0000-0000-000000000305','outra.os@teste.com');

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

set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-000000000301');
insert into ctx select 'emp', public.fn_criar_empresa('Construtora OS Ltda', 'OS', null, 'Adm OS');
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome) select pg_temp.c('emp'),'PJ','Cliente O' returning id) insert into ctx select 'cli', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra O1', pg_temp.c('cli') returning id) insert into ctx select 'o1', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra O2', pg_temp.c('cli') returning id) insert into ctx select 'o2', id from s;
insert into public.convites (empresa_id, email, nome, perfil_id)
  select pg_temp.c('emp'), e, n, p.id from public.perfis p, (values ('colab.os@teste.com','Colab OS'), ('colab2.os@teste.com','Colab2 OS')) v(e, n)
   where p.empresa_id = pg_temp.c('emp') and p.nome = 'Colaborador';
insert into public.convites (empresa_id, email, nome, perfil_id, cliente_id)
  select pg_temp.c('emp'), 'cli.os@teste.com', 'Cliente OS', p.id, pg_temp.c('cli') from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Cliente';
select pg_temp.como('00000000-0000-0000-0000-000000000302'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000304'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000303'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000301');
insert into ctx select 'm_colab', id from public.membros where email = 'colab.os@teste.com';
insert into ctx select 'm_colab2', id from public.membros where email = 'colab2.os@teste.com';
insert into public.obra_membros (obra_id, membro_id, empresa_id)
  select pg_temp.c('o1'), m.id, m.empresa_id from public.membros m where m.email in ('colab.os@teste.com','colab2.os@teste.com');

-- O01 numeração por obra; estado inicial forçado pelo servidor
with s as (insert into public.ordens_servico (empresa_id, obra_id, titulo, responsavel_id, checklist)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'Instalar quadro de distribuição', pg_temp.c('m_colab'),
         '[{"id":"c1","item":"Fixar quadro","feito":false},{"id":"c2","item":"Testar disjuntores","feito":false}]'::jsonb returning id) insert into ctx select 'os1', id from s;
with s as (insert into public.ordens_servico (empresa_id, obra_id, titulo) select pg_temp.c('emp'), pg_temp.c('o1'), 'Reparo de calha' returning id) insert into ctx select 'os2', id from s;
with s as (insert into public.ordens_servico (empresa_id, obra_id, titulo) select pg_temp.c('emp'), pg_temp.c('o2'), 'Inspeção' returning id) insert into ctx select 'os3', id from s;
do $$ begin
  assert (select numero from public.ordens_servico where id = pg_temp.c('os1')) = 1, 'O01 OS nº 1';
  assert (select numero from public.ordens_servico where id = pg_temp.c('os2')) = 2, 'O01 OS nº 2';
  assert (select numero from public.ordens_servico where id = pg_temp.c('os3')) = 1, 'O01 numeração por obra';
end $$;
select pg_temp.deve_falhar($$insert into public.ordens_servico (empresa_id, obra_id, titulo, status) select pg_temp.c('emp'), pg_temp.c('o1'), 'Já finalizada', 'finalizada'$$, 'O01b status inicial');
select pg_temp.deve_falhar($$update public.ordens_servico set numero = 50 where id = pg_temp.c('os1')$$, 'O01c número fixo');

-- O02 colaborador: vê só as OS em que é responsável/equipe; não abre OS; não altera planejamento
select pg_temp.como('00000000-0000-0000-0000-000000000302');
do $$ begin
  assert (select count(*) from public.ordens_servico) = 1, 'O02 colaborador vê só a própria OS';
end $$;
select pg_temp.deve_falhar($$insert into public.ordens_servico (empresa_id, obra_id, titulo) select pg_temp.c('emp'), pg_temp.c('o1'), 'OS do colaborador'$$, 'O02b colaborador não abre OS');
select pg_temp.deve_falhar($$update public.ordens_servico set titulo = 'Outro título' where id = pg_temp.c('os1')$$, 'O02c colaborador não altera planejamento');
-- O03 execução só depois de iniciar
select pg_temp.deve_falhar($$update public.ordens_servico set relato_execucao = 'Feito' where id = pg_temp.c('os1')$$, 'O03 relato antes de iniciar');
-- O04 iniciar com horário do aparelho
update public.ordens_servico set status = 'em_execucao', evento_dispositivo = jsonb_build_object('em', now() - interval '2 hours', 'latitude', -23.5, 'longitude', -46.6)
 where id = pg_temp.c('os1');
do $$ declare o public.ordens_servico; begin
  select * into o from public.ordens_servico where id = pg_temp.c('os1');
  assert o.status = 'em_execucao', 'O04 iniciada';
  assert jsonb_array_length(o.execucao) = 1 and o.execucao->0->>'evento' = 'iniciar', 'O04 evento registrado';
  assert o.iniciado_em < now() - interval '1 hour', 'O04 horário do aparelho preservado';
  assert o.evento_dispositivo is null, 'O04 dados do evento consumidos';
  assert (o.execucao->0->>'latitude')::numeric = -23.5, 'O04 localização registrada';
end $$;
-- O05 horário do aparelho no futuro é recusado (usa o do servidor)
-- pausa exige motivo
select pg_temp.deve_falhar($$update public.ordens_servico set status = 'pausada' where id = pg_temp.c('os1')$$, 'O05 pausa sem motivo');
update public.ordens_servico set status = 'pausada', motivo_status = 'Falta de material', evento_dispositivo = jsonb_build_object('em', now() - interval '1 hour')
 where id = pg_temp.c('os1');
do $$ begin
  assert (select tempo_execucao_min from public.ordens_servico where id = pg_temp.c('os1')) between 59 and 61, 'O05 tempo de execução = 60 min';
end $$;
update public.ordens_servico set status = 'em_execucao', evento_dispositivo = jsonb_build_object('em', now() + interval '3 days') where id = pg_temp.c('os1');
do $$ begin
  assert ((select execucao->2->>'em' from public.ordens_servico where id = pg_temp.c('os1'))::timestamptz) <= now() + interval '1 minute', 'O05b horário futuro ignorado';
end $$;
-- O06 checklist e materiais pelo executor
update public.ordens_servico set checklist = '[{"id":"c1","item":"Fixar quadro","feito":true},{"id":"c2","item":"Testar disjuntores","feito":false}]',
  materiais = '[{"id":"m1","descricao":"Disjuntor 20 A","quantidade":4,"unidade":"un"}]' where id = pg_temp.c('os1');
select pg_temp.deve_falhar($$update public.ordens_servico set checklist = '[{"id":"c9","item":"Item novo","feito":false}]' where id = pg_temp.c('os1')$$, 'O06 executor não muda itens do checklist');
-- O07 finalizar exige relato e pendências quando o checklist está incompleto
select pg_temp.deve_falhar($$update public.ordens_servico set status = 'finalizada' where id = pg_temp.c('os1')$$, 'O07 sem relato');
select pg_temp.deve_falhar($$update public.ordens_servico set status = 'finalizada', relato_execucao = 'Quadro instalado' where id = pg_temp.c('os1')$$, 'O07b checklist incompleto sem pendências');
update public.ordens_servico set status = 'finalizada', relato_execucao = 'Quadro instalado e energizado', pendencias = 'Teste dos disjuntores amanhã'
 where id = pg_temp.c('os1');
do $$ begin
  assert (select status from public.ordens_servico where id = pg_temp.c('os1')) = 'finalizada', 'O07 finalizada';
  assert (select finalizado_em from public.ordens_servico where id = pg_temp.c('os1')) is not null, 'O07 data de finalização';
end $$;
-- O08 bloqueio após finalizar; colaborador não aprova
select pg_temp.deve_falhar($$update public.ordens_servico set relato_execucao = 'mudança' where id = pg_temp.c('os1')$$, 'O08 bloqueada');
select pg_temp.deve_falhar($$update public.ordens_servico set status = 'aprovada' where id = pg_temp.c('os1')$$, 'O08b colaborador não aprova');
select pg_temp.deve_falhar($$update public.ordens_servico set execucao = '[]' where id = pg_temp.c('os1')$$, 'O08c histórico de execução imutável');

-- O09 colaborador 2 (mesma obra, fora da OS) não vê nem executa
select pg_temp.como('00000000-0000-0000-0000-000000000304');
do $$ begin assert (select count(*) from public.ordens_servico) = 0, 'O09 colaborador fora da equipe não vê OS'; end $$;

-- O10 cliente: vê OS finalizada, assina; não executa
select pg_temp.como('00000000-0000-0000-0000-000000000303');
do $$ begin assert (select count(*) from public.ordens_servico) = 1, 'O10 cliente vê apenas a OS finalizada'; end $$;
insert into public.assinaturas (empresa_id, obra_id, entidade, entidade_id, papel, nome, imagem, declaracao_aceita)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'os', pg_temp.c('os1'), 'Cliente', 'Cliente OS', 'data:image/png;base64,' || repeat('A', 300), true;
do $$ begin
  assert (select hash_conteudo from public.assinaturas where entidade_id = pg_temp.c('os1')) ~ '^[0-9a-f]{64}$', 'O10 hash do conteúdo da OS';
end $$;
select pg_temp.deve_falhar($$update public.ordens_servico set status = 'aprovada' where id = pg_temp.c('os1')$$, 'O10b cliente não aprova OS');

-- O11 assinatura só em OS finalizada
select pg_temp.como('00000000-0000-0000-0000-000000000301');
select pg_temp.deve_falhar($$insert into public.assinaturas (empresa_id, obra_id, entidade, entidade_id, papel, nome, imagem, declaracao_aceita)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'os', pg_temp.c('os2'), 'Gestor', 'Adm OS', 'data:image/png;base64,' || repeat('A', 300), true$$, 'O11');
-- O12 aprovar (com assinatura); OS sem assinatura não é aprovada
update public.ordens_servico set status = 'aprovada' where id = pg_temp.c('os1');
do $$ begin
  assert (select aprovado_por from public.ordens_servico where id = pg_temp.c('os1')) = '00000000-0000-0000-0000-000000000301', 'O12 aprovada';
end $$;
-- O13 reabrir exige motivo (OS finalizada sem assinatura)
update public.ordens_servico set status = 'em_execucao' where id = pg_temp.c('os2');
update public.ordens_servico set status = 'finalizada', relato_execucao = 'Calha trocada' where id = pg_temp.c('os2');
select pg_temp.deve_falhar($$update public.ordens_servico set status = 'aprovada' where id = pg_temp.c('os2')$$, 'O12b aprovação sem assinatura');
select pg_temp.deve_falhar($$update public.ordens_servico set status = 'em_execucao' where id = pg_temp.c('os2')$$, 'O13 reabrir sem motivo');
update public.ordens_servico set status = 'em_execucao', motivo_status = 'Vazamento persiste' where id = pg_temp.c('os2');
do $$ begin
  assert (select execucao->-1->>'evento' from public.ordens_servico where id = pg_temp.c('os2')) = 'reabrir', 'O13 reaberta';
  assert (select finalizado_em from public.ordens_servico where id = pg_temp.c('os2')) is null, 'O13 finalização limpa';
end $$;
-- O14 cancelar exige motivo; aprovada não é cancelada
select pg_temp.deve_falhar($$update public.ordens_servico set status = 'cancelada' where id = pg_temp.c('os3')$$, 'O14 cancelar sem motivo');
update public.ordens_servico set status = 'cancelada', motivo_status = 'Serviço incluído em outra OS' where id = pg_temp.c('os3');
select pg_temp.deve_falhar($$update public.ordens_servico set status = 'cancelada', motivo_status = 'teste de bloqueio' where id = pg_temp.c('os1')$$, 'O14b aprovada não cancela');
-- O15 arquivar só aberta/cancelada, com justificativa; sem DELETE
update public.ordens_servico set arquivado_em = now(), motivo_arquivamento = 'Cancelada e substituída' where id = pg_temp.c('os3');
select pg_temp.deve_falhar($$update public.ordens_servico set arquivado_em = now(), motivo_arquivamento = 'Tentativa indevida' where id = pg_temp.c('os1')$$, 'O15 aprovada não arquiva');
select pg_temp.deve_falhar($$delete from public.ordens_servico where id = pg_temp.c('os2')$$, 'O15b sem DELETE');
-- O16 fotos da OS: executor pode durante a execução; não depois
select pg_temp.como('00000000-0000-0000-0000-000000000302');
select pg_temp.deve_falhar($$insert into public.arquivos (empresa_id, obra_id, entidade, entidade_id, tipo, caminho, mime, tamanho)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'os', pg_temp.c('os1'), 'foto', pg_temp.c('emp') || '/obras/' || pg_temp.c('o1') || '/os/x.jpg', 'image/jpeg', 100$$, 'O16 foto em OS aprovada');
select pg_temp.como('00000000-0000-0000-0000-000000000301');
update public.ordens_servico set responsavel_id = pg_temp.c('m_colab') where id = pg_temp.c('os2');
select pg_temp.como('00000000-0000-0000-0000-000000000302');
insert into public.arquivos (empresa_id, obra_id, entidade, entidade_id, tipo, caminho, mime, tamanho)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'os', pg_temp.c('os2'), 'foto', pg_temp.c('emp') || '/obras/' || pg_temp.c('o1') || '/os/y.jpg', 'image/jpeg', 100;
do $$ begin assert (select count(*) from public.arquivos where entidade_id = pg_temp.c('os2')) = 1, 'O16b executor anexa foto'; end $$;
-- O17 outra empresa não vê nada
select pg_temp.como('00000000-0000-0000-0000-000000000305');
insert into ctx select 'emp2', public.fn_criar_empresa('Outra Ltda', 'Outra', null, 'Outra');
do $$ begin
  assert (select count(*) from public.ordens_servico) = 0, 'O17 isolamento entre empresas';
  assert (select count(*) from public.assinaturas where entidade = 'os') = 0, 'O17 assinaturas isoladas';
end $$;
do $$ declare n int; begin
  update public.ordens_servico set titulo = 'invasão' where id = pg_temp.c('os2');
  get diagnostics n = row_count;
  assert n = 0, 'O17b outra empresa não altera OS';
end $$;

reset role;
select 'TODOS OS TESTES DAS ORDENS DE SERVIÇO (FASE 2B) PASSARAM' as resultado;
