-- Dados fictícios para demonstração.
-- Só podem ser gerados em uma empresa marcada como demonstracao = true,
-- criada separadamente, para nunca misturar dados fictícios com dados reais.
create or replace function public.fn_criar_empresa_demonstracao()
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_emp uuid; v_c1 uuid; v_c2 uuid; v_c3 uuid; v_c4 uuid; v_cat uuid; v_obra uuid; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  r record;
begin
  -- mantém o nome que o usuário já usa em outra empresa
  v_emp := public.fn_criar_empresa('DEMONSTRAÇÃO — Construtora Exemplo Ltda', 'Empresa de demonstração', null,
             (select m.nome from public.membros m where m.user_id = auth.uid() order by m.criado_em limit 1), true);

  insert into public.clientes (empresa_id, tipo_pessoa, nome, documento, email, telefone, contato, cidade, estado)
  values (v_emp,'PJ','Indústria Alimentícia Modelo S.A. (fictício)','11444777000161','compras@exemplo.invalid','(11) 4000-0001','Fernanda Lima','Jundiaí','SP') returning id into v_c1;
  insert into public.clientes (empresa_id, tipo_pessoa, nome, documento, email, telefone, contato, cidade, estado)
  values (v_emp,'PJ','Condomínio Residencial Jardim (fictício)','04252011000110','sindico@exemplo.invalid','(19) 4000-0002','Ricardo Alves','Campinas','SP') returning id into v_c2;
  insert into public.clientes (empresa_id, tipo_pessoa, nome, documento, email, cidade, estado)
  values (v_emp,'PJ','Mineração Serra Azul Ltda (fictício)','60701190000104','engenharia@exemplo.invalid','Itabira','MG') returning id into v_c3;
  insert into public.clientes (empresa_id, tipo_pessoa, nome, documento, email, cidade, estado)
  values (v_emp,'PF','João da Silva (fictício)','52998224725','joao@exemplo.invalid','Valinhos','SP') returning id into v_c4;

  for r in select * from (values
    ('Ampliação do galpão de envase', v_c1, 'Construção civil', 'em_andamento', -120, 90, 58.0, 1850000.00, 1520000.00),
    ('Montagem de linha de transportadores', v_c1, 'Montagem industrial', 'em_andamento', -60, -5, 82.0, 640000.00, 545000.00),
    ('Reforma da fachada e impermeabilização', v_c2, 'Construção civil', 'paralisada', -45, 40, 30.0, 310000.00, 268000.00),
    ('Manutenção preventiva de britadores', v_c3, 'Manutenção preventiva', 'em_andamento', -20, 25, 41.5, 220000.00, 176000.00),
    ('Instalação elétrica da subestação 13,8 kV', v_c3, 'Instalação elétrica', 'prevista', 15, 120, 0.0, 980000.00, 812000.00),
    ('Residência unifamiliar — acabamentos', v_c4, 'Construção civil', 'concluida', -200, -30, 100.0, 185000.00, 171000.00),
    ('Rede pneumática da área de embalagem', v_c1, 'Instalação pneumática', 'prevista', 30, 75, 0.0, 128000.00, 104000.00)
  ) as t(nome, cliente, categoria, status, ini, fim, perc, valor, orc)
  loop
    select id into v_cat from public.categorias_obra where empresa_id = v_emp and nome = r.categoria;
    insert into public.obras (empresa_id, nome, cliente_id, categoria_id, status, percentual_conclusao,
                              data_inicio_prevista, data_conclusao_prevista, data_inicio_real, data_conclusao_real,
                              cidade, estado, numero_contrato, escopo, responsavel_tecnico, crea)
    values (v_emp, r.nome, r.cliente, v_cat, r.status, r.perc,
            v_hoje + r.ini, v_hoje + r.fim,
            case when r.status in ('em_andamento','paralisada','concluida') then v_hoje + r.ini end,
            case when r.status = 'concluida' then v_hoje + r.fim end,
            'Campinas', 'SP', 'CT-DEMO-' || lpad((floor(random()*900)+100)::text, 3, '0'),
            'Escopo fictício para demonstração do sistema.', 'Eng. Exemplo (fictício)', 'CREA-SP 000000000')
    returning id into v_obra;
    insert into public.obra_financeiro (obra_id, empresa_id, valor_contratado, orcamento_previsto)
    values (v_obra, v_emp, r.valor, r.orc);
  end loop;
  return v_emp;
end $$;
grant execute on function public.fn_criar_empresa_demonstracao() to authenticated;
