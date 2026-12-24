-- =============================================================================
-- Testes de segurança e regras de negócio da Fase 1 (RLS, permissões, auditoria)
-- Executar sobre um banco com shim_supabase.sql + migrações aplicadas.
-- Cada bloco falha com exceção se a regra não for respeitada.
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-00000000000a','admin.a@teste.com'),
 ('00000000-0000-0000-0000-00000000000b','admin.b@teste.com'),
 ('00000000-0000-0000-0000-0000000000a1','colab1@teste.com'),
 ('00000000-0000-0000-0000-0000000000a2','colab2@teste.com'),
 ('00000000-0000-0000-0000-0000000000c1','cliente.x@teste.com'),
 ('00000000-0000-0000-0000-0000000000f1','fin@teste.com'),
 ('00000000-0000-0000-0000-0000000000e1','eng@teste.com');
insert into auth.users (id, email, email_confirmed_at) values
 ('00000000-0000-0000-0000-0000000000d1','naoconfirmado@teste.com', null);

create or replace function pg_temp.como(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p::text, false); end $$;

create temp table ctx (k text primary key, v uuid);
grant all on ctx to authenticated;

-- ---------------------------------------------------------------- Empresa A
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into ctx select 'empA', public.fn_criar_empresa('Empresa A Ltda', 'Empresa A', '11.222.333/0001-81', 'Admin A');
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome, documento) select v,'PJ','Cliente X','11444777000161' from ctx where k='empA' returning id) insert into ctx select 'cliX', id from s;
with s as (insert into public.clientes (empresa_id, tipo_pessoa, nome, documento) select v,'PF','Cliente Y','52998224725' from ctx where k='empA' returning id) insert into ctx select 'cliY', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id, status) select (select v from ctx where k='empA'), 'Obra 1', (select v from ctx where k='cliX'), 'prevista' returning id) insert into ctx select 'o1', id from s;
with s as (insert into public.obras (empresa_id, nome, cliente_id, status, data_inicio_real, data_inicio_prevista, data_conclusao_prevista)
   select (select v from ctx where k='empA'), 'Obra 2', (select v from ctx where k='cliY'), 'em_andamento', date '2026-01-10', date '2026-01-10', date '2026-02-10' returning id) insert into ctx select 'o2', id from s;
insert into public.obra_financeiro (obra_id, empresa_id, valor_contratado, orcamento_previsto)
  select (select v from ctx where k='o1'), (select v from ctx where k='empA'), 150000, 120000;
insert into public.obra_financeiro (obra_id, empresa_id, valor_contratado, orcamento_previsto)
  select (select v from ctx where k='o2'), (select v from ctx where k='empA'), 50000, 42000;

-- convites
insert into public.convites (empresa_id, email, nome, perfil_id)
  select e.v, 'colab1@teste.com', 'Colab 1', p.id from ctx e join public.perfis p on p.empresa_id=e.v and p.nome='Colaborador' where e.k='empA';
insert into public.convites (empresa_id, email, nome, perfil_id)
  select e.v, 'COLAB2@teste.com', 'Colab 2', p.id from ctx e join public.perfis p on p.empresa_id=e.v and p.nome='Colaborador' where e.k='empA';
insert into public.convites (empresa_id, email, nome, perfil_id, cliente_id)
  select e.v, 'cliente.x@teste.com', 'Cliente X User', p.id, (select v from ctx where k='cliX') from ctx e join public.perfis p on p.empresa_id=e.v and p.nome='Cliente' where e.k='empA';
insert into public.convites (empresa_id, email, nome, perfil_id)
  select e.v, 'fin@teste.com', 'Fin', p.id from ctx e join public.perfis p on p.empresa_id=e.v and p.nome='Financeiro' where e.k='empA';
insert into public.convites (empresa_id, email, nome, perfil_id)
  select e.v, 'eng@teste.com', 'Eng', p.id from ctx e join public.perfis p on p.empresa_id=e.v and p.nome='Engenheiro' where e.k='empA';
insert into public.convites (empresa_id, email, nome, perfil_id)
  select e.v, 'naoconfirmado@teste.com', 'NC', p.id from ctx e join public.perfis p on p.empresa_id=e.v and p.nome='Diretor' where e.k='empA';

-- T01 códigos sequenciais
do $$ begin
  assert (select array_agg(codigo order by nome) from public.obras) = array['OB-' || extract(year from now())::int || '-0001', 'OB-' || extract(year from now())::int || '-0002'], 'T01 código sequencial de obras';
  assert (select count(*) from public.clientes where codigo like 'CL-%') = 2, 'T01 código de clientes';
end $$;

-- aceites
select pg_temp.como('00000000-0000-0000-0000-0000000000a1'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-0000000000a2'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-0000000000c1'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-0000000000f1'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-0000000000e1'); select public.fn_aceitar_convites();
select pg_temp.como('00000000-0000-0000-0000-0000000000d1');
do $$ begin assert public.fn_aceitar_convites() = 0, 'T02 convite exige e-mail confirmado'; end $$;

-- vínculos de obra (admin)
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.obra_membros (obra_id, membro_id, empresa_id)
  select (select v from ctx where k='o1'), m.id, m.empresa_id from public.membros m where m.email='colab1@teste.com';
insert into public.obra_membros (obra_id, membro_id, empresa_id)
  select (select v from ctx where k='o2'), m.id, m.empresa_id from public.membros m where m.email='eng@teste.com';
do $$ begin
  assert (select count(*) from public.membros where empresa_id = (select v from ctx where k='empA')) = 6, 'T03 admin vê todos os membros';
end $$;

-- ---------------------------------------------------------------- Empresa B
select pg_temp.como('00000000-0000-0000-0000-00000000000b');
insert into ctx select 'empB', public.fn_criar_empresa('Empresa B SA', null, null, 'Admin B');
do $$ begin
  assert (select count(*) from public.obras) = 0, 'T10 isolamento: B não vê obras de A';
  assert (select count(*) from public.clientes) = 0, 'T10 isolamento: B não vê clientes de A';
  assert (select count(*) from public.obra_financeiro) = 0, 'T10 isolamento: B não vê financeiro de A';
  assert (select count(*) from public.membros) = 1, 'T10 isolamento: B só vê o próprio membro';
  assert (select count(*) from public.empresas) = 1, 'T10 isolamento: B só vê a própria empresa';
  assert (select count(*) from public.auditoria where empresa_id = (select v from ctx where k='empA')) = 0, 'T10 isolamento auditoria';
end $$;
-- B tentando gravar obra na empresa A
do $$ begin
  begin
    insert into public.obras (empresa_id, nome, cliente_id) values ((select v from ctx where k='empA'), 'Invasão', (select v from ctx where k='cliX'));
    raise exception 'T11 FALHOU: B inseriu obra em A';
  exception when insufficient_privilege then null; end;
end $$;
-- B tentando usar cliente de A em obra própria
do $$ begin
  begin
    insert into public.obras (empresa_id, nome, cliente_id) values ((select v from ctx where k='empB'), 'Cruzada', (select v from ctx where k='cliX'));
    raise exception 'T12 FALHOU: referência cruzada aceita';
  exception when foreign_key_violation then null; end;
end $$;
do $$ begin
  update public.obras set nome = 'hack' where id = (select v from ctx where k='o1');
  assert not found, 'T13 B não altera obra de A';
end $$;

-- ---------------------------------------------------------------- Colaborador 1
select pg_temp.como('00000000-0000-0000-0000-0000000000a1');
do $$ begin
  assert (select count(*) from public.obras) = 1, 'T20 colaborador vê só a obra vinculada';
  assert (select nome from public.obras) = 'Obra 1', 'T20 obra correta';
  assert (select count(*) from public.obra_financeiro) = 0, 'T21 colaborador não vê financeiro';
  assert (select count(*) from public.clientes) = 0, 'T22 colaborador não vê cadastro de clientes';
  assert (select count(*) from public.membros) = 1, 'T23 colaborador vê só o próprio membro';
  assert (select count(*) from public.auditoria) = 0, 'T24 colaborador não vê auditoria';
  assert (select count(*) from public.convites) = 0, 'T25 colaborador não vê convites';
  assert ((public.fn_dashboard((select v from ctx where k='empA')))->>'total')::int = 1, 'T26 dashboard respeita escopo';
  assert ((public.fn_dashboard((select v from ctx where k='empA')))->>'valor_contratado')::numeric = 0, 'T26 dashboard sem valores';
  assert not ((public.fn_dashboard((select v from ctx where k='empA')))->>'financeiro_visivel')::boolean, 'T26 flag financeiro';
end $$;
do $$ begin
  update public.obras set nome = 'alterada' where id = (select v from ctx where k='o1');
  assert not found, 'T27 colaborador não edita obra';
end $$;
do $$ begin
  begin
    insert into public.obras (empresa_id, nome, cliente_id) values ((select v from ctx where k='empA'), 'Nova', (select v from ctx where k='cliX'));
    raise exception 'T28 FALHOU: colaborador criou obra';
  exception when insufficient_privilege then null; end;
end $$;
do $$ begin
  begin
    delete from public.obras;
    raise exception 'T29 FALHOU: exclusão permitida';
  exception when insufficient_privilege then null; end;
end $$;
do $$ begin
  begin
    update public.membros set perfil_id = (select id from public.perfis where nome='Administrador geral' and empresa_id=(select v from ctx where k='empA')) where user_id = auth.uid();
    if found then raise exception 'T30 FALHOU: autoelevação'; end if;
  exception when insufficient_privilege then null; end;
end $$;
do $$ begin
  begin
    insert into public.membro_permissoes (membro_id, empresa_id, modulo, acao, permitido)
    select id, empresa_id, 'financeiro', 'ver', true from public.membros where user_id = auth.uid();
    raise exception 'T31 FALHOU: colaborador concedeu permissão a si mesmo';
  exception when insufficient_privilege then null; end;
end $$;

-- ---------------------------------------------------------------- Colaborador 2 (sem vínculo)
select pg_temp.como('00000000-0000-0000-0000-0000000000a2');
do $$ begin
  assert (select count(*) from public.obras) = 0, 'T35 colaborador sem vínculo não vê obras';
end $$;

-- ---------------------------------------------------------------- Cliente X
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert (select count(*) from public.obras) = 1, 'T40 cliente vê só obras próprias';
  assert (select cliente_id from public.obras) = (select v from ctx where k='cliX'), 'T40 obra do cliente';
  assert (select count(*) from public.clientes) = 1, 'T41 cliente vê só o próprio cadastro';
  assert (select count(*) from public.obra_financeiro) = 0, 'T42 cliente não vê custos internos';
  assert (select count(*) from public.v_obras) = 1, 'T43 view respeita RLS';
end $$;

-- ---------------------------------------------------------------- Financeiro
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
do $$ begin
  assert (select count(*) from public.obras) = 2, 'T50 financeiro vê todas as obras';
  assert (select count(*) from public.obra_financeiro) = 2, 'T51 financeiro vê valores';
  assert ((public.fn_dashboard((select v from ctx where k='empA')))->>'valor_contratado')::numeric = 200000, 'T52 soma contratada';
  assert (select count(*) from public.auditoria) = 0, 'T53 financeiro não vê auditoria';
end $$;
do $$ begin
  update public.obras set nome = 'x' where id = (select v from ctx where k='o1');
  assert not found, 'T54 financeiro não edita obra';
end $$;

-- ---------------------------------------------------------------- Engenheiro (vinculado à obra 2)
select pg_temp.como('00000000-0000-0000-0000-0000000000e1');
do $$ begin
  assert (select count(*) from public.obras) = 1, 'T60 engenheiro vê obra vinculada';
  update public.obras set percentual_conclusao = 35 where id = (select v from ctx where k='o2');
  assert found, 'T61 engenheiro edita obra vinculada';
  assert (select versao from public.obras where id = (select v from ctx where k='o2')) = 2, 'T62 versão incrementada';
  assert (select count(*) from public.obra_financeiro) = 0, 'T63 engenheiro sem financeiro';
end $$;
do $$ begin
  begin
    update public.obras set arquivado_em = now(), motivo_arquivamento = 'teste' where id = (select v from ctx where k='o2');
    raise exception 'T64 FALHOU: engenheiro arquivou sem permissão';
  exception when insufficient_privilege then null; end;
end $$;

-- ---------------------------------------------------------------- Admin A: regras
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
do $$ begin
  begin
    update public.obras set arquivado_em = now() where id = (select v from ctx where k='o1');
    raise exception 'T70 FALHOU: arquivou sem justificativa';
  exception when check_violation then null; end;
  update public.obras set arquivado_em = now(), motivo_arquivamento = 'Contrato rescindido pelo cliente' where id = (select v from ctx where k='o1');
  assert (select acao from public.auditoria where tabela='obras' and registro_id = (select v from ctx where k='o1')::text order by id desc limit 1) = 'ARQUIVAR', 'T71 auditoria de arquivamento';
  update public.obras set arquivado_em = null, motivo_arquivamento = null where id = (select v from ctx where k='o1');
end $$;
do $$ begin
  assert (select dados_anteriores->>'percentual_conclusao' from public.auditoria where tabela='obras' and 'percentual_conclusao' = any(campos_alterados) limit 1) = '0.00', 'T72 auditoria guarda valor anterior';
  assert (select usuario_id from public.auditoria where tabela='obras' and 'percentual_conclusao' = any(campos_alterados) limit 1) = '00000000-0000-0000-0000-0000000000e1', 'T72 auditoria guarda autor';
end $$;
do $$ begin
  begin
    update public.membros set ativo = false where user_id = auth.uid();
    raise exception 'T73 FALHOU: admin desativou a si mesmo';
  exception when insufficient_privilege then null; end;
end $$;
do $$ begin
  begin
    update public.obras set codigo = 'XX' where id = (select v from ctx where k='o1');
    raise exception 'T74 FALHOU: código alterado';
  exception when insufficient_privilege then null; end;
end $$;
do $$ begin
  begin
    insert into public.clientes (empresa_id, tipo_pessoa, nome, documento) values ((select v from ctx where k='empA'), 'PJ', 'Duplicado', '11444777000161');
    raise exception 'T75 FALHOU: documento duplicado';
  exception when unique_violation then null; end;
end $$;
do $$ begin
  begin
    update public.obras set status = 'concluida' where id = (select v from ctx where k='o2');
    raise exception 'T76 FALHOU: conclusão sem data real';
  exception when check_violation then null; end;
end $$;
do $$ begin
  begin
    insert into public.perfil_permissoes (perfil_id, empresa_id, modulo, acao)
    select id, empresa_id, 'obras', 'ver' from public.perfis where administrador and empresa_id = (select v from ctx where k='empA');
    raise exception 'T77 FALHOU: alterou permissões do administrador';
  exception when insufficient_privilege then null; end;
end $$;
-- exceção individual: concede editar obras ao colaborador 1
insert into public.membro_permissoes (membro_id, empresa_id, modulo, acao, permitido)
  select id, empresa_id, 'obras', 'editar', true from public.membros where email = 'colab1@teste.com';
select pg_temp.como('00000000-0000-0000-0000-0000000000a1');
do $$ begin
  update public.obras set observacoes = 'editado via exceção' where id = (select v from ctx where k='o1');
  assert found, 'T80 exceção individual concede permissão';
end $$;
-- exceção negativa: retira ver obras do financeiro
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
insert into public.membro_permissoes (membro_id, empresa_id, modulo, acao, permitido)
  select id, empresa_id, 'obras', 'ver', false from public.membros where email = 'fin@teste.com';
select pg_temp.como('00000000-0000-0000-0000-0000000000f1');
do $$ begin
  assert (select count(*) from public.obras) = 0, 'T81 exceção individual nega permissão';
end $$;
-- anônimo
reset role;
set role anon;
do $$ begin
  begin
    perform count(*) from public.obras;
    raise exception 'T90 FALHOU: anônimo leu obras';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- auditoria é imutável
set role authenticated;
select pg_temp.como('00000000-0000-0000-0000-00000000000a');
do $$ begin
  begin
    delete from public.auditoria;
    raise exception 'T91 FALHOU: auditoria apagada';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

select 'TODOS OS TESTES DA FASE 1 PASSARAM' as resultado;
