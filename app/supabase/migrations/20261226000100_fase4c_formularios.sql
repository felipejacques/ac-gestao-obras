-- =============================================================================
-- FASE 4C — Formulários personalizados (construtor e preenchimento)
--
-- * Modelos por empresa com campos tipados (texto, número, data, sim/não,
--   escolha única, múltipla escolha). Alterar os campos gera nova versão.
-- * Preenchimento por obra guarda uma cópia dos campos da versão usada
--   (o histórico não muda quando o modelo muda). Enviado = imutável.
-- * Validação dos obrigatórios e dos tipos no servidor.
-- =============================================================================

insert into public.modulos (codigo, nome, ordem, fase, operacional) values ('formularios', 'Formulários personalizados', 28, 4, true)
on conflict (codigo) do nothing;

-- perfis padrão sem curinga recebem acesso explícito
update public.perfis_padrao set matriz = matriz || '{formularios=VC}'::text[] where nome in ('Encarregado', 'Colaborador', 'Técnico de segurança');
update public.perfis_padrao set matriz = matriz || '{formularios=VCA}'::text[] where nome = 'Fiscal';

-- empresas já existentes: aplica aos perfis de sistema a mesma regra do padrão
insert into public.perfil_permissoes (perfil_id, empresa_id, modulo, acao)
select p.id, p.empresa_id, e.modulo, e.acao
  from public.perfis p join public.perfis_padrao pp on pp.nome = p.nome
  cross join lateral public.fn_expandir_matriz(pp.matriz) e
 where p.sistema and not p.administrador and e.modulo = 'formularios'
on conflict do nothing;

create table public.formularios_modelos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 3 and 150),
  descricao text check (length(descricao) <= 2000),
  categoria text not null default 'checklist' check (categoria in ('checklist','seguranca','qualidade','meio_ambiente','vistoria','outro')),
  campos jsonb not null default '[]'::jsonb check (jsonb_typeof(campos) = 'array' and jsonb_array_length(campos) <= 80),
  versao_modelo int not null default 1,
  ativo boolean not null default true,
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1
);
create index form_modelos_empresa_idx on public.formularios_modelos (empresa_id);

create table public.formularios_respostas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  obra_id uuid not null references public.obras(id),
  modelo_id uuid not null references public.formularios_modelos(id),
  numero int,
  modelo_nome text,
  modelo_versao int,
  campos jsonb not null default '[]'::jsonb,
  respostas jsonb not null default '{}'::jsonb check (jsonb_typeof(respostas) = 'object'),
  data date not null,
  status text not null default 'rascunho' check (status in ('rascunho','enviado','cancelado')),
  motivo_status text, enviado_em timestamptz,
  arquivado_em timestamptz, arquivado_por uuid, motivo_arquivamento text,
  criado_em timestamptz not null default now(), criado_por uuid, atualizado_em timestamptz not null default now(), atualizado_por uuid, versao int not null default 1
);
create index form_resp_obra_idx on public.formularios_respostas (obra_id);
create index form_resp_empresa_idx on public.formularios_respostas (empresa_id);
create index form_resp_modelo_idx on public.formularios_respostas (modelo_id);

-- valida a estrutura dos campos de um modelo
create or replace function public.fn_campos_validos(p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare c jsonb; v_ids text[] := '{}';
begin
  if jsonb_array_length(p) = 0 then return false; end if;
  for c in select * from jsonb_array_elements(p) loop
    if coalesce(length(c->>'id'), 0) not between 1 and 40 or (c->>'id') = any(v_ids) then return false; end if;
    v_ids := v_ids || (c->>'id');
    if coalesce(length(trim(c->>'rotulo')), 0) not between 2 and 200 then return false; end if;
    if (c->>'tipo') not in ('texto','texto_longo','numero','data','sim_nao','escolha','multipla','secao') then return false; end if;
    if (c->>'tipo') in ('escolha','multipla') and (jsonb_typeof(c->'opcoes') <> 'array' or jsonb_array_length(c->'opcoes') < 2) then return false; end if;
  end loop;
  return true;
end $$;

-- valida respostas de um envio contra os campos; devolve a primeira pendência ou null
create or replace function public.fn_pendencia_respostas(p_campos jsonb, p_resp jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare c jsonb; v jsonb; t text;
begin
  for c in select * from jsonb_array_elements(p_campos) loop
    t := c->>'tipo';
    continue when t = 'secao';
    v := p_resp -> (c->>'id');
    if v is null or v = 'null'::jsonb or (jsonb_typeof(v) = 'string' and trim(v #>> '{}') = '') or (jsonb_typeof(v) = 'array' and jsonb_array_length(v) = 0) then
      if coalesce((c->>'obrigatorio')::boolean, false) then return 'Campo obrigatório: ' || (c->>'rotulo'); end if;
      continue;
    end if;
    if t = 'numero' and jsonb_typeof(v) <> 'number' then return 'Número inválido: ' || (c->>'rotulo'); end if;
    if t = 'sim_nao' and jsonb_typeof(v) <> 'boolean' then return 'Resposta inválida: ' || (c->>'rotulo'); end if;
    if t = 'data' and (jsonb_typeof(v) <> 'string' or (v #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$') then return 'Data inválida: ' || (c->>'rotulo'); end if;
    if t = 'escolha' and not (c->'opcoes') @> jsonb_build_array(v) then return 'Opção inválida: ' || (c->>'rotulo'); end if;
    if t = 'multipla' and (jsonb_typeof(v) <> 'array' or not (c->'opcoes') @> v) then return 'Opção inválida: ' || (c->>'rotulo'); end if;
    if t in ('texto','texto_longo') and (jsonb_typeof(v) <> 'string' or length(v #>> '{}') > 5000) then return 'Texto inválido: ' || (c->>'rotulo'); end if;
  end loop;
  return null;
end $$;

create or replace function public.tg_form_modelos_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  if public.fn_tipo_perfil(new.empresa_id) <> 'interno' then raise exception 'Somente usuários internos criam modelos' using errcode = '42501'; end if;
  if not public.fn_tem_permissao(new.empresa_id, 'formularios', case when tg_op = 'INSERT' then 'criar' else 'editar' end)
     and not (tg_op = 'UPDATE' and new.arquivado_em is distinct from old.arquivado_em and public.fn_tem_permissao(new.empresa_id, 'formularios', 'arquivar')) then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  if not public.fn_campos_validos(new.campos) then raise exception 'Campos do formulário inválidos (rótulo, tipo, identificador único e ao menos 2 opções nas escolhas)' using errcode = '23514'; end if;
  if tg_op = 'INSERT' then new.versao_modelo := 1;
  elsif new.campos is distinct from old.campos then new.versao_modelo := old.versao_modelo + 1;
  else new.versao_modelo := old.versao_modelo; end if;
  return new;
end $$;

create or replace function public.tg_form_respostas_regras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare m record; v_pend text;
begin
  if tg_op = 'INSERT' and new.numero is null then new.numero := public.fn_proximo_numero_obra(new.empresa_id, new.obra_id, 'formulario'); end if;
  if auth.uid() is null or current_setting('app.provisionamento', true) = 'on' then return new; end if;
  if public.fn_tipo_perfil(new.empresa_id) = 'cliente' then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if tg_op = 'INSERT' then
    if not public.fn_tem_permissao(new.empresa_id, 'formularios', 'criar') then raise exception 'Sem permissão' using errcode = '42501'; end if;
    select * into m from public.formularios_modelos where id = new.modelo_id and empresa_id = new.empresa_id;
    if not found or not m.ativo or m.arquivado_em is not null then raise exception 'Modelo de formulário indisponível' using errcode = '23503'; end if;
    -- cópia fiel da versão do modelo: o histórico não muda se o modelo mudar
    new.campos := m.campos; new.modelo_versao := m.versao_modelo; new.modelo_nome := m.nome;
    if new.status not in ('rascunho','enviado') then raise exception 'Situação inicial inválida' using errcode = '23514'; end if;
  else
    if (new.obra_id, new.modelo_id, new.numero, new.modelo_versao) is distinct from (old.obra_id, old.modelo_id, old.numero, old.modelo_versao)
       or new.campos is distinct from old.campos or new.modelo_nome is distinct from old.modelo_nome then
      raise exception 'Campos de controle não podem ser alterados' using errcode = '42501';
    end if;
    if old.status <> 'rascunho' and new.arquivado_em is not distinct from old.arquivado_em then raise exception 'Formulário enviado não pode ser alterado' using errcode = '42501'; end if;
    if not (old.criado_por = auth.uid() or public.fn_tem_permissao(new.empresa_id, 'formularios', 'editar')) then raise exception 'Sem permissão' using errcode = '42501'; end if;
    if new.status = 'cancelado' and old.status <> 'cancelado' and coalesce(length(trim(new.motivo_status)), 0) < 5 then raise exception 'Informe o motivo' using errcode = '23514'; end if;
  end if;
  if new.status = 'enviado' and (tg_op = 'INSERT' or old.status <> 'enviado') then
    v_pend := public.fn_pendencia_respostas(new.campos, new.respostas);
    if v_pend is not null then raise exception '%', v_pend using errcode = '23514'; end if;
    if new.data > public.fn_hoje_br() then raise exception 'Data futura' using errcode = '23514'; end if;
    new.enviado_em := now();
  elsif tg_op = 'UPDATE' then new.enviado_em := old.enviado_em;
  else new.enviado_em := null; end if;
  return new;
end $$;

create trigger a_carimbo before insert or update on public.formularios_modelos for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.formularios_modelos for each row execute function public.tg_form_modelos_regras();
create trigger c_arquivamento before update on public.formularios_modelos for each row execute function public.tg_arquivamento('formularios');
create trigger z_auditoria after insert or update or delete on public.formularios_modelos for each row execute function public.tg_auditoria();

create trigger a_carimbo before insert or update on public.formularios_respostas for each row execute function public.tg_carimbo();
create trigger b_regras before insert or update on public.formularios_respostas for each row execute function public.tg_form_respostas_regras();
create trigger c_arquivamento before update on public.formularios_respostas for each row execute function public.tg_arquivamento('formularios');
create trigger e_consistencia before insert or update on public.formularios_respostas for each row execute function public.tg_filho_obra_consistencia();
create trigger z_auditoria after insert or update or delete on public.formularios_respostas for each row execute function public.tg_auditoria();

alter table public.formularios_modelos enable row level security;
alter table public.formularios_respostas enable row level security;
create policy fm_sel on public.formularios_modelos for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'formularios', 'ver') and public.fn_tipo_perfil(empresa_id) <> 'cliente');
create policy fm_ins on public.formularios_modelos for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'formularios', 'criar'));
create policy fm_upd on public.formularios_modelos for update to authenticated
  using (public.fn_tem_permissao(empresa_id, 'formularios', 'editar') or public.fn_tem_permissao(empresa_id, 'formularios', 'arquivar'));
-- colaborador vê só os próprios preenchimentos; interno vê os das obras que acessa
create policy fr_sel on public.formularios_respostas for select to authenticated
  using (public.fn_tem_permissao(empresa_id, 'formularios', 'ver') and public.fn_pode_ver_obra_id(obra_id)
         and (public.fn_tipo_perfil(empresa_id) = 'interno' or (public.fn_tipo_perfil(empresa_id) = 'colaborador' and criado_por = auth.uid())));
create policy fr_ins on public.formularios_respostas for insert to authenticated with check (public.fn_tem_permissao(empresa_id, 'formularios', 'criar') and public.fn_pode_ver_obra_id(obra_id));
create policy fr_upd on public.formularios_respostas for update to authenticated
  using (public.fn_pode_ver_obra_id(obra_id) and (criado_por = auth.uid() or public.fn_tem_permissao(empresa_id, 'formularios', 'editar') or public.fn_tem_permissao(empresa_id, 'formularios', 'arquivar')))
  with check (public.fn_pode_ver_obra_id(obra_id));

grant select, insert, update on public.formularios_modelos, public.formularios_respostas to authenticated;
