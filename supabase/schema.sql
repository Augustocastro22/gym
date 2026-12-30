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

-- Rutinas compartidas por enlace (30/12/2026). El enlace lleva solo un código, y acá está la rutina,
-- escrita igual que en los enlaces largos (ver src/lib/shareLink.ts).
-- La tabla no se puede leer ni recorrer: solo se entra por las dos funciones de abajo.
create table if not exists public.shared_links (
  code text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  data text not null check (length(data) between 2 and 12000 and data ~ '^[A-Za-z0-9_-]+$'),
  created_at timestamptz not null default now()
);

create index if not exists shared_links_user on public.shared_links (user_id);

alter table public.shared_links enable row level security;
revoke all on public.shared_links from public, anon, authenticated;

-- Guarda una rutina y devuelve su código. Sale del contenido: compartir dos veces lo mismo da el mismo.
create or replace function public.share_link(p_data text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_code text := substr(translate(encode(sha256(convert_to(p_data, 'UTF8')), 'base64'), '+/', 'xy'), 1, 10);
begin
  if v_user is null then
    raise exception 'Hay que entrar a la cuenta para compartir.';
  end if;
  if exists (select 1 from public.shared_links where code = v_code and data = p_data) then
    return v_code;
  end if;
  if (select count(*) from public.shared_links where user_id = v_user) >= 1000 then
    raise exception 'Demasiadas rutinas compartidas.';
  end if;
  insert into public.shared_links (code, user_id, data) values (v_code, v_user, p_data)
  on conflict (code) do nothing;
  -- Que el código sea de esta rutina y no de otra, aunque sea casi imposible.
  if not exists (select 1 from public.shared_links where code = v_code and data = p_data) then
    raise exception 'No se pudo crear el enlace.';
  end if;
  return v_code;
end;
$$;

-- La rutina de un código, o nada si no existe. Para verla hay que tener el código y haber entrado.
create or replace function public.open_link(p_code text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select data from public.shared_links where code = p_code;
$$;

revoke all on function public.share_link(text) from public, anon;
revoke all on function public.open_link(text) from public, anon;
grant execute on function public.share_link(text) to authenticated;
grant execute on function public.open_link(text) to authenticated;
