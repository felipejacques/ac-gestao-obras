-- Armazenamento de arquivos (Supabase Storage). Caminho: {empresa_id}/{pasta}/{arquivo}
-- Bucket privado: acesso somente via URL assinada e políticas abaixo.
-- Executado apenas quando o schema storage existe (Supabase).
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    raise notice 'Schema storage inexistente: migração de storage ignorada (ambiente de teste).';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('empresa', 'empresa', false, 10485760,
          array['image/png','image/jpeg','image/webp','image/svg+xml','application/pdf'])
  on conflict (id) do nothing;

  execute $p$create policy empresa_arquivos_sel on storage.objects for select to authenticated
    using (bucket_id = 'empresa' and public.fn_is_membro(((storage.foldername(name))[1])::uuid))$p$;
  execute $p$create policy empresa_logo_ins on storage.objects for insert to authenticated
    with check (bucket_id = 'empresa' and (storage.foldername(name))[2] = 'logo'
                and public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'configuracoes', 'editar'))$p$;
  execute $p$create policy empresa_logo_upd on storage.objects for update to authenticated
    using (bucket_id = 'empresa' and (storage.foldername(name))[2] = 'logo'
           and public.fn_tem_permissao(((storage.foldername(name))[1])::uuid, 'configuracoes', 'editar'))$p$;
end $$;
