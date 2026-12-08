-- Pruebas con IA: solo el servidor de SkillSpace (que conoce el token) puede
-- crear y calificar pruebas. El token se guarda como hash SHA-256.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.app_secrets (
  name text primary key,
  sha256 text not null
);

-- Hash del token SKILLSPACE_GRADER_TOKEN configurado en Vercel.
insert into private.app_secrets (name, sha256) values ('grader', '605190b0f14bdbb2d9fa9b71e1a2b6ea4281e2c6ba6cc3a8ca9e0911865bb53e');

create function private.check_grader(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from private.app_secrets
    where name = 'grader' and sha256 = encode(extensions.digest(p_token, 'sha256'), 'hex')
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

revoke execute on function public.start_skill_test(text, bigint, text, text, text) from public, anon;
revoke execute on function public.grade_skill_test(text, bigint, text, smallint, smallint, text) from public, anon;
grant execute on function public.start_skill_test(text, bigint, text, text, text) to authenticated;
grant execute on function public.grade_skill_test(text, bigint, text, smallint, smallint, text) to authenticated;
