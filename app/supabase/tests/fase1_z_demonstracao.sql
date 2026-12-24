\set ON_ERROR_STOP 1
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
create temp table d as select public.fn_criar_empresa_demonstracao() as id;
do $$ declare j jsonb; begin
  j := public.fn_dashboard((select id from d));
  assert (j->>'total')::int = 7, 'D01 obras demo';
  assert (j->>'em_andamento')::int = 3, 'D02 em andamento';
  assert (j->>'atrasadas')::int = 1, 'D03 atrasada (transportadores)';
  assert (select demonstracao from public.empresas where id = (select id from d)), 'D04 marcada como demonstração';
  assert (select count(*) from public.empresas) = 2, 'D05 empresa real separada da demo';
end $$;
reset role;
select 'DEMONSTRAÇÃO OK' as resultado;
