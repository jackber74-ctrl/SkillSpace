-- Esquema de SkillSpace para Neon: Neon Auth (neon_auth) y Data API (auth.uid(), roles
-- anonymous y authenticated) deben estar activos antes de aplicarlo.
begin;

-- Perfiles de personas: uno por cuenta de Neon Auth.

create table public.profiles (
  id uuid primary key references neon_auth."user" (id) on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,30}$'),
  full_name text check (char_length(full_name) <= 120),
  headline text check (char_length(headline) <= 160),
  bio text check (char_length(bio) <= 2000),
  location text check (char_length(location) <= 120),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Los perfiles son públicos; cada persona solo edita el suyo.
create policy "profiles are public"
  on public.profiles for select
  to anonymous, authenticated
  using (true);

create policy "people update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- La app crea el perfil vacío la primera vez que la persona entra.
create policy "people create their own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

-- Solo se entra con código al correo. Si alguien registró antes una contraseña con el correo de otra
-- persona, se borra cuando la dueña del correo entra por primera vez, para que esa contraseña no sirva.
create function public.drop_password()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from neon_auth.account where "userId" = new.id and "providerId" = 'credential';
  return null;
end;
$$;

revoke execute on function public.drop_password() from public, anonymous, authenticated;

create trigger profiles_drop_password
  after insert on public.profiles
  for each row execute function public.drop_password();

-- Mantiene updated_at al día.
create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Catálogo de habilidades, habilidades de cada persona, evidencias, avales
-- y cálculo del índice de confianza.

alter table public.profiles add column is_admin boolean not null default false;

-- Nadie puede hacerse admin a sí mismo: solo se cambia desde SQL.
create function public.protect_profile_admin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anonymous') then
    new.is_admin := case when tg_op = 'UPDATE' then old.is_admin else false end;
  end if;
  return new;
end;
$$;

create trigger profiles_protect_admin
  before insert or update on public.profiles
  for each row execute function public.protect_profile_admin();

create function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((select is_admin from public.profiles where id = (select auth.uid())), false);
$$;

-- Áreas y catálogo ----------------------------------------------------------

create table public.skill_areas (
  id smallint primary key,
  slug text not null unique,
  name_es text not null,
  name_en text not null
);

alter table public.skill_areas enable row level security;
create policy "areas are public" on public.skill_areas for select to anonymous, authenticated using (true);

create table public.skills (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  area_id smallint not null references public.skill_areas (id),
  name_es text not null check (char_length(name_es) between 2 and 80),
  name_en text not null check (char_length(name_en) between 2 and 80),
  status text not null default 'approved' check (status in ('approved', 'pending', 'rejected')),
  proposed_by uuid references public.profiles (id) on delete set null,
  esco_uri text,
  created_at timestamptz not null default now()
);

create index skills_area_idx on public.skills (area_id);
create index skills_search_idx on public.skills
  using gin (to_tsvector('simple', name_es || ' ' || name_en));

alter table public.skills enable row level security;

create policy "approved skills are public"
  on public.skills for select to anonymous, authenticated
  using (status = 'approved' or proposed_by = (select auth.uid()) or (select public.is_admin()));

create policy "people propose skills"
  on public.skills for insert to authenticated
  with check (status = 'pending' and proposed_by = (select auth.uid()));

create policy "admins review skills"
  on public.skills for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- Habilidades de cada persona -----------------------------------------------

create table public.user_skills (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  skill_id bigint not null references public.skills (id) on delete cascade,
  declared_level smallint not null check (declared_level between 1 and 5),
  confidence smallint not null default 0 check (confidence between 0 and 100),
  verified_level smallint check (verified_level between 1 and 5),
  created_at timestamptz not null default now(),
  unique (user_id, skill_id)
);

create index user_skills_skill_idx on public.user_skills (skill_id, confidence desc);

alter table public.user_skills enable row level security;

create policy "user skills are public"
  on public.user_skills for select to anonymous, authenticated using (true);
create policy "people add their skills"
  on public.user_skills for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "people edit their skills"
  on public.user_skills for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "people remove their skills"
  on public.user_skills for delete to authenticated
  using (user_id = (select auth.uid()));

-- Evidencias ------------------------------------------------------------------

create table public.evidences (
  id bigint generated always as identity primary key,
  user_skill_id bigint not null references public.user_skills (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  url text not null check (url ~ '^https?://' and char_length(url) <= 500),
  title text not null check (char_length(title) between 2 and 120),
  description text check (char_length(description) <= 500),
  created_at timestamptz not null default now()
);

create index evidences_user_skill_idx on public.evidences (user_skill_id);

alter table public.evidences enable row level security;

create policy "evidences are public"
  on public.evidences for select to anonymous, authenticated using (true);
create policy "people add evidence to their skills"
  on public.evidences for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.user_skills us where us.id = user_skill_id and us.user_id = (select auth.uid()))
  );
create policy "people remove their evidence"
  on public.evidences for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Avales ----------------------------------------------------------------------

create table public.endorsements (
  id bigint generated always as identity primary key,
  user_skill_id bigint not null references public.user_skills (id) on delete cascade,
  endorser_id uuid not null references public.profiles (id) on delete cascade,
  level smallint not null check (level between 1 and 5),
  relationship text not null check (relationship in ('colleague', 'manager', 'client', 'teacher', 'collaborator', 'other')),
  comment text check (char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  unique (user_skill_id, endorser_id)
);

create index endorsements_endorser_idx on public.endorsements (endorser_id, created_at);

alter table public.endorsements enable row level security;

create policy "endorsements are public"
  on public.endorsements for select to anonymous, authenticated using (true);
create policy "people endorse others"
  on public.endorsements for insert to authenticated
  with check (
    endorser_id = (select auth.uid())
    and not exists (select 1 from public.user_skills us where us.id = user_skill_id and us.user_id = (select auth.uid()))
  );
create policy "endorsers withdraw their endorsement"
  on public.endorsements for delete to authenticated
  using (endorser_id = (select auth.uid()) or (select public.is_admin()));

-- Límite antifraude: 20 avales por persona cada 24 horas.
create function public.limit_endorsements()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.endorsements
      where endorser_id = new.endorser_id and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'endorsement_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.limit_endorsements() from public, anonymous, authenticated;

create trigger endorsements_limit
  before insert on public.endorsements
  for each row execute function public.limit_endorsements();

-- Pruebas prácticas -------------------------------------------------------------

create table public.skill_tests (
  id bigint generated always as identity primary key,
  user_skill_id bigint not null references public.user_skills (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  locale text not null default 'es',
  task text not null,
  rubric text not null,
  answer text,
  score smallint check (score between 0 and 100),
  level smallint check (level between 1 and 5),
  feedback text,
  status text not null default 'open' check (status in ('open', 'graded', 'expired')),
  created_at timestamptz not null default now(),
  graded_at timestamptz
);

create index skill_tests_user_skill_idx on public.skill_tests (user_skill_id, status);

alter table public.skill_tests enable row level security;

-- Solo la dueña o el dueño ve sus pruebas; las escribe el servidor.
create policy "people read their tests"
  on public.skill_tests for select to authenticated
  using (user_id = (select auth.uid()));

-- Cálculo de confianza ------------------------------------------------------------
-- Pesos: evidencia 5 (máx. 3), aval 10 × reputación × antigüedad, prueba 25 × nota.
-- Reputación del aval: 1,5 si quien avala tiene esa habilidad con confianza ≥ 40;
-- 0,5 si el aval es recíproco (la persona avalada también avaló a quien avala).

create function public.recompute_user_skill(p_user_skill_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_skill bigint;
  v_evidence numeric := 0;
  v_endorse numeric := 0;
  v_level_weight numeric := 0;
  v_level_sum numeric := 0;
  v_test numeric := 0;
  v_test_level smallint;
  v_conf numeric;
  r record;
  w numeric;
begin
  select user_id, skill_id into v_owner, v_skill from public.user_skills where id = p_user_skill_id;
  if v_owner is null then return; end if;

  select least(count(*), 3) * 5 into v_evidence from public.evidences where user_skill_id = p_user_skill_id;

  for r in
    select e.level, e.created_at, e.endorser_id,
      exists (select 1 from public.user_skills o
              where o.user_id = e.endorser_id and o.skill_id = v_skill and o.confidence >= 40) as expert,
      exists (select 1 from public.endorsements back
              join public.user_skills bus on bus.id = back.user_skill_id
              where back.endorser_id = v_owner and bus.user_id = e.endorser_id) as reciprocal
    from public.endorsements e
    where e.user_skill_id = p_user_skill_id
  loop
    w := 10
      * case when r.reciprocal then 0.5 when r.expert then 1.5 else 1 end
      * exp(-0.3 * extract(epoch from now() - r.created_at) / 31557600);
    v_endorse := v_endorse + w;
    v_level_weight := v_level_weight + w;
    v_level_sum := v_level_sum + w * r.level;
  end loop;

  select score, level into v_test, v_test_level
  from public.skill_tests
  where user_skill_id = p_user_skill_id and status = 'graded'
  order by score desc nulls last limit 1;

  v_test := coalesce(v_test, 0) * 0.25;
  if v_test_level is not null then
    v_level_weight := v_level_weight + 25;
    v_level_sum := v_level_sum + 25 * v_test_level;
  end if;

  v_conf := least(100, round(v_evidence + v_endorse + v_test));

  update public.user_skills
  set confidence = v_conf,
      verified_level = case when v_conf >= 40 and v_level_weight > 0
                            then round(v_level_sum / v_level_weight) else null end
  where id = p_user_skill_id;
end;
$$;

revoke execute on function public.recompute_user_skill(bigint) from public, anonymous, authenticated;

create function public.on_validation_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recompute_user_skill(old.user_skill_id);
  else
    perform public.recompute_user_skill(new.user_skill_id);
  end if;
  return null;
end;
$$;

revoke execute on function public.on_validation_change() from public, anonymous, authenticated;

create trigger evidences_recompute after insert or delete on public.evidences
  for each row execute function public.on_validation_change();
create trigger endorsements_recompute after insert or delete on public.endorsements
  for each row execute function public.on_validation_change();
create trigger skill_tests_recompute after update of status on public.skill_tests
  for each row execute function public.on_validation_change();

-- La persona no puede escribir su propia confianza ni su nivel verificado.
create function public.protect_user_skill_scores()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anonymous') then
    if tg_op = 'INSERT' then
      new.confidence := 0;
      new.verified_level := null;
    else
      new.confidence := old.confidence;
      new.verified_level := old.verified_level;
    end if;
  end if;
  return new;
end;
$$;

create trigger user_skills_protect_scores
  before insert or update on public.user_skills
  for each row execute function public.protect_user_skill_scores();

-- Pruebas con IA: solo el servidor de SkillSpace (que conoce el token) puede
-- crear y calificar pruebas. El token se guarda como hash SHA-256.
create schema if not exists private;
revoke all on schema private from public, anonymous, authenticated;

create table private.app_secrets (
  name text primary key,
  sha256 text not null
);

-- El hash de SKILLSPACE_GRADER_TOKEN se guarda aparte (ver README).

create function private.check_grader(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from private.app_secrets
    where name = 'grader' and sha256 = encode(sha256(convert_to(p_token, 'utf8')), 'hex')
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

create function public.start_skill_test(
  p_token text, p_user_skill_id bigint, p_locale text, p_task text, p_rubric text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform private.check_grader(p_token);
  if not exists (select 1 from public.user_skills where id = p_user_skill_id and user_id = auth.uid()) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if (select count(*) from public.skill_tests
      where user_skill_id = p_user_skill_id and created_at > now() - interval '30 days') >= 3 then
    raise exception 'test_limit' using errcode = 'P0001';
  end if;
  update public.skill_tests set status = 'expired'
    where user_skill_id = p_user_skill_id and status = 'open';
  insert into public.skill_tests (user_skill_id, user_id, locale, task, rubric)
    values (p_user_skill_id, auth.uid(), p_locale, p_task, p_rubric)
    returning id into v_id;
  return v_id;
end;
$$;

create function public.grade_skill_test(
  p_token text, p_test_id bigint, p_answer text, p_score smallint, p_level smallint, p_feedback text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_grader(p_token);
  update public.skill_tests
  set answer = p_answer, score = p_score, level = p_level, feedback = p_feedback,
      status = 'graded', graded_at = now()
  where id = p_test_id and user_id = auth.uid() and status = 'open'
    and created_at > now() - interval '3 hours';
  if not found then
    raise exception 'test_not_open' using errcode = 'P0001';
  end if;
end;
$$;

revoke execute on function public.start_skill_test(text, bigint, text, text, text) from public, anonymous;
revoke execute on function public.grade_skill_test(text, bigint, text, smallint, smallint, text) from public, anonymous;
grant execute on function public.start_skill_test(text, bigint, text, text, text) to authenticated;
grant execute on function public.grade_skill_test(text, bigint, text, smallint, smallint, text) to authenticated;

-- Índices para llaves foráneas que señaló el asesor de rendimiento.
create index evidences_user_idx on public.evidences (user_id);
create index skill_tests_user_idx on public.skill_tests (user_id);
create index skills_proposed_by_idx on public.skills (proposed_by);

-- Permisos de tabla para la Data API. Qué filas ve o cambia cada quien lo deciden las políticas.
grant usage on schema public to anonymous, authenticated;
grant select on public.profiles, public.skill_areas, public.skills, public.user_skills,
  public.evidences, public.endorsements to anonymous, authenticated;
grant select on public.skill_tests to authenticated;
grant insert, update on public.profiles, public.skills to authenticated;
grant insert, update, delete on public.user_skills to authenticated;
grant insert, delete on public.evidences, public.endorsements to authenticated;

commit;
