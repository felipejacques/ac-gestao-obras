-- =============================================================================
-- Testes de segurança e regras: colaboradores, equipes, jornada e calendário (Fase 3B)
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-000000000601','adm.j@teste.com'),
 ('00000000-0000-0000-0000-000000000602','colab.j@teste.com'),
 ('00000000-0000-0000-0000-000000000603','cli.j@teste.com'),
 ('00000000-0000-0000-0000-000000000604','enc.j@teste.com'),
 ('00000000-0000-0000-0000-000000000605','outra.j@teste.com');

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
select pg_temp.como('00000000-0000-0000-0000-000000000601');
insert into ctx select 'emp', public.fn_criar_empresa('Construtora J Ltda', 'J', null, 'Adm J');
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome) select pg_temp.c('emp'),'PJ','Cliente J' returning id) insert into ctx select 'cli', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra J1', pg_temp.c('cli') returning id) insert into ctx select 'o1', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra J2', pg_temp.c('cli') returning id) insert into ctx select 'o2', id from s;
insert into public.convites (empresa_id, email, nome, perfil_id)
  select pg_temp.c('emp'), 'colab.j@teste.com', 'Colab J', p.id from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Colaborador';
insert into public.convites (empresa_id, email, nome, perfil_id)
  select pg_temp.c('emp'), 'enc.j@teste.com', 'Enc J', p.id from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Encarregado';
insert into public.convites (empresa_id, email, nome, perfil_id, cliente_id)
  select pg_temp.c('emp'), 'cli.j@teste.com', 'Cliente J', p.id, pg_temp.c('cli') from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Cliente';
select pg_temp.como('00000000-0000-0000-0000-000000000602'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000603'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000604'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000601');
insert into public.obra_membros (obra_id, membro_id, empresa_id)
  select pg_temp.c('o1'), m.id, m.empresa_id from public.membros m where m.email in ('colab.j@teste.com','enc.j@teste.com');

-- J01 colaboradores: CPF validado e único, qualificações com validade
with s as (insert into public.colaboradores (empresa_id, nome, cpf, funcao, membro_id, qualificacoes)
  select pg_temp.c('emp'), 'Carlos Pedreiro', '529.982.247-25', 'Pedreiro', m.id, '[{"nome":"NR-35","validade":"2027-06-30"}]'::jsonb
    from public.membros m where m.email = 'colab.j@teste.com' returning id) insert into ctx select 'c1', id from s;
with s as (insert into public.colaboradores (empresa_id, nome, funcao, vinculo, empresa_terceira) select pg_temp.c('emp'), 'José Servente', 'Servente', 'terceiro', 'Empreiteira X' returning id) insert into ctx select 'c2', id from s;
do $$ begin assert (select cpf from public.colaboradores where id = pg_temp.c('c1')) = '52998224725', 'J01 CPF só dígitos'; end $$;
select pg_temp.deve_falhar($$insert into public.colaboradores (empresa_id, nome, cpf) select pg_temp.c('emp'), 'CPF errado', '52998224724'$$, 'J01b CPF inválido');
select pg_temp.deve_falhar($$insert into public.colaboradores (empresa_id, nome, cpf) select pg_temp.c('emp'), 'CPF repetido', '52998224725'$$, 'J01c CPF repetido');
select pg_temp.deve_falhar($$insert into public.colaboradores (empresa_id, nome, qualificacoes) select pg_temp.c('emp'), 'Qualif ruim', '[{"nome":"NR-10","validade":"30/06/2027"}]'$$, 'J01d validade fora do formato');

-- J02 equipes
with s as (insert into public.equipes (empresa_id, nome, obra_id, encarregado_id, integrantes)
  select pg_temp.c('emp'), 'Alvenaria A', pg_temp.c('o1'), pg_temp.c('c1'), array[pg_temp.c('c1'), pg_temp.c('c2')] returning id) insert into ctx select 'e1', id from s;
select pg_temp.deve_falhar($$insert into public.equipes (empresa_id, nome, integrantes) select pg_temp.c('emp'), 'Fantasma', array[gen_random_uuid()]$$, 'J02 integrante inexistente');

-- J03 jornada: horas calculadas, data futura, dia repetido, tipos
with s as (insert into public.jornadas (empresa_id, obra_id, colaborador_id, data, entrada, saida, intervalo_min)
  select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c2'), public.fn_hoje_br() - 1, '07:00', '17:48', 60 returning id) insert into ctx select 'j1', id from s;
do $$ begin
  assert (select horas from public.jornadas where id = pg_temp.c('j1')) = 9.8, 'J03 horas = 10h48 - 1h';
  assert (select horas_extras from public.jornadas where id = pg_temp.c('j1')) = 1.8, 'J03b extras acima de 8h';
end $$;
select pg_temp.deve_falhar($$insert into public.jornadas (empresa_id, obra_id, colaborador_id, data, entrada, saida) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c2'), public.fn_hoje_br() + 1, '07:00', '16:00'$$, 'J03c data futura');
select pg_temp.deve_falhar($$insert into public.jornadas (empresa_id, obra_id, colaborador_id, data, entrada, saida) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c2'), public.fn_hoje_br() - 1, '07:00', '16:00'$$, 'J03d mesmo dia e obra');
select pg_temp.deve_falhar($$insert into public.jornadas (empresa_id, obra_id, colaborador_id, data) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c2'), public.fn_hoje_br()$$, 'J03e trabalho sem horários');
select pg_temp.deve_falhar($$insert into public.jornadas (empresa_id, obra_id, colaborador_id, data, entrada, saida) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c2'), public.fn_hoje_br() - 2, '06:00', '23:30'$$, 'J03f mais de 16 h');
insert into public.jornadas (empresa_id, obra_id, colaborador_id, data, tipo, entrada, saida) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c2'), public.fn_hoje_br() - 3, 'atestado', '07:00', '16:00';
do $$ begin assert (select horas from public.jornadas where data = public.fn_hoje_br() - 3) = 0 and (select entrada from public.jornadas where data = public.fn_hoje_br() - 3) is null, 'J03g atestado zera horas'; end $$;
insert into public.jornadas (empresa_id, obra_id, colaborador_id, data, entrada, saida, intervalo_min) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c2'), public.fn_hoje_br() - 4, '22:00', '05:00', 30;
do $$ begin assert (select horas from public.jornadas where data = public.fn_hoje_br() - 4) = 6.5, 'J03h virada da meia-noite'; end $$;

-- J04 colaborador: só a própria jornada; não vê cadastro dos outros
select pg_temp.como('00000000-0000-0000-0000-000000000602');
with s as (insert into public.jornadas (empresa_id, obra_id, colaborador_id, data, entrada, saida, intervalo_min)
  select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c1'), public.fn_hoje_br(), '07:00', '16:00', 60 returning id) insert into ctx select 'j2', id from s;
select pg_temp.deve_falhar($$insert into public.jornadas (empresa_id, obra_id, colaborador_id, data, entrada, saida) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c2'), public.fn_hoje_br(), '07:00', '16:00'$$, 'J04 jornada de outro');
select pg_temp.deve_falhar($$insert into public.jornadas (empresa_id, obra_id, colaborador_id, data, entrada, saida) select pg_temp.c('emp'), pg_temp.c('o2'), pg_temp.c('c1'), public.fn_hoje_br(), '07:00', '16:00'$$, 'J04b obra sem vínculo');
do $$ begin
  assert (select count(*) from public.jornadas) = 1, 'J04c colaborador vê só a sua jornada';
  assert (select count(*) from public.colaboradores) = 1, 'J04d colaborador vê só o próprio cadastro';
  assert (select count(*) from public.equipes) = 0, 'J04e colaborador não vê equipes';
end $$;
select pg_temp.deve_falhar($$update public.jornadas set status = 'aprovada' where id = pg_temp.c('j2')$$, 'J04f colaborador não aprova');

-- J05 encarregado aponta para a equipe; aprovação e bloqueio
select pg_temp.como('00000000-0000-0000-0000-000000000604');
insert into public.jornadas (empresa_id, obra_id, colaborador_id, data, entrada, saida, intervalo_min) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c2'), public.fn_hoje_br(), '07:00', '17:00', 60;
do $$ begin assert (select count(*) from public.colaboradores) = 2, 'J05 encarregado vê colaboradores para apontar'; end $$;
select pg_temp.deve_falhar($$insert into public.colaboradores (empresa_id, nome) select pg_temp.c('emp'), 'Novo pelo encarregado'$$, 'J05b encarregado não cadastra colaborador');
select pg_temp.como('00000000-0000-0000-0000-000000000601');
select pg_temp.deve_falhar($$update public.jornadas set status = 'reprovada' where id = pg_temp.c('j1')$$, 'J05c reprovar sem motivo');
update public.jornadas set status = 'aprovada' where id = pg_temp.c('j1');
do $$ begin assert (select aprovada_por from public.jornadas where id = pg_temp.c('j1')) is not null, 'J05d aprovador registrado'; end $$;
select pg_temp.deve_falhar($$update public.jornadas set saida = '18:00' where id = pg_temp.c('j1')$$, 'J05e aprovada bloqueada');
select pg_temp.deve_falhar($$update public.jornadas set status = 'registrada' where id = pg_temp.c('j1')$$, 'J05f reabrir sem motivo');
update public.jornadas set status = 'registrada', motivo_status = 'Saída lançada errada' where id = pg_temp.c('j1');
update public.jornadas set saida = '17:00' where id = pg_temp.c('j1');
do $$ begin assert (select horas from public.jornadas where id = pg_temp.c('j1')) = 9, 'J05g correção após reabrir'; end $$;

-- J06 cliente não vê jornada nem colaboradores; calendário com visibilidade
with s as (insert into public.calendario_eventos (empresa_id, obra_id, titulo, tipo, inicio) select pg_temp.c('emp'), pg_temp.c('o1'), 'Visita técnica', 'visita', now() + interval '2 days' returning id) insert into ctx select 'ev1', id from s;
insert into public.calendario_eventos (empresa_id, obra_id, titulo, tipo, inicio, visivel_cliente) select pg_temp.c('emp'), pg_temp.c('o1'), 'Entrega da estrutura', 'entrega', now() + interval '9 days', true;
insert into public.calendario_eventos (empresa_id, titulo, tipo, inicio, dia_inteiro) select pg_temp.c('emp'), 'Aniversário da cidade', 'feriado', now() + interval '20 days', true;
select pg_temp.deve_falhar($$insert into public.calendario_eventos (empresa_id, titulo, inicio, fim) select pg_temp.c('emp'), 'Datas invertidas', now(), now() - interval '1 hour'$$, 'J06 fim antes do início');
select pg_temp.como('00000000-0000-0000-0000-000000000603');
do $$ begin
  assert (select count(*) from public.jornadas) = 0 and (select count(*) from public.colaboradores) = 0, 'J06b cliente não vê jornada nem pessoas';
end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000602');
do $$ begin assert (select count(*) from public.calendario_eventos) = 3, 'J06c colaborador vê eventos das suas obras e gerais'; end $$;
select pg_temp.deve_falhar($$insert into public.calendario_eventos (empresa_id, titulo, inicio) select pg_temp.c('emp'), 'Evento do colaborador', now()$$, 'J06d colaborador não cria evento');

-- J07 isolamento
select pg_temp.como('00000000-0000-0000-0000-000000000605');
do $$ begin
  assert (select count(*) from public.colaboradores) = 0 and (select count(*) from public.jornadas) = 0
     and (select count(*) from public.equipes) = 0 and (select count(*) from public.calendario_eventos) = 0, 'J07 outro usuário não vê nada';
end $$;

reset role;
select 'TODOS OS TESTES DA FASE 3B PASSARAM' as resultado;
