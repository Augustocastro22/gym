-- Tablas de la nube para la app del gimnasio.
-- Se pega entero en Supabase → SQL Editor → Run. Se puede correr más de una vez sin romper nada.
--
-- Cada registro del celular (ejercicio, entrenamiento, serie, meta, combinación, rutina)
-- se guarda tal cual en `data`. Cada usuario ve y cambia solo lo suyo.

create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('exercises', 'workouts', 'sets', 'weekGoals', 'combos', 'routines')),
  id text not null,
  -- Cuándo se modificó en el celular: decide qué versión gana si cambió en dos lados.
  updated_at timestamptz not null,
  -- Cuándo llegó a la nube: los celulares piden "lo que llegó desde la última vez".
  synced_at timestamptz not null default clock_timestamp(),
  data jsonb not null,
  primary key (user_id, kind, id)
);

create index if not exists records_user_synced on public.records (user_id, synced_at);

create or replace function public.records_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.synced_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists records_touch on public.records;
create trigger records_touch
  before insert or update on public.records
  for each row execute function public.records_touch();

-- Permisos: cada usuario, solo sus registros. Nada se borra (en la app se marca como borrado).
alter table public.records enable row level security;

drop policy if exists "ver lo propio" on public.records;
create policy "ver lo propio" on public.records
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "agregar lo propio" on public.records;
create policy "agregar lo propio" on public.records
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "cambiar lo propio" on public.records;
create policy "cambiar lo propio" on public.records
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.records from anon;
grant select, insert, update on public.records to authenticated;

-- Subir registros: solo pisa lo que hay en la nube si lo que llega es más nuevo.
create or replace function public.push_records(rows jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.records (user_id, kind, id, updated_at, data)
  select auth.uid(), r ->> 'kind', r ->> 'id', (r ->> 'updatedAt')::timestamptz, r -> 'data'
  from jsonb_array_elements(rows) as r
  on conflict (user_id, kind, id) do update
    set updated_at = excluded.updated_at, data = excluded.data
    where public.records.updated_at < excluded.updated_at;
$$;

revoke all on function public.push_records(jsonb) from public, anon;
grant execute on function public.push_records(jsonb) to authenticated;

-- Fotos propias de los ejercicios (30/12/2026). Van en Storage y no en la tabla: tienen su propio
-- límite (1 GB en el plan gratis) y no le sacan lugar a los entrenamientos.
-- Es una carpeta privada, y adentro cada usuario tiene la suya: <usuario>/<foto>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-photos', 'exercise-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ver mis fotos" on storage.objects;
create policy "ver mis fotos" on storage.objects
  for select to authenticated
  using (bucket_id = 'exercise-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "subir mis fotos" on storage.objects;
create policy "subir mis fotos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'exercise-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "borrar mis fotos" on storage.objects;
create policy "borrar mis fotos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'exercise-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
