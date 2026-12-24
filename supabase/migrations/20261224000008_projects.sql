-- Organizaciones, proyectos y certificación de aportes: la validación por trabajo real.

create table public.organizations (
  id bigint generated always as identity primary key,
  -- Si quien la registró borra su cuenta, la organización y lo que certificó permanecen.
  owner_id uuid default auth.uid() references public.profiles (id) on delete set null,
  name text not null check (char_length(name) between 2 and 120),
  website text check (website ~ '^https?://' and char_length(website) <= 300),
  description text check (char_length(description) <= 1000),
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

create index organizations_owner_idx on public.organizations (owner_id);
alter table public.organizations enable row level security;

create policy "organizations are public"
  on public.organizations for select to anon, authenticated using (true);
create policy "people create organizations"
  on public.organizations for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "owners and admins edit organizations"
  on public.organizations for update to authenticated
  using (owner_id = (select auth.uid()) or (select public.is_admin()))
  with check (owner_id = (select auth.uid()) or (select public.is_admin()));

-- Solo un admin verifica. Si se cambia el nombre o el sitio, se pierde la verificación.
create function public.protect_organization()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.verified := false;
      if (select count(*) from public.organizations where owner_id = new.owner_id) >= 5 then
        raise exception 'organization_limit' using errcode = 'P0001';
      end if;
    else
      new.owner_id := old.owner_id;
      if not public.is_admin() then
        new.verified := old.verified and new.name = old.name
          and new.website is not distinct from old.website;
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger organizations_protect
  before insert or update on public.organizations
  for each row execute function public.protect_organization();

-- Proyectos -------------------------------------------------------------------

create table public.projects (
  id bigint generated always as identity primary key,
  owner_id uuid references public.profiles (id) on delete set null,
  organization_id bigint references public.organizations (id) on delete set null,
  title text not null check (char_length(title) between 4 and 120),
  description text not null check (char_length(description) between 20 and 4000),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create index projects_status_idx on public.projects (status, created_at desc);
create index projects_owner_idx on public.projects (owner_id);
create index projects_organization_idx on public.projects (organization_id);
alter table public.projects enable row level security;
create policy "projects are public"
  on public.projects for select to anon, authenticated using (true);

create table public.project_skills (
  project_id bigint not null references public.projects (id) on delete cascade,
  skill_id bigint not null references public.skills (id) on delete cascade,
  min_level smallint not null default 3 check (min_level between 1 and 5),
  primary key (project_id, skill_id)
);

create index project_skills_skill_idx on public.project_skills (skill_id);
alter table public.project_skills enable row level security;
create policy "project skills are public"
  on public.project_skills for select to anon, authenticated using (true);

create table public.project_members (
  id bigint generated always as identity primary key,
  project_id bigint not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  message text check (char_length(message) <= 1000),
  status text not null default 'applied' check (status in ('applied', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique (project_id, user_id)
);

create index project_members_user_idx on public.project_members (user_id);
alter table public.project_members enable row level security;

-- Las postulaciones son privadas: las ven quien se postula y quien publica el proyecto.
create policy "applicants and owners read applications"
  on public.project_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid()))
  );

-- Certificaciones --------------------------------------------------------------

create table public.certifications (
  id bigint generated always as identity primary key,
  public_id uuid not null unique default gen_random_uuid(),
  project_id bigint not null references public.projects (id) on delete cascade,
  user_skill_id bigint not null references public.user_skills (id) on delete cascade,
  certifier_id uuid references public.profiles (id) on delete set null,
  organization_id bigint references public.organizations (id) on delete set null,
  level smallint not null check (level between 1 and 5),
  summary text not null check (char_length(summary) between 20 and 600),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (project_id, user_skill_id)
);

create index certifications_user_skill_idx on public.certifications (user_skill_id);
create index certifications_certifier_idx on public.certifications (certifier_id);
create index certifications_organization_idx on public.certifications (organization_id);
alter table public.certifications enable row level security;
create policy "certifications are public"
  on public.certifications for select to anon, authenticated using (true);

-- Todo cambio en proyectos pasa por estas funciones, que comprueban quién llama.

create function public.create_project(
  p_title text, p_description text, p_organization_id bigint, p_skill_ids bigint[], p_min_level smallint
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if coalesce(array_length(p_skill_ids, 1), 0) not between 1 and 8 then
    raise exception 'invalid_skills' using errcode = 'P0001';
  end if;
  if p_organization_id is not null and not exists (
    select 1 from public.organizations where id = p_organization_id and owner_id = auth.uid()
  ) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if (select count(*) from public.projects
      where owner_id = auth.uid() and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'project_limit' using errcode = 'P0001';
  end if;

  insert into public.projects (owner_id, organization_id, title, description)
    values (auth.uid(), p_organization_id, trim(p_title), trim(p_description))
    returning id into v_id;
  insert into public.project_skills (project_id, skill_id, min_level)
    select v_id, s.id, p_min_level from public.skills s
    where s.id = any (p_skill_ids) and s.status = 'approved';
  if not found then raise exception 'invalid_skills' using errcode = 'P0001'; end if;
  return v_id;
end;
$$;

create function public.apply_to_project(p_project_id bigint, p_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if not exists (select 1 from public.projects
                 where id = p_project_id and status = 'open' and owner_id <> auth.uid()) then
    raise exception 'not_open' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and username is not null) then
    raise exception 'need_username' using errcode = 'P0001';
  end if;
  if (select count(*) from public.project_members
      where user_id = auth.uid() and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'application_limit' using errcode = 'P0001';
  end if;
  insert into public.project_members (project_id, user_id, message)
    values (p_project_id, auth.uid(), nullif(trim(p_message), ''));
end;
$$;

create function public.withdraw_application(p_project_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.project_members
  where project_id = p_project_id and user_id = auth.uid() and status = 'applied';
$$;

create function public.decide_application(p_member_id bigint, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.project_members m
  set status = case when p_accept then 'accepted' else 'declined' end
  from public.projects p
  where m.id = p_member_id and p.id = m.project_id and p.owner_id = auth.uid() and m.status = 'applied';
  if not found then raise exception 'not_owner' using errcode = '42501'; end if;
end;
$$;

create function public.close_project(p_project_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.projects set status = 'closed', closed_at = now()
  where id = p_project_id and owner_id = auth.uid() and status = 'open';
  if not found then raise exception 'not_owner' using errcode = '42501'; end if;
end;
$$;

create function public.certify_contribution(
  p_member_id bigint, p_skill_id bigint, p_level smallint, p_summary text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_user uuid;
  v_user_skill bigint;
  v_public uuid;
begin
  select m.user_id into v_user
  from public.project_members m join public.projects p on p.id = m.project_id
  where m.id = p_member_id and m.status = 'accepted' and p.owner_id = auth.uid();
  if v_user is null then raise exception 'not_owner' using errcode = '42501'; end if;

  select p.* into v_project
  from public.projects p join public.project_members m on m.project_id = p.id
  where m.id = p_member_id;

  if not exists (select 1 from public.project_skills
                 where project_id = v_project.id and skill_id = p_skill_id) then
    raise exception 'invalid_skills' using errcode = 'P0001';
  end if;

  -- La persona se postuló a un proyecto con esta habilidad: si no la tenía, se agrega.
  insert into public.user_skills (user_id, skill_id, declared_level)
    values (v_user, p_skill_id, p_level)
    on conflict (user_id, skill_id) do nothing;
  select id into v_user_skill from public.user_skills where user_id = v_user and skill_id = p_skill_id;

  insert into public.certifications (project_id, user_skill_id, certifier_id, organization_id, level, summary)
    values (v_project.id, v_user_skill, auth.uid(), v_project.organization_id, p_level, trim(p_summary))
    returning public_id into v_public;
  return v_public;
end;
$$;

create function public.revoke_certification(p_public_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.certifications set revoked_at = now()
  where public_id = p_public_id and revoked_at is null
    and (certifier_id = auth.uid() or public.is_admin());
  if not found then raise exception 'not_owner' using errcode = '42501'; end if;
end;
$$;

revoke execute on function public.create_project(text, text, bigint, bigint[], smallint) from public, anon;
revoke execute on function public.apply_to_project(bigint, text) from public, anon;
revoke execute on function public.withdraw_application(bigint) from public, anon;
revoke execute on function public.decide_application(bigint, boolean) from public, anon;
revoke execute on function public.close_project(bigint) from public, anon;
revoke execute on function public.certify_contribution(bigint, bigint, smallint, text) from public, anon;
revoke execute on function public.revoke_certification(uuid) from public, anon;
grant execute on function public.create_project(text, text, bigint, bigint[], smallint) to authenticated;
grant execute on function public.apply_to_project(bigint, text) to authenticated;
grant execute on function public.withdraw_application(bigint) to authenticated;
grant execute on function public.decide_application(bigint, boolean) to authenticated;
grant execute on function public.close_project(bigint) to authenticated;
grant execute on function public.certify_contribution(bigint, bigint, smallint, text) to authenticated;
grant execute on function public.revoke_certification(uuid) to authenticated;

-- Confianza --------------------------------------------------------------------
-- Pesos: evidencia 5 (máx. 3), aval 10 × reputación × antigüedad, prueba 25 × nota,
-- certificación de proyecto 35 × antigüedad si la organización está verificada; si no,
-- pesa como un aval. Cada organización o persona que certifica cuenta una sola vez
-- por habilidad, y su certificación reemplaza al aval que haya dado.
-- El nivel queda verificado desde 40 puntos o con una organización verificada.

create or replace function public.recompute_user_skill(p_user_skill_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_skill bigint;
  v_evidence numeric := 0;
  v_external numeric := 0;
  v_level_weight numeric := 0;
  v_level_sum numeric := 0;
  v_test numeric := 0;
  v_test_level smallint;
  v_conf numeric;
  v_demonstrated boolean := false;
  r record;
  w numeric;
begin
  select user_id, skill_id into v_owner, v_skill from public.user_skills where id = p_user_skill_id;
  if v_owner is null then return; end if;

  select least(count(*), 3) * 5 into v_evidence from public.evidences where user_skill_id = p_user_skill_id;

  for r in
    with certs as (
      select distinct on (case when o.verified then 'org:' || o.id else 'person:' || c.certifier_id end)
        c.level, c.created_at, c.certifier_id as from_id, coalesce(o.verified, false) as verified_org
      from public.certifications c left join public.organizations o on o.id = c.organization_id
      where c.user_skill_id = p_user_skill_id and c.revoked_at is null
        and (o.verified or c.certifier_id is not null)
      order by case when o.verified then 'org:' || o.id else 'person:' || c.certifier_id end, c.created_at desc
    ), sources as (
      select level, created_at, from_id, verified_org from certs
      -- Quien ya certificó con una organización verificada no suma otra vez a título personal.
      where verified_org or not exists (select 1 from certs v where v.verified_org and v.from_id = certs.from_id)
      union all
      select e.level, e.created_at, e.endorser_id, false from public.endorsements e
      where e.user_skill_id = p_user_skill_id
        and not exists (select 1 from certs where certs.from_id = e.endorser_id)
    )
    select s.*,
      exists (select 1 from public.user_skills o
              where o.user_id = s.from_id and o.skill_id = v_skill and o.confidence >= 40) as expert,
      (exists (select 1 from public.endorsements back
               join public.user_skills bus on bus.id = back.user_skill_id
               where back.endorser_id = v_owner and bus.user_id = s.from_id)
       or exists (select 1 from public.certifications back
               join public.user_skills bus on bus.id = back.user_skill_id
               where back.certifier_id = v_owner and bus.user_id = s.from_id and back.revoked_at is null)
      ) as reciprocal
    from sources s
  loop
    w := case when r.verified_org then 35
              else 10 * case when r.reciprocal then 0.5 when r.expert then 1.5 else 1 end end
      * exp(-0.3 * extract(epoch from now() - r.created_at) / 31557600);
    v_demonstrated := v_demonstrated or r.verified_org;
    v_external := v_external + w;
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

  v_conf := least(100, round(v_evidence + v_external + v_test));

  update public.user_skills
  set confidence = v_conf,
      verified_level = case when (v_conf >= 40 or v_demonstrated) and v_level_weight > 0
                            then round(v_level_sum / v_level_weight) else null end
  where id = p_user_skill_id;
end;
$$;

create trigger certifications_recompute
  after insert or delete or update of revoked_at, organization_id, certifier_id on public.certifications
  for each row execute function public.on_validation_change();

-- Verificar una organización (o quitarle la verificación) recalcula lo que certificó.
create function public.on_organization_verified()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.verified is distinct from old.verified then
    perform public.recompute_user_skill(c.user_skill_id)
    from (select distinct user_skill_id from public.certifications where organization_id = new.id) c;
  end if;
  return null;
end;
$$;

revoke execute on function public.on_organization_verified() from public, anon, authenticated;

create trigger organizations_recompute
  after update of verified, name, website on public.organizations
  for each row execute function public.on_organization_verified();

-- Búsqueda por varias habilidades --------------------------------------------------
-- Devuelve, por persona que cumple todos los términos, su mejor habilidad para cada uno.

create function public.search_talent(p_terms text[], p_min smallint default 0)
returns table (user_id uuid, user_skill_ids bigint[], average_confidence numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  with terms as (
    select distinct lower(trim(t)) as term from unnest(p_terms[1:5]) t where char_length(trim(t)) >= 2
  ), best as (
    select distinct on (us.user_id, terms.term) us.user_id, terms.term, us.id, us.confidence
    from terms
    join public.skills s on s.status = 'approved'
      and (position(terms.term in lower(s.name_es)) > 0 or position(terms.term in lower(s.name_en)) > 0)
    join public.user_skills us on us.skill_id = s.id and us.confidence >= p_min
    join public.profiles p on p.id = us.user_id and p.username is not null
    order by us.user_id, terms.term, us.confidence desc, us.id
  )
  select best.user_id, array_agg(distinct best.id), round(avg(best.confidence))
  from best
  group by best.user_id
  having count(*) = (select count(*) from terms)
  order by 3 desc, 1
  limit 50;
$$;
