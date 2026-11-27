-- Шинэ Supabase project-ууд public table-д автоматаар GRANT өгдөггүй болсон.
-- Хандалтыг RLS policy-ууд хянана; энд зөвхөн Data API-д table-уудыг нээж өгнө.
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

grant execute on function public.is_member(uuid), public.is_ceo(uuid),
  public.join_project(text), public.set_ceo(uuid, uuid) to authenticated;
grant execute on all functions in schema public to service_role;

-- Ирээдүйд нэмэгдэх table-д мөн адил
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
