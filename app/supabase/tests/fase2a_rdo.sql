-- =============================================================================
-- Testes de segurança e regras do RDO (Fase 2A): numeração, status, bloqueio,
-- revisões, assinaturas, arquivos e isolamento entre empresas.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-000000000201','adm.rdo@teste.com'),
 ('00000000-0000-0000-0000-000000000202','colab.rdo@teste.com'),
 ('00000000-0000-0000-0000-000000000203','cli.rdo@teste.com'),
 ('00000000-0000-0000-0000-000000000204','colab2.rdo@teste.com'),
 ('00000000-0000-0000-0000-000000000205','outra.rdo@teste.com');

create or replace function pg_temp.como(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p::text, false); end $$;
-- espera erro: executa o SQL e falha o teste se ele passar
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
select pg_temp.como('00000000-0000-0000-0000-000000000201');
insert into ctx select 'emp', public.fn_criar_empresa('Construtora RDO Ltda', 'RDO', null, 'Adm RDO');
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome) select pg_temp.c('emp'),'PJ','Cliente R' returning id) insert into ctx select 'cli', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra R1', pg_temp.c('cli') returning id) insert into ctx select 'o1', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra R2', pg_temp.c('cli') returning id) insert into ctx select 'o2', id from s;
insert into public.convites (empresa_id, email, nome, perfil_id)
  select pg_temp.c('emp'), 'colab.rdo@teste.com', 'Colab RDO', p.id from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Colaborador';
insert into public.convites (empresa_id, email, nome, perfil_id)
  select pg_temp.c('emp'), 'colab2.rdo@teste.com', 'Colab2 RDO', p.id from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Colaborador';
insert into public.convites (empresa_id, email, nome, perfil_id, cliente_id)
  select pg_temp.c('emp'), 'cli.rdo@teste.com', 'Cliente RDO', p.id, pg_temp.c('cli') from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Cliente';
select pg_temp.como('00000000-0000-0000-0000-000000000202'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000204'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000203'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000201');
insert into public.obra_membros (obra_id, membro_id, empresa_id)
  select pg_temp.c('o1'), m.id, m.empresa_id from public.membros m where m.email in ('colab.rdo@teste.com','colab2.rdo@teste.com');

-- R01 numeração por obra
with s as (insert into public.rdos (id, empresa_id, obra_id, data) select gen_random_uuid(), pg_temp.c('emp'), pg_temp.c('o1'), date '2026-12-01' returning id) insert into ctx select 'r_adm', id from s;
with s as (insert into public.rdos (empresa_id, obra_id, data) select pg_temp.c('emp'), pg_temp.c('o2'), date '2026-12-01' returning id) insert into ctx select 'r_o2', id from s;
do $$ begin
  assert (select numero from public.rdos where id = pg_temp.c('r_adm')) = 1, 'R01 primeiro RDO da obra 1 é nº 1';
  assert (select numero from public.rdos where id = pg_temp.c('r_o2')) = 1, 'R01 numeração é por obra';
end $$;
-- R02 um RDO por obra e data
select pg_temp.deve_falhar($$insert into public.rdos (empresa_id, obra_id, data) select pg_temp.c('emp'), pg_temp.c('o1'), date '2026-12-01'$$, 'R02');
-- R02b número não pode ser escolhido nem alterado
select pg_temp.deve_falhar($$update public.rdos set numero = 99 where id = pg_temp.c('r_adm')$$, 'R02b');

-- R03 colaborador cria RDO na obra vinculada; não cria em obra sem vínculo
select pg_temp.como('00000000-0000-0000-0000-000000000202');
with s as (insert into public.rdos (empresa_id, obra_id, data, status, mao_obra)
  select pg_temp.c('emp'), pg_temp.c('o1'), date '2026-12-02', 'em_preenchimento',
         '[{"id":"a","funcao":"Pedreiro","quantidade":3,"horas":8}]'::jsonb returning id) insert into ctx select 'r1', id from s;
do $$ begin
  assert (select numero from public.rdos where id = pg_temp.c('r1')) = 2, 'R03 colaborador cria RDO nº 2';
end $$;
select pg_temp.deve_falhar($$insert into public.rdos (empresa_id, obra_id, data) select pg_temp.c('emp'), pg_temp.c('o2'), date '2026-12-02'$$, 'R03b');
-- R03c status inicial inválido
select pg_temp.deve_falhar($$insert into public.rdos (empresa_id, obra_id, data, status) select pg_temp.c('emp'), pg_temp.c('o1'), date '2026-12-05', 'aprovado'$$, 'R03c');
-- R04 colaborador edita o próprio rascunho; não edita o de outra pessoa
update public.rdos set observacoes = 'Concretagem da laje' where id = pg_temp.c('r1');
do $$ begin assert (select observacoes from public.rdos where id = pg_temp.c('r1')) = 'Concretagem da laje', 'R04 colaborador edita o próprio RDO'; end $$;
select pg_temp.deve_falhar($$update public.rdos set observacoes = 'invasão' where id = pg_temp.c('r_adm')$$, 'R04b colaborador não edita RDO de outra pessoa');
-- R05 validações das listas
select pg_temp.deve_falhar($$update public.rdos set mao_obra = '[{"funcao":"Servente","quantidade":2,"horas":30}]' where id = pg_temp.c('r1')$$, 'R05 horas > 24');
select pg_temp.deve_falhar($$update public.rdos set atividades = '[{"descricao":""}]' where id = pg_temp.c('r1')$$, 'R05b descrição vazia');
-- R06 colaborador 2 (mesma obra) não edita RDO do colaborador 1
select pg_temp.como('00000000-0000-0000-0000-000000000204');
select pg_temp.deve_falhar($$update public.rdos set observacoes = 'x' where id = pg_temp.c('r1')$$, 'R06 sem edição cruzada');

-- R07 cliente não vê RDO em elaboração e não cria
select pg_temp.como('00000000-0000-0000-0000-000000000203');
do $$ begin assert (select count(*) from public.rdos) = 0, 'R07 cliente não vê rascunhos'; end $$;
select pg_temp.deve_falhar($$insert into public.rdos (empresa_id, obra_id, data) select pg_temp.c('emp'), pg_temp.c('o1'), date '2026-12-09'$$, 'R07b');

-- R08 transições
select pg_temp.como('00000000-0000-0000-0000-000000000202');
select pg_temp.deve_falhar($$update public.rdos set status = 'aprovado' where id = pg_temp.c('r1')$$, 'R08 rascunho→aprovado');
update public.rdos set status = 'aguardando_revisao' where id = pg_temp.c('r1');
select pg_temp.deve_falhar($$update public.rdos set status = 'aguardando_assinatura' where id = pg_temp.c('r1')$$, 'R08b colaborador não aprova revisão');
select pg_temp.como('00000000-0000-0000-0000-000000000201');
select pg_temp.deve_falhar($$update public.rdos set status = 'devolvido' where id = pg_temp.c('r1')$$, 'R08c devolver exige motivo');
update public.rdos set status = 'devolvido', motivo_status = 'Faltam as fotos da laje' where id = pg_temp.c('r1');
select pg_temp.como('00000000-0000-0000-0000-000000000202');
update public.rdos set status = 'em_preenchimento', observacoes = 'Concretagem da laje (com fotos)' where id = pg_temp.c('r1');
do $$ begin assert (select motivo_status from public.rdos where id = pg_temp.c('r1')) is null, 'R08d motivo limpo ao retomar'; end $$;

-- R09 arquivos: colaborador anexa foto ao próprio RDO; caminho validado; cliente não anexa
insert into public.arquivos (empresa_id, obra_id, entidade, entidade_id, tipo, caminho, mime, tamanho)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'rdo', pg_temp.c('r1'), 'foto',
         pg_temp.c('emp') || '/obras/' || pg_temp.c('o1') || '/rdo/foto1.jpg', 'image/jpeg', 123456;
select pg_temp.deve_falhar($$insert into public.arquivos (empresa_id, obra_id, entidade, entidade_id, tipo, caminho, mime, tamanho)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'rdo', pg_temp.c('r1'), 'foto', pg_temp.c('emp') || '/obras/' || pg_temp.c('o2') || '/x.jpg', 'image/jpeg', 10$$, 'R09b caminho de outra obra');
update public.rdos set status = 'aguardando_revisao' where id = pg_temp.c('r1');
select pg_temp.como('00000000-0000-0000-0000-000000000201');
update public.rdos set status = 'aguardando_assinatura' where id = pg_temp.c('r1');

-- R10 conteúdo bloqueado e anexos bloqueados
select pg_temp.deve_falhar($$update public.rdos set observacoes = 'mudança tardia' where id = pg_temp.c('r1')$$, 'R10 conteúdo bloqueado');
select pg_temp.deve_falhar($$insert into public.arquivos (empresa_id, obra_id, entidade, entidade_id, tipo, caminho, mime, tamanho)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'rdo', pg_temp.c('r1'), 'foto', pg_temp.c('emp') || '/obras/' || pg_temp.c('o1') || '/rdo/foto2.jpg', 'image/jpeg', 10$$, 'R10b anexo bloqueado');
-- R11 aprovar sem assinatura é recusado
select pg_temp.deve_falhar($$update public.rdos set status = 'aprovado' where id = pg_temp.c('r1')$$, 'R11 exige assinatura');

-- R12 assinaturas: colaborador (sem permissão) não assina; admin assina com hash do servidor
select pg_temp.como('00000000-0000-0000-0000-000000000202');
select pg_temp.deve_falhar($$insert into public.assinaturas (empresa_id, obra_id, entidade, entidade_id, papel, nome, imagem, declaracao_aceita)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'rdo', pg_temp.c('r1'), 'Encarregado', 'Colab RDO', 'data:image/png;base64,' || repeat('A', 300), true$$, 'R12 sem permissão de assinar');
select pg_temp.como('00000000-0000-0000-0000-000000000201');
select set_config('request.headers', '{"x-forwarded-for":"200.1.2.3, 10.0.0.1","user-agent":"TesteNavegador/1.0"}', false);
insert into public.assinaturas (empresa_id, obra_id, entidade, entidade_id, papel, nome, imagem, declaracao_aceita, hash_conteudo, user_id)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'rdo', pg_temp.c('r1'), 'Responsável técnico', 'Adm RDO', 'data:image/png;base64,' || repeat('A', 300), true, 'forjado', '00000000-0000-0000-0000-000000000202';
do $$ declare a record; begin
  select * into a from public.assinaturas where entidade_id = pg_temp.c('r1');
  assert a.hash_conteudo ~ '^[0-9a-f]{64}$', 'R12b hash calculado pelo servidor';
  assert a.ip = '200.1.2.3' and a.user_agent = 'TesteNavegador/1.0', 'R12c IP e navegador registrados';
  assert a.user_id = '00000000-0000-0000-0000-000000000201', 'R12d assinante é o usuário autenticado';
end $$;
select pg_temp.deve_falhar($$insert into public.assinaturas (empresa_id, obra_id, entidade, entidade_id, papel, nome, imagem, declaracao_aceita)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'rdo', pg_temp.c('r1'), 'Fiscal', 'Adm RDO', 'data:image/png;base64,' || repeat('A', 300), true$$, 'R12e mesma pessoa assina duas vezes');
select pg_temp.deve_falhar($$insert into public.assinaturas (empresa_id, obra_id, entidade, entidade_id, papel, nome, imagem, declaracao_aceita)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'rdo', pg_temp.c('r_adm'), 'Fiscal', 'Adm RDO', 'data:image/png;base64,' || repeat('A', 300), true$$, 'R12f assinar RDO em rascunho');
-- R13 assinatura é inalterável
select pg_temp.deve_falhar($$update public.assinaturas set nome = 'Outro' where entidade_id = pg_temp.c('r1')$$, 'R13 assinatura inalterável');
select pg_temp.deve_falhar($$delete from public.assinaturas where entidade_id = pg_temp.c('r1')$$, 'R13b assinatura não pode ser excluída');

-- R14 aprovação do cliente
update public.rdos set status = 'aguardando_aprovacao_cliente' where id = pg_temp.c('r1');
select pg_temp.como('00000000-0000-0000-0000-000000000203');
do $$ begin
  assert (select count(*) from public.rdos) = 1, 'R14 cliente vê apenas o RDO liberado';
  assert (select count(*) from public.arquivos) = 1, 'R14b cliente vê as fotos do RDO liberado';
  assert (select count(*) from public.assinaturas) = 1, 'R14c cliente vê as assinaturas';
end $$;
select pg_temp.deve_falhar($$update public.rdos set status = 'reprovado' where id = pg_temp.c('r1')$$, 'R14d reprovar exige motivo');
select pg_temp.deve_falhar($$update public.rdos set observacoes = 'cliente altera' where id = pg_temp.c('r1')$$, 'R14e cliente não altera conteúdo');
update public.rdos set status = 'aprovado' where id = pg_temp.c('r1');
do $$ begin assert (select aprovado_por from public.rdos where id = pg_temp.c('r1')) = '00000000-0000-0000-0000-000000000203', 'R14f aprovação registrada'; end $$;

-- R15 revisão: colaborador não gera; admin gera; anterior preservada
select pg_temp.como('00000000-0000-0000-0000-000000000202');
select pg_temp.deve_falhar($$select public.fn_rdo_nova_revisao(pg_temp.c('r1'), 'Corrigir efetivo')$$, 'R15 colaborador não gera revisão');
select pg_temp.como('00000000-0000-0000-0000-000000000201');
update public.rdos set status = 'finalizado' where id = pg_temp.c('r1');
select pg_temp.deve_falhar($$select public.fn_rdo_nova_revisao(pg_temp.c('r1'), 'x')$$, 'R15b revisão exige motivo');
insert into ctx select 'r1v1', public.fn_rdo_nova_revisao(pg_temp.c('r1'), 'Corrigir efetivo do dia');
do $$ declare v0 record; v1 record; begin
  select * into v0 from public.rdos where id = pg_temp.c('r1');
  select * into v1 from public.rdos where id = pg_temp.c('r1v1');
  assert v0.substituido_por = v1.id and v0.status = 'finalizado', 'R15c anterior preservada e marcada';
  assert v1.revisao = 1 and v1.numero = v0.numero and v1.status = 'em_preenchimento' and v1.rdo_origem_id = v0.id, 'R15d nova revisão';
  assert v1.observacoes = v0.observacoes and v1.mao_obra = v0.mao_obra, 'R15e conteúdo copiado';
  assert (select count(*) from public.assinaturas where entidade_id = v0.id) = 1, 'R15f assinaturas da anterior preservadas';
  assert (select count(*) from public.assinaturas where entidade_id = v1.id) = 0, 'R15g nova revisão sem assinaturas';
  assert (select count(*) from public.arquivos where entidade_id = v1.id) = 1, 'R15h fotos acompanham a revisão';
end $$;
select pg_temp.deve_falhar($$update public.rdos set status = 'aprovado' where id = pg_temp.c('r1')$$, 'R15i revisão substituída inalterável');
select pg_temp.deve_falhar($$select public.fn_rdo_nova_revisao(pg_temp.c('r1'), 'Outra revisão')$$, 'R15j só a vigente gera revisão');
update public.rdos set observacoes = 'Efetivo corrigido' where id = pg_temp.c('r1v1');
do $$ begin assert (select observacoes from public.rdos where id = pg_temp.c('r1v1')) = 'Efetivo corrigido', 'R15k nova revisão é editável'; end $$;
-- cliente continua vendo a anterior, não a nova em elaboração
select pg_temp.como('00000000-0000-0000-0000-000000000203');
do $$ begin
  assert (select count(*) from public.rdos) = 1 and (select revisao from public.rdos) = 0, 'R15l cliente vê só a revisão liberada';
end $$;

-- R16 arquivar RDO em elaboração com justificativa libera a data
select pg_temp.como('00000000-0000-0000-0000-000000000201');
select pg_temp.deve_falhar($$update public.rdos set arquivado_em = now() where id = pg_temp.c('r_adm')$$, 'R16 arquivar exige justificativa');
update public.rdos set arquivado_em = now(), motivo_arquivamento = 'Lançado na data errada' where id = pg_temp.c('r_adm');
insert into public.rdos (empresa_id, obra_id, data) select pg_temp.c('emp'), pg_temp.c('o1'), date '2026-12-01';
do $$ begin assert (select count(*) from public.rdos where obra_id = pg_temp.c('o1') and data = date '2026-12-01' and arquivado_em is null) = 1, 'R16b data liberada após arquivamento'; end $$;
-- R17 sem exclusão
select pg_temp.deve_falhar($$delete from public.rdos where id = pg_temp.c('r_adm')$$, 'R17 RDO não pode ser excluído');
select pg_temp.deve_falhar($$delete from public.arquivos$$, 'R17b arquivo não pode ser excluído');
-- R18 auditoria registra o ciclo
do $$ begin
  assert (select count(*) from public.auditoria where tabela = 'rdos' and registro_id = pg_temp.c('r1')::text) >= 8, 'R18 auditoria do RDO';
  assert exists (select 1 from public.auditoria where tabela = 'assinaturas'), 'R18b auditoria da assinatura';
end $$;

-- R19 outra empresa não vê nada
select pg_temp.como('00000000-0000-0000-0000-000000000205');
select public.fn_criar_empresa('Outra Ltda', null, null, 'Outra');
do $$ begin
  assert (select count(*) from public.rdos) = 0, 'R19 isolamento de RDOs';
  assert (select count(*) from public.arquivos) = 0, 'R19b isolamento de arquivos';
  assert (select count(*) from public.assinaturas) = 0, 'R19c isolamento de assinaturas';
end $$;
select pg_temp.deve_falhar($$insert into public.rdos (empresa_id, obra_id, data) select pg_temp.c('emp'), pg_temp.c('o1'), date '2026-12-20'$$, 'R19d');
reset role;

select 'TODOS OS TESTES DO RDO (FASE 2A) PASSARAM' as resultado;
