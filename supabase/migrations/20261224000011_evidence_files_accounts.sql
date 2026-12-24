-- Evidencias en archivo: carpeta por persona, 20 MB por archivo, 30 archivos por persona.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidence', 'evidence', true, 20971520, array[
  'image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4', 'video/webm', 'video/quicktime'
]);

create function public.evidence_file_count()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) from storage.objects
  where bucket_id = 'evidence' and name like (select auth.uid())::text || '/%';
$$;
revoke execute on function public.evidence_file_count() from public, anon;
grant execute on function public.evidence_file_count() to authenticated;

create policy "people upload their evidence files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'evidence'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.evidence_file_count()) < 30
  );
create policy "people list their evidence files"
  on storage.objects for select to authenticated
  using (bucket_id = 'evidence' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));
create policy "people delete their evidence files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'evidence' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));

-- Cuentas externas confirmadas (GitHub). Las escribe el servidor después de comprobarlas.
create table public.linked_accounts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  provider text not null check (provider = 'github'),
  handle text not null check (handle ~ '^[a-z0-9-]{1,39}$'),
  verified_at timestamptz not null default now(),
  primary key (user_id, provider),
  unique (provider, handle)
);
alter table public.linked_accounts enable row level security;
create policy "linked accounts are public"
  on public.linked_accounts for select to anon, authenticated using (true);
create policy "people unlink their accounts"
  on public.linked_accounts for delete to authenticated using (user_id = (select auth.uid()));

create function public.link_account(p_token text, p_provider text, p_handle text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_grader(p_token);
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  -- Quien demuestra hoy el control de la cuenta la conserva.
  delete from public.linked_accounts where provider = p_provider and handle = lower(p_handle);
  insert into public.linked_accounts (user_id, provider, handle)
    values (auth.uid(), p_provider, lower(p_handle))
    on conflict (user_id, provider) do update set handle = excluded.handle, verified_at = now();
end;
$$;
revoke execute on function public.link_account(text, text, text) from public, anon;
grant execute on function public.link_account(text, text, text) to authenticated;

-- Confianza con autoría confirmada: única diferencia, el puntaje de evidencias.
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

  -- Las 3 mejores evidencias: 8 puntos si están en la cuenta de GitHub confirmada, 5 las demás.
  select coalesce(sum(points), 0) into v_evidence from (
    select case when exists (
      select 1 from public.linked_accounts a
      where a.user_id = v_owner and a.provider = 'github'
        and lower(e.url) ~ ('^https?://(www\.)?github\.com/' || a.handle || '(/|$)')
    ) then 8 else 5 end as points
    from public.evidences e where e.user_skill_id = p_user_skill_id
    order by points desc limit 3
  ) best;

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

create function public.on_linked_account_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.recompute_user_skill(us.id)
  from public.user_skills us
  where us.user_id = case when tg_op = 'DELETE' then old.user_id else new.user_id end;
  return null;
end;
$$;
revoke execute on function public.on_linked_account_change() from public, anon, authenticated;
create trigger linked_accounts_recompute
  after insert or update or delete on public.linked_accounts
  for each row execute function public.on_linked_account_change();

-- Reportes de contenido ---------------------------------------------------------
create table public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid default auth.uid() references public.profiles (id) on delete set null,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 1000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (reporter_id, profile_id)
);
create index reports_profile_idx on public.reports (profile_id);
alter table public.reports enable row level security;
create policy "people report profiles"
  on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and profile_id <> (select auth.uid()) and resolved_at is null);
create policy "admins read reports"
  on public.reports for select to authenticated using ((select public.is_admin()));
create policy "admins resolve reports"
  on public.reports for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Borrado de cuenta ----------------------------------------------------------------
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  update public.projects set status = 'closed', closed_at = now()
    where owner_id = auth.uid() and status = 'open';
  delete from auth.users where id = auth.uid();
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Los avales y certificaciones pierden peso con el tiempo: se recalcula todo cada domingo.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('recompute-confidence', '0 6 * * 0',
      'select public.recompute_user_skill(id) from public.user_skills');
  end if;
end;
$$;
