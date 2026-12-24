-- Integridad de la validación: una habilidad validada no se puede cambiar por otra,
-- la rúbrica no es visible para quien presenta la prueba y el límite de pruebas
-- sobrevive a quitar y volver a agregar la habilidad.

create or replace function public.protect_user_skill_scores()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.confidence := 0;
      new.verified_level := null;
    else
      new.user_id := old.user_id;
      new.skill_id := old.skill_id;
      new.confidence := old.confidence;
      new.verified_level := old.verified_level;
    end if;
  end if;
  return new;
end;
$$;

-- La rúbrica solo sale por la función con token del servidor.
revoke select on public.skill_tests from anon, authenticated;
grant select (id, user_skill_id, user_id, locale, task, answer, score, level, feedback, status, created_at, graded_at)
  on public.skill_tests to authenticated;

create function public.get_skill_test_rubric(p_token text, p_test_id bigint)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.check_grader(p_token);
  return (select rubric from public.skill_tests where id = p_test_id and user_id = auth.uid());
end;
$$;

revoke execute on function public.get_skill_test_rubric(text, bigint) from public, anon;
grant execute on function public.get_skill_test_rubric(text, bigint) to authenticated;

-- Registro de intentos por persona y habilidad, independiente de user_skills.
create table private.skill_test_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  skill_id bigint not null references public.skills (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index skill_test_attempts_idx on private.skill_test_attempts (user_id, skill_id, created_at);
create index skill_test_attempts_skill_idx on private.skill_test_attempts (skill_id);
alter table private.skill_test_attempts enable row level security;

insert into private.skill_test_attempts (user_id, skill_id, created_at)
select t.user_id, us.skill_id, t.created_at
from public.skill_tests t join public.user_skills us on us.id = t.user_skill_id;

create or replace function public.start_skill_test(
  p_token text, p_user_skill_id bigint, p_locale text, p_task text, p_rubric text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_skill bigint;
begin
  perform private.check_grader(p_token);
  -- El bloqueo evita que dos solicitudes simultáneas superen el límite.
  select skill_id into v_skill from public.user_skills
    where id = p_user_skill_id and user_id = auth.uid() for update;
  if v_skill is null then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if (select count(*) from private.skill_test_attempts
      where user_id = auth.uid() and skill_id = v_skill and created_at > now() - interval '30 days') >= 3 then
    raise exception 'test_limit' using errcode = 'P0001';
  end if;
  update public.skill_tests set status = 'expired'
    where user_skill_id = p_user_skill_id and status in ('open', 'followup');
  insert into private.skill_test_attempts (user_id, skill_id) values (auth.uid(), v_skill);
  insert into public.skill_tests (user_skill_id, user_id, locale, task, rubric)
    values (p_user_skill_id, auth.uid(), p_locale, p_task, p_rubric)
    returning id into v_id;
  return v_id;
end;
$$;
