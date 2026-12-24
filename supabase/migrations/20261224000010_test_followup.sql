-- Pregunta de seguimiento: después de responder, la persona explica su propia respuesta
-- en pocos minutos. Así una respuesta copiada pesa menos.
alter table public.skill_tests
  add column followup_question text,
  add column followup_answer text,
  add column followup_started_at timestamptz,
  drop constraint skill_tests_status_check,
  add constraint skill_tests_status_check check (status in ('open', 'followup', 'graded', 'expired'));

grant select (followup_question, followup_answer, followup_started_at) on public.skill_tests to authenticated;

create function public.ask_test_followup(p_token text, p_test_id bigint, p_answer text, p_question text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_grader(p_token);
  update public.skill_tests
  set answer = p_answer, followup_question = p_question, followup_started_at = now(), status = 'followup'
  where id = p_test_id and user_id = auth.uid() and status = 'open'
    and created_at > now() - interval '3 hours';
  if not found then raise exception 'test_not_open' using errcode = 'P0001'; end if;
end;
$$;

-- La respuesta de seguimiento solo se guarda si llegó a tiempo (5 minutos más 30 segundos de margen).
create function public.save_test_followup(p_token text, p_test_id bigint, p_followup_answer text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_answer text;
begin
  perform private.check_grader(p_token);
  update public.skill_tests
  set followup_answer = coalesce(followup_answer,
    case when followup_started_at > now() - interval '330 seconds' then p_followup_answer else '' end)
  where id = p_test_id and user_id = auth.uid() and status = 'followup'
  returning followup_answer into v_answer;
  if not found then raise exception 'test_not_open' using errcode = 'P0001'; end if;
  return v_answer;
end;
$$;

drop function public.grade_skill_test(text, bigint, text, smallint, smallint, text);

create function public.grade_skill_test(
  p_token text, p_test_id bigint, p_score smallint, p_level smallint, p_feedback text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_grader(p_token);
  update public.skill_tests
  set score = p_score, level = p_level, feedback = p_feedback, status = 'graded', graded_at = now()
  where id = p_test_id and user_id = auth.uid() and status = 'followup' and followup_answer is not null;
  if not found then raise exception 'test_not_open' using errcode = 'P0001'; end if;
end;
$$;

revoke execute on function public.ask_test_followup(text, bigint, text, text) from public, anon;
revoke execute on function public.save_test_followup(text, bigint, text) from public, anon;
revoke execute on function public.grade_skill_test(text, bigint, smallint, smallint, text) from public, anon;
grant execute on function public.ask_test_followup(text, bigint, text, text) to authenticated;
grant execute on function public.save_test_followup(text, bigint, text) to authenticated;
grant execute on function public.grade_skill_test(text, bigint, smallint, smallint, text) to authenticated;
