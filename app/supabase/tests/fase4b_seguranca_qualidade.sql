-- =============================================================================
-- Testes: segurança do trabalho e qualidade (Fase 4B)
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-000000000901','adm.sq@teste.com'),
 ('00000000-0000-0000-0000-000000000902','tst.sq@teste.com'),
 ('00000000-0000-0000-0000-000000000903','enc.sq@teste.com'),
 ('00000000-0000-0000-0000-000000000904','col.sq@teste.com'),
 ('00000000-0000-0000-0000-000000000905','cli.sq@teste.com'),
 ('00000000-0000-0000-0000-000000000906','fis.sq@teste.com'),
 ('00000000-0000-0000-0000-000000000907','col2.sq@teste.com');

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
select pg_temp.como('00000000-0000-0000-0000-000000000901');
insert into ctx select 'emp', public.fn_criar_empresa('Construtora S Ltda', 'S', null, 'Adm S');
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome) select pg_temp.c('emp'),'PJ','Cliente S' returning id) insert into ctx select 'cli', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra S1', pg_temp.c('cli') returning id) insert into ctx select 'o1', id from s;
insert into public.convites (empresa_id, email, nome, perfil_id, cliente_id)
  select pg_temp.c('emp'), x.email, x.nome, p.id, case when x.perfil = 'Cliente' then pg_temp.c('cli') end
  from (values ('tst.sq@teste.com','Tec','Técnico de segurança'),('enc.sq@teste.com','Enc','Encarregado'),('col.sq@teste.com','Col','Colaborador'),('cli.sq@teste.com','Cli','Cliente'),('fis.sq@teste.com','Fis','Fiscal'),('col2.sq@teste.com','Col2','Colaborador')) x(email, nome, perfil)
  join public.perfis p on p.empresa_id = pg_temp.c('emp') and p.nome = x.perfil;
select pg_temp.como('00000000-0000-0000-0000-000000000902'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000903'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000904'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000905'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000906'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000907'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000901');
insert into public.obra_membros (obra_id, membro_id, empresa_id)
  select pg_temp.c('o1'), m.id, m.empresa_id from public.membros m where m.email in ('enc.sq@teste.com','col.sq@teste.com','fis.sq@teste.com','col2.sq@teste.com');
with s as (insert into public.colaboradores (empresa_id, nome, funcao, membro_id) select pg_temp.c('emp'), 'Carlos Pedreiro', 'Pedreiro', m.id from public.membros m where m.email = 'col.sq@teste.com' returning id) insert into ctx select 'c1', id from s;
with s as (insert into public.colaboradores (empresa_id, nome, funcao) select pg_temp.c('emp'), 'José Servente', 'Servente' returning id) insert into ctx select 'c2', id from s;

-- S01 DDS pelo encarregado
select pg_temp.como('00000000-0000-0000-0000-000000000903');
with s as (insert into public.dds (empresa_id, obra_id, data, tema, ministrante, participantes) select pg_temp.c('emp'), pg_temp.c('o1'), public.fn_hoje_br(), 'Trabalho em altura', 'Enc', '[]' returning id) insert into ctx select 'd1', id from s;
do $$ begin assert (select numero from public.dds where id = pg_temp.c('d1')) = 1, 'S01 numeração'; end $$;
select pg_temp.deve_falhar($$update public.dds set status = 'realizado' where id = pg_temp.c('d1')$$, 'S01b realizado sem participantes');
select pg_temp.deve_falhar($$insert into public.dds (empresa_id, obra_id, data, tema, ministrante, participantes, status) select pg_temp.c('emp'), pg_temp.c('o1'), public.fn_hoje_br() + 1, 'Futuro', 'Enc', '[{"nome":"A"}]', 'realizado'$$, 'S01c realizado no futuro');
update public.dds set participantes = jsonb_build_array(jsonb_build_object('colaborador_id', pg_temp.c('c1'), 'nome', 'Carlos Pedreiro')), status = 'realizado' where id = pg_temp.c('d1');
select pg_temp.deve_falhar($$update public.dds set tema = 'Outro tema' where id = pg_temp.c('d1')$$, 'S01d realizado imutável');
select pg_temp.como('00000000-0000-0000-0000-000000000905');
do $$ begin assert (select count(*) from public.dds) = 0, 'S01e cliente não vê DDS'; end $$;

-- S02 APR: autor não aprova; risco sem medida não aprova
select pg_temp.como('00000000-0000-0000-0000-000000000903');
with s as (insert into public.aprs (empresa_id, obra_id, atividade, data, riscos) select pg_temp.c('emp'), pg_temp.c('o1'), 'Montagem de andaime', public.fn_hoje_br(), '[{"etapa":"Montagem","perigo":"Queda","risco":"Fratura","medidas":""}]' returning id) insert into ctx select 'a1', id from s;
select pg_temp.deve_falhar($$update public.aprs set status = 'aprovada' where id = pg_temp.c('a1')$$, 'S02 encarregado não aprova');
select pg_temp.como('00000000-0000-0000-0000-000000000902');
select pg_temp.deve_falhar($$update public.aprs set status = 'aprovada' where id = pg_temp.c('a1')$$, 'S02b risco sem medida');
update public.aprs set riscos = '[{"etapa":"Montagem","perigo":"Queda","risco":"Fratura","medidas":"Cinto paraquedista com talabarte duplo e linha de vida"}]' where id = pg_temp.c('a1');
update public.aprs set status = 'aprovada' where id = pg_temp.c('a1');
do $$ begin assert (select aprovada_por from public.aprs where id = pg_temp.c('a1')) = '00000000-0000-0000-0000-000000000902', 'S02c aprovador registrado'; end $$;
select pg_temp.deve_falhar($$update public.aprs set atividade = 'x x x' where id = pg_temp.c('a1')$$, 'S02d aprovada imutável');
with s as (insert into public.aprs (empresa_id, obra_id, atividade, data, riscos) select pg_temp.c('emp'), pg_temp.c('o1'), 'Própria', public.fn_hoje_br(), '[{"perigo":"Queda","medidas":"Guarda-corpo"}]' returning id) insert into ctx select 'a2', id from s;
select pg_temp.deve_falhar($$update public.aprs set status = 'aprovada' where id = pg_temp.c('a2')$$, 'S02e autor não aprova a própria APR');

-- S03 PT
select pg_temp.como('00000000-0000-0000-0000-000000000903');
with s as (insert into public.permissoes_trabalho (empresa_id, obra_id, tipo, atividade, local, inicio, fim, apr_id, executantes, checklist)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'altura', 'Montagem de andaime fachadeiro', 'Fachada norte', now(), now() + interval '8 hours', pg_temp.c('a1'),
         '[{"nome":"Carlos Pedreiro"}]', '[{"item":"Linha de vida instalada","ok":true},{"item":"Treinamento NR-35 válido","ok":false}]' returning id) insert into ctx select 'pt', id from s;
select pg_temp.deve_falhar($$insert into public.permissoes_trabalho (empresa_id, obra_id, tipo, atividade, local, inicio, fim) select pg_temp.c('emp'), pg_temp.c('o1'), 'quente', 'Solda', 'Galpão', now(), now() + interval '25 hours'$$, 'S03 janela > 24h');
select pg_temp.como('00000000-0000-0000-0000-000000000902');
select pg_temp.deve_falhar($$update public.permissoes_trabalho set status = 'liberada' where id = pg_temp.c('pt')$$, 'S03b checklist incompleto');
update public.permissoes_trabalho set checklist = '[{"item":"Linha de vida instalada","ok":true},{"item":"Treinamento NR-35 válido","ok":true}]' where id = pg_temp.c('pt');
update public.permissoes_trabalho set status = 'liberada' where id = pg_temp.c('pt');
select pg_temp.deve_falhar($$update public.permissoes_trabalho set local = 'Outro' where id = pg_temp.c('pt')$$, 'S03c liberada imutável');
select pg_temp.como('00000000-0000-0000-0000-000000000903');
update public.permissoes_trabalho set status = 'encerrada' where id = pg_temp.c('pt');
do $$ begin assert (select encerrada_em is not null and liberada_por = '00000000-0000-0000-0000-000000000902' from public.permissoes_trabalho where id = pg_temp.c('pt')), 'S03d liberação e encerramento registrados'; end $$;

-- S04 EPI
select pg_temp.como('00000000-0000-0000-0000-000000000903');
with s as (insert into public.epi_entregas (empresa_id, obra_id, colaborador_id, epi, ca, data_entrega, troca_prevista) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c1'), 'Capacete classe B', '31469', public.fn_hoje_br(), public.fn_hoje_br() + 365 returning id) insert into ctx select 'e1', id from s;
insert into public.epi_entregas (empresa_id, obra_id, colaborador_id, epi, data_entrega) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c2'), 'Luva de raspa', public.fn_hoje_br();
select pg_temp.deve_falhar($$insert into public.epi_entregas (empresa_id, obra_id, colaborador_id, epi, ca, data_entrega) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c1'), 'Bota', 'CA-12', public.fn_hoje_br()$$, 'S04 CA inválido');
select pg_temp.deve_falhar($$update public.epi_entregas set epi = 'Outro' where id = pg_temp.c('e1')$$, 'S04b entrega imutável');
update public.epi_entregas set devolvido_em = public.fn_hoje_br() where id = pg_temp.c('e1');
select pg_temp.deve_falhar($$update public.epi_entregas set devolvido_em = null where id = pg_temp.c('e1')$$, 'S04c devolução não se desfaz');
select pg_temp.como('00000000-0000-0000-0000-000000000904');
do $$ begin assert (select count(*) from public.epi_entregas) = 1, 'S04d colaborador vê só os próprios EPIs'; end $$;
select pg_temp.deve_falhar($$insert into public.epi_entregas (empresa_id, obra_id, colaborador_id, epi, data_entrega) select pg_temp.c('emp'), pg_temp.c('o1'), pg_temp.c('c1'), 'Óculos', public.fn_hoje_br()$$, 'S04e colaborador não registra entrega');
select pg_temp.como('00000000-0000-0000-0000-000000000907');
do $$ begin assert (select count(*) from public.epi_entregas) = 0, 'S04f outro colaborador não vê EPIs alheios'; end $$;

-- S05 inspeção de qualidade (fiscal) gera NC
select pg_temp.como('00000000-0000-0000-0000-000000000906');
with s as (insert into public.inspecoes (empresa_id, obra_id, servico, local, data, itens) select pg_temp.c('emp'), pg_temp.c('o1'), 'Alvenaria de vedação', 'Bloco A - 2º pav.', public.fn_hoje_br(),
  '[{"id":"1","criterio":"Prumo dentro de 3 mm/m","resultado":"conforme"},{"id":"2","criterio":"Amarração nos pilares com tela","resultado":"nao_conforme","observacao":"Faltou tela no P12"},{"id":"3","criterio":"Vergas e contravergas","resultado":null}]' returning id) insert into ctx select 'i1', id from s;
select pg_temp.deve_falhar($$update public.inspecoes set status = 'concluida' where id = pg_temp.c('i1')$$, 'S05 item sem avaliação');
update public.inspecoes set itens = jsonb_set(itens, '{2,resultado}', '"na"') where id = pg_temp.c('i1');
update public.inspecoes set status = 'concluida' where id = pg_temp.c('i1');
do $$ begin
  assert (select resultado from public.inspecoes where id = pg_temp.c('i1')) = 'reprovada', 'S05b resultado reprovada';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.ocorrencias where inspecao_id = pg_temp.c('i1') and tipo = 'nao_conformidade' and status = 'aberta') = 1, 'S05c NC aberta automaticamente';
  assert (select descricao like '%Faltou tela no P12%' from public.ocorrencias where inspecao_id = pg_temp.c('i1')), 'S05d NC com observação';
end $$;
set role authenticated;
select pg_temp.deve_falhar($$update public.inspecoes set servico = 'Outro serviço' where id = pg_temp.c('i1')$$, 'S05e concluída imutável');
with s as (insert into public.inspecoes (empresa_id, obra_id, servico, data, itens, inspecao_origem_id) select pg_temp.c('emp'), pg_temp.c('o1'), 'Alvenaria de vedação (reinspeção)', public.fn_hoje_br(), '[{"id":"2","criterio":"Amarração nos pilares com tela","resultado":"conforme"}]', pg_temp.c('i1') returning id) insert into ctx select 'i2', id from s;
update public.inspecoes set status = 'concluida' where id = pg_temp.c('i2');
do $$ begin assert (select resultado from public.inspecoes where id = pg_temp.c('i2')) = 'aprovada', 'S05f reinspeção aprovada'; end $$;
select pg_temp.deve_falhar($$insert into public.inspecoes (empresa_id, obra_id, servico, data, itens) select pg_temp.c('emp'), pg_temp.c('o1'), 'Inválida', public.fn_hoje_br(), '[{"criterio":"x","resultado":"talvez"}]'$$, 'S05g item inválido');
select pg_temp.como('00000000-0000-0000-0000-000000000905');
do $$ begin assert (select count(*) from public.inspecoes) + (select count(*) from public.aprs) + (select count(*) from public.permissoes_trabalho) + (select count(*) from public.epi_entregas) = 0, 'S06 cliente não vê segurança/qualidade'; end $$;
select pg_temp.deve_falhar($$insert into public.inspecoes (empresa_id, obra_id, servico, data) select pg_temp.c('emp'), pg_temp.c('o1'), 'Cliente', public.fn_hoje_br()$$, 'S06b cliente não inspeciona');

reset role;
select 'TODOS OS TESTES DA FASE 4B PASSARAM' as resultado;
