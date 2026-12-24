-- =============================================================================
-- Testes de segurança e regras: atividades, ocorrências, galeria e documentos (Fase 2C)
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-000000000401','adm.c@teste.com'),
 ('00000000-0000-0000-0000-000000000402','colab.c@teste.com'),
 ('00000000-0000-0000-0000-000000000403','cli.c@teste.com'),
 ('00000000-0000-0000-0000-000000000404','enc.c@teste.com'),
 ('00000000-0000-0000-0000-000000000405','outra.c@teste.com');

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
select pg_temp.como('00000000-0000-0000-0000-000000000401');
insert into ctx select 'emp', public.fn_criar_empresa('Construtora C Ltda', 'C', null, 'Adm C');
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome) select pg_temp.c('emp'),'PJ','Cliente C' returning id) insert into ctx select 'cli', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra C1', pg_temp.c('cli') returning id) insert into ctx select 'o1', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id) select pg_temp.c('emp'), 'Obra C2', pg_temp.c('cli') returning id) insert into ctx select 'o2', id from s;
insert into public.convites (empresa_id, email, nome, perfil_id)
  select pg_temp.c('emp'), 'colab.c@teste.com', 'Colab C', p.id from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Colaborador';
insert into public.convites (empresa_id, email, nome, perfil_id)
  select pg_temp.c('emp'), 'enc.c@teste.com', 'Enc C', p.id from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Encarregado';
insert into public.convites (empresa_id, email, nome, perfil_id, cliente_id)
  select pg_temp.c('emp'), 'cli.c@teste.com', 'Cliente C', p.id, pg_temp.c('cli') from public.perfis p where p.empresa_id = pg_temp.c('emp') and p.nome = 'Cliente';
select pg_temp.como('00000000-0000-0000-0000-000000000402'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000403'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000404'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-000000000401');
insert into ctx select 'm_colab', id from public.membros where email = 'colab.c@teste.com';
insert into ctx select 'm_enc', id from public.membros where email = 'enc.c@teste.com';
insert into public.obra_membros (obra_id, membro_id, empresa_id)
  select pg_temp.c('o1'), m.id, m.empresa_id from public.membros m where m.email in ('colab.c@teste.com','enc.c@teste.com');

-- ====================== ATIVIDADES ======================
-- A01 numeração por obra, histórico inicial, status inicial controlado
with s as (insert into public.atividades (empresa_id, obra_id, titulo, responsavel_id, checklist)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'Alvenaria do 2º pavimento', pg_temp.c('m_colab'),
         '[{"id":"k1","item":"Marcação","feito":false},{"id":"k2","item":"Elevação","feito":false}]'::jsonb returning id) insert into ctx select 'a1', id from s;
with s as (insert into public.atividades (empresa_id, obra_id, titulo) select pg_temp.c('emp'), pg_temp.c('o1'), 'Chapisco fachada' returning id) insert into ctx select 'a2', id from s;
with s as (insert into public.atividades (empresa_id, obra_id, titulo) select pg_temp.c('emp'), pg_temp.c('o2'), 'Fundação' returning id) insert into ctx select 'a3', id from s;
do $$ begin
  assert (select numero from public.atividades where id = pg_temp.c('a2')) = 2, 'A01 numeração';
  assert (select numero from public.atividades where id = pg_temp.c('a3')) = 1, 'A01 numeração por obra';
  assert (select jsonb_array_length(historico) from public.atividades where id = pg_temp.c('a1')) = 1, 'A01 histórico inicial';
end $$;
select pg_temp.deve_falhar($$insert into public.atividades (empresa_id, obra_id, titulo, status) select pg_temp.c('emp'), pg_temp.c('o1'), 'Já pronta', 'concluida'$$, 'A01b não nasce concluída');
select pg_temp.deve_falhar($$update public.atividades set historico = '[]' where id = pg_temp.c('a1')$$, 'A01c histórico imutável');
select pg_temp.deve_falhar($$update public.atividades set status = 'em_revisao' where id = pg_temp.c('a2')$$, 'A01d pular etapa');

-- A02 colaborador: vê só as próprias, não cria, não altera planejamento, move a fazer → andamento → revisão, não conclui
select pg_temp.como('00000000-0000-0000-0000-000000000402');
do $$ begin assert (select count(*) from public.atividades) = 1, 'A02 colaborador vê só a sua'; end $$;
select pg_temp.deve_falhar($$insert into public.atividades (empresa_id, obra_id, titulo) select pg_temp.c('emp'), pg_temp.c('o1'), 'Minha'$$, 'A02b colaborador não cria');
select pg_temp.deve_falhar($$update public.atividades set titulo = 'Outro' where id = pg_temp.c('a1')$$, 'A02c colaborador não muda planejamento');
update public.atividades set status = 'em_andamento' where id = pg_temp.c('a1');
update public.atividades set checklist = '[{"id":"k1","item":"Marcação","feito":true},{"id":"k2","item":"Elevação","feito":false}]', percentual = 50 where id = pg_temp.c('a1');
select pg_temp.deve_falhar($$update public.atividades set status = 'concluida' where id = pg_temp.c('a1')$$, 'A02d colaborador não conclui');
update public.atividades set status = 'em_revisao' where id = pg_temp.c('a1');
do $$ begin assert (select status from public.atividades where id = pg_temp.c('a1')) = 'em_revisao', 'A02e enviada para revisão'; end $$;
select pg_temp.deve_falhar($$update public.atividades set checklist = '[{"id":"k1","item":"Marcação","feito":true},{"id":"kx","item":"Novo item","feito":false}]' where id = pg_temp.c('a1')$$, 'A02f colaborador não troca itens do checklist');

-- A03 gestor: devolve com motivo; concluir exige checklist completo; reabrir exige motivo
select pg_temp.como('00000000-0000-0000-0000-000000000401');
select pg_temp.deve_falhar($$update public.atividades set status = 'em_andamento' where id = pg_temp.c('a1')$$, 'A03 devolver sem motivo');
update public.atividades set status = 'em_andamento', motivo_status = 'Prumo fora do tolerado' where id = pg_temp.c('a1');
select pg_temp.deve_falhar($$update public.atividades set status = 'concluida' where id = pg_temp.c('a1')$$, 'A03b checklist incompleto');
update public.atividades set checklist = '[{"id":"k1","item":"Marcação","feito":true},{"id":"k2","item":"Elevação","feito":true}]' where id = pg_temp.c('a1');
update public.atividades set status = 'concluida' where id = pg_temp.c('a1');
do $$ declare a public.atividades; begin
  select * into a from public.atividades where id = pg_temp.c('a1');
  assert a.percentual = 100 and a.concluida_em is not null, 'A03c conclusão registra 100% e data';
  assert jsonb_array_length(a.historico) = 5, 'A03d histórico com 5 eventos';
  assert a.historico->3->>'motivo' = 'Prumo fora do tolerado', 'A03e motivo no histórico';
end $$;
select pg_temp.deve_falhar($$update public.atividades set percentual = 80 where id = pg_temp.c('a1')$$, 'A03f concluída bloqueada');
select pg_temp.deve_falhar($$update public.atividades set status = 'em_andamento' where id = pg_temp.c('a1')$$, 'A03g reabrir sem motivo');
update public.atividades set status = 'em_andamento', motivo_status = 'Fiscal pediu ajuste' where id = pg_temp.c('a1');
do $$ begin assert (select concluida_em from public.atividades where id = pg_temp.c('a1')) is null, 'A03h reabrir limpa conclusão'; end $$;

-- A04 encarregado (VCE): conclui e move, mas não cancela nem reabre (sem aprovar/cancelar)
select pg_temp.como('00000000-0000-0000-0000-000000000404');
update public.atividades set status = 'em_andamento' where id = pg_temp.c('a2');
select pg_temp.deve_falhar($$update public.atividades set status = 'cancelada', motivo_status = 'Não será feita' where id = pg_temp.c('a2')$$, 'A04 encarregado não cancela');
update public.atividades set status = 'concluida' where id = pg_temp.c('a2');
select pg_temp.deve_falhar($$update public.atividades set status = 'em_andamento', motivo_status = 'Reabrir agora' where id = pg_temp.c('a2')$$, 'A04b encarregado não reabre');
do $$ begin assert (select count(*) from public.atividades where obra_id = pg_temp.c('o2')) = 0, 'A04c encarregado só vê obra vinculada'; end $$;

-- A05 cancelar com motivo; arquivamento só a fazer/concluída/cancelada; cliente não vê
select pg_temp.como('00000000-0000-0000-0000-000000000401');
update public.atividades set status = 'cancelada', motivo_status = 'Escopo retirado pelo cliente' where id = pg_temp.c('a3');
select pg_temp.deve_falhar($$update public.atividades set arquivado_em = now(), motivo_arquivamento = 'Limpeza do quadro' where id = pg_temp.c('a1')$$, 'A05 não arquiva em andamento');
update public.atividades set arquivado_em = now(), motivo_arquivamento = 'Limpeza do quadro' where id = pg_temp.c('a3');
select pg_temp.deve_falhar($$delete from public.atividades where id = pg_temp.c('a3')$$, 'A05b sem DELETE');
select pg_temp.como('00000000-0000-0000-0000-000000000403');
do $$ begin assert (select count(*) from public.atividades) = 0, 'A05c cliente não vê atividades'; end $$;

-- ====================== OCORRÊNCIAS ======================
-- B01 colaborador registra; campos de tratativa ignorados; vê a da obra
select pg_temp.como('00000000-0000-0000-0000-000000000402');
with s as (insert into public.ocorrencias (empresa_id, obra_id, titulo, descricao, tipo, gravidade, acao_corretiva, visivel_cliente)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'Escoramento cedendo', 'Escora do pavimento 2 deslocada após chuva', 'seguranca', 'alta', 'Trocar tudo', true returning id)
  insert into ctx select 'oc1', id from s;
do $$ declare o public.ocorrencias; begin
  select * into o from public.ocorrencias where id = pg_temp.c('oc1');
  assert o.numero = 1 and o.status = 'aberta', 'B01 número e status';
  assert o.acao_corretiva is null and o.visivel_cliente = false, 'B01b colaborador não define tratativa/visibilidade';
end $$;
update public.ocorrencias set descricao = 'Escora do pavimento 2 deslocada após chuva forte' where id = pg_temp.c('oc1');
select pg_temp.deve_falhar($$update public.ocorrencias set status = 'em_tratativa' where id = pg_temp.c('oc1')$$, 'B01c colaborador não trata');
select pg_temp.deve_falhar($$insert into public.ocorrencias (empresa_id, obra_id, titulo, descricao, ocorrida_em) select pg_temp.c('emp'), pg_temp.c('o1'), 'Futuro', 'Data no futuro', now() + interval '2 days'$$, 'B01d data futura');
-- B02 cliente não registra e não vê ocorrência não liberada
select pg_temp.como('00000000-0000-0000-0000-000000000403');
select pg_temp.deve_falhar($$insert into public.ocorrencias (empresa_id, obra_id, titulo, descricao) select pg_temp.c('emp'), pg_temp.c('o1'), 'Cliente', 'Registro do cliente'$$, 'B02 cliente não registra');
do $$ begin assert (select count(*) from public.ocorrencias) = 0, 'B02b cliente não vê ocorrência interna'; end $$;
-- B03 gestor: tratativa, resolver exige ação corretiva, encerrar, reabrir com motivo
select pg_temp.como('00000000-0000-0000-0000-000000000401');
update public.ocorrencias set status = 'em_tratativa', responsavel_id = pg_temp.c('m_enc'), causa = 'Base sem compactação' where id = pg_temp.c('oc1');
select pg_temp.deve_falhar($$update public.ocorrencias set status = 'resolvida' where id = pg_temp.c('oc1')$$, 'B03 resolver sem ação corretiva');
update public.ocorrencias set status = 'resolvida', acao_corretiva = 'Escoras substituídas e base compactada', visivel_cliente = true where id = pg_temp.c('oc1');
update public.ocorrencias set status = 'encerrada' where id = pg_temp.c('oc1');
select pg_temp.deve_falhar($$update public.ocorrencias set causa = 'Outra' where id = pg_temp.c('oc1')$$, 'B03b encerrada bloqueada');
do $$ declare o public.ocorrencias; begin
  select * into o from public.ocorrencias where id = pg_temp.c('oc1');
  assert o.encerrada_em is not null and o.resolvida_em is not null, 'B03c datas de resolução e encerramento';
  assert jsonb_array_length(o.historico) = 4, 'B03d histórico';
end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000403');
do $$ begin assert (select count(*) from public.ocorrencias) = 1, 'B03e cliente vê ocorrência liberada'; end $$;
select pg_temp.deve_falhar($$update public.ocorrencias set titulo = 'Alterada pelo cliente' where id = pg_temp.c('oc1')$$, 'B03f cliente não altera');
-- B04 encarregado (VC): registra, mas não trata
select pg_temp.como('00000000-0000-0000-0000-000000000404');
with s as (insert into public.ocorrencias (empresa_id, obra_id, titulo, descricao) select pg_temp.c('emp'), pg_temp.c('o1'), 'Falta de cimento', 'Entrega atrasada pelo fornecedor' returning id) insert into ctx select 'oc2', id from s;
select pg_temp.deve_falhar($$update public.ocorrencias set status = 'cancelada', motivo_status = 'Duplicada' where id = pg_temp.c('oc2')$$, 'B04 encarregado não cancela');
-- vínculo com RDO/OS/atividade deve ser da mesma obra
select pg_temp.como('00000000-0000-0000-0000-000000000401');
select pg_temp.deve_falhar($$update public.ocorrencias set atividade_id = pg_temp.c('a3') where id = pg_temp.c('oc2')$$, 'B04b vínculo de outra obra');
update public.ocorrencias set atividade_id = pg_temp.c('a1') where id = pg_temp.c('oc2');
update public.ocorrencias set status = 'cancelada', motivo_status = 'Registro duplicado' where id = pg_temp.c('oc2');
update public.ocorrencias set arquivado_em = now(), motivo_arquivamento = 'Registro duplicado' where id = pg_temp.c('oc2');
select pg_temp.deve_falhar($$delete from public.ocorrencias$$, 'B04c sem DELETE');

-- ====================== GALERIA E ARQUIVOS ======================
-- C01 colaborador envia foto à galeria da obra (antes/depois) e à atividade em que trabalha
select pg_temp.como('00000000-0000-0000-0000-000000000401');
update public.atividades set status = 'em_andamento' where id = pg_temp.c('a2') and status = 'a_fazer';
select pg_temp.como('00000000-0000-0000-0000-000000000402');
with s as (insert into public.arquivos (empresa_id, obra_id, entidade, entidade_id, tipo, caminho, mime, tamanho, etapa, album)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'obra', pg_temp.c('o1'), 'foto', pg_temp.c('emp') || '/obras/' || pg_temp.c('o1') || '/obra/g1.jpg', 'image/jpeg', 1000, 'antes', 'Fachada' returning id)
  insert into ctx select 'g1', id from s;
insert into public.arquivos (empresa_id, obra_id, entidade, entidade_id, tipo, caminho, mime, tamanho)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'atividade', pg_temp.c('a1'), 'foto', pg_temp.c('emp') || '/obras/' || pg_temp.c('o1') || '/atividade/f1.jpg', 'image/jpeg', 1000;
select pg_temp.deve_falhar($$insert into public.arquivos (empresa_id, obra_id, entidade, entidade_id, tipo, caminho, mime, tamanho)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'atividade', pg_temp.c('a2'), 'foto', pg_temp.c('emp') || '/obras/' || pg_temp.c('o1') || '/atividade/f2.jpg', 'image/jpeg', 1000$$, 'C01 colaborador fora da atividade');
select pg_temp.deve_falhar($$insert into public.arquivos (empresa_id, obra_id, entidade, entidade_id, tipo, caminho, mime, tamanho)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'ocorrencia', pg_temp.c('oc1'), 'foto', pg_temp.c('emp') || '/obras/' || pg_temp.c('o1') || '/ocorrencia/f3.jpg', 'image/jpeg', 1000$$, 'C01b ocorrência encerrada');
select pg_temp.deve_falhar($$update public.arquivos set marcado = true where id = pg_temp.c('g1')$$, 'C01c arquivo imutável');
update public.arquivos set etapa = 'depois', legenda = 'Fachada concluída' where id = pg_temp.c('g1');
-- autor retira a própria foto com motivo
update public.arquivos set arquivado_em = now(), motivo_arquivamento = 'Foto tremida' where id = pg_temp.c('g1');
-- C02 cliente vê galeria da obra, mas não fotos de atividades; não envia
select pg_temp.como('00000000-0000-0000-0000-000000000403');
do $$ begin
  assert (select count(*) from public.arquivos where entidade = 'obra') = 1, 'C02 cliente vê galeria';
  assert (select count(*) from public.arquivos where entidade = 'atividade') = 0, 'C02b cliente não vê fotos de atividades';
end $$;
select pg_temp.deve_falhar($$insert into public.arquivos (empresa_id, obra_id, entidade, entidade_id, tipo, caminho, mime, tamanho)
  select pg_temp.c('emp'), pg_temp.c('o1'), 'obra', pg_temp.c('o1'), 'foto', pg_temp.c('emp') || '/obras/' || pg_temp.c('o1') || '/obra/c.jpg', 'image/jpeg', 1000$$, 'C02c cliente não envia');

-- ====================== DOCUMENTOS ======================
select pg_temp.como('00000000-0000-0000-0000-000000000401');
insert into ctx values ('arqd1', gen_random_uuid()), ('arqd2', gen_random_uuid()), ('d1', gen_random_uuid()), ('d2', gen_random_uuid());
insert into public.arquivos (id, empresa_id, obra_id, entidade, entidade_id, tipo, caminho, nome, mime, tamanho)
  select pg_temp.c('arqd1'), pg_temp.c('emp'), pg_temp.c('o1'), 'documento', pg_temp.c('d1'), 'documento', pg_temp.c('emp') || '/obras/' || pg_temp.c('o1') || '/documento/p1.pdf', 'Projeto R00.pdf', 'application/pdf', 5000;
insert into public.documentos (id, empresa_id, obra_id, titulo, categoria, revisao, arquivo_id)
  select pg_temp.c('d1'), pg_temp.c('emp'), pg_temp.c('o1'), 'Projeto estrutural', 'projeto', 'R00', pg_temp.c('arqd1');
-- D01 nova versão substitui a vigente
insert into public.arquivos (id, empresa_id, obra_id, entidade, entidade_id, tipo, caminho, nome, mime, tamanho)
  select pg_temp.c('arqd2'), pg_temp.c('emp'), pg_temp.c('o1'), 'documento', pg_temp.c('d2'), 'documento', pg_temp.c('emp') || '/obras/' || pg_temp.c('o1') || '/documento/p2.pdf', 'Projeto R01.pdf', 'application/pdf', 6000;
insert into public.documentos (id, empresa_id, obra_id, titulo, categoria, revisao, arquivo_id, documento_origem_id)
  select pg_temp.c('d2'), pg_temp.c('emp'), pg_temp.c('o1'), 'Projeto estrutural', 'projeto', 'R01', pg_temp.c('arqd2'), pg_temp.c('d1');
do $$ begin
  assert (select substituido_por from public.documentos where id = pg_temp.c('d1')) = pg_temp.c('d2'), 'D01 versão anterior substituída';
  assert (select versao_doc from public.documentos where id = pg_temp.c('d2')) = 2, 'D01b versão 2';
end $$;
select pg_temp.deve_falhar($$update public.documentos set titulo = 'Alterado' where id = pg_temp.c('d1')$$, 'D01c versão substituída bloqueada');
select pg_temp.deve_falhar($$update public.documentos set arquivo_id = pg_temp.c('arqd1') where id = pg_temp.c('d2')$$, 'D01d arquivo não é trocado');
-- D02 colaborador vê, mas não envia; cliente só vê o liberado
select pg_temp.como('00000000-0000-0000-0000-000000000402');
do $$ begin assert (select count(*) from public.documentos) = 2, 'D02 colaborador vê documentos da obra'; end $$;
select pg_temp.deve_falhar($$insert into public.documentos (empresa_id, obra_id, titulo, arquivo_id) select pg_temp.c('emp'), pg_temp.c('o1'), 'Doc colab', gen_random_uuid()$$, 'D02b colaborador não envia');
select pg_temp.como('00000000-0000-0000-0000-000000000403');
do $$ begin assert (select count(*) from public.documentos) = 0, 'D02c cliente não vê documento interno'; end $$;
select pg_temp.como('00000000-0000-0000-0000-000000000401');
update public.documentos set visivel_cliente = true where id = pg_temp.c('d2');
select pg_temp.como('00000000-0000-0000-0000-000000000403');
do $$ begin
  assert (select count(*) from public.documentos) = 1, 'D02d cliente vê documento liberado';
  assert (select count(*) from public.arquivos where entidade = 'documento') = 1, 'D02e cliente vê só o arquivo liberado';
end $$;

-- ====================== ISOLAMENTO ======================
select pg_temp.como('00000000-0000-0000-0000-000000000405');
do $$ begin
  assert (select count(*) from public.atividades) = 0 and (select count(*) from public.ocorrencias) = 0
     and (select count(*) from public.documentos) = 0, 'E01 outro usuário não vê nada';
end $$;
select pg_temp.deve_falhar($$insert into public.ocorrencias (empresa_id, obra_id, titulo, descricao) select pg_temp.c('emp'), pg_temp.c('o1'), 'Intruso', 'Tentativa externa'$$, 'E01b outro usuário não registra');

reset role;
select 'TODOS OS TESTES DA FASE 2C PASSARAM' as resultado;
