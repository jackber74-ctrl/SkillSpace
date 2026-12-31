-- Comprueba los permisos con dos personas y un visitante. Se deshace al final.
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f neon/pruebas/permisos.sql
begin;
create function pg_temp.soy(p uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', p)::text, true) $$;
create function pg_temp.falla(q text) returns boolean language plpgsql as
  $$ begin execute q; return false; exception when insufficient_privilege or check_violation or raise_exception then return true; end $$;
create function pg_temp.ok(b boolean, que text) returns void language plpgsql as
  $$ begin if b is not true then raise exception 'FALLA: %', que using errcode = 'XX000'; end if; raise notice 'OK %', que; end $$;
insert into neon_auth."user" select * from jsonb_populate_recordset(null::neon_auth."user", (
  select jsonb_agg(jsonb_build_object('id', i, 'name', 'Prueba', 'email', i || '@example.com', 'emailVerified', true, 'createdAt', now(), 'updatedAt', now()))
  from unnest(array['00000000-0000-4000-8000-00000000000a','00000000-0000-4000-8000-00000000000b']) i));
insert into private.app_secrets values ('grader', encode(sha256('prueba'), 'hex')) on conflict (name) do update set sha256 = excluded.sha256;
insert into neon_auth.account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
  select gen_random_uuid(), 'x', p, '00000000-0000-4000-8000-00000000000a', 'x', now(), now() from unnest(array['credential','google']) p;

set local role authenticated;
select pg_temp.soy('00000000-0000-4000-8000-00000000000a');
insert into public.profiles (id, is_admin) values ('00000000-0000-4000-8000-00000000000a', true);
select pg_temp.ok(not is_admin, 'nadie se crea como administrador') from public.profiles where id = auth.uid();
update public.profiles set is_admin = true, username = 'prueba_a' where id = auth.uid();
select pg_temp.ok(not is_admin and username = 'prueba_a', 'edita su perfil pero no se hace administrador') from public.profiles where id = auth.uid();
select pg_temp.ok(pg_temp.falla($$insert into public.profiles (id) values ('00000000-0000-4000-8000-00000000000b')$$), 'no crea perfiles ajenos');
insert into public.user_skills (user_id, skill_id, declared_level, confidence) select auth.uid(), min(id), 4, 99 from public.skills;
select pg_temp.ok(confidence = 0, 'no escribe su propia confianza') from public.user_skills where user_id = auth.uid();
insert into public.evidences (user_skill_id, user_id, url, title) select id, user_id, 'https://example.com/a', 'Trabajo' from public.user_skills where user_id = auth.uid();
select pg_temp.ok(confidence = 5, 'la evidencia suma 5') from public.user_skills where user_id = auth.uid();
select pg_temp.ok(pg_temp.falla($$insert into public.endorsements (user_skill_id, endorser_id, level, relationship) select id, user_id, 5, 'other' from public.user_skills where user_id = auth.uid()$$), 'no se avala a sí misma');
select pg_temp.ok(pg_temp.falla($$select public.start_skill_test('otro', (select id from public.user_skills where user_id = auth.uid()), 'es', 't', 'r')$$), 'prueba con token falso rechazada');
select public.start_skill_test('prueba', (select id from public.user_skills where user_id = auth.uid()), 'es', 't', 'r') as t \gset
select public.grade_skill_test('prueba', :t, 'respuesta', 80::smallint, 4::smallint, 'bien');
select pg_temp.ok(confidence = 25, 'la prueba calificada suma') from public.user_skills where user_id = auth.uid();
select pg_temp.ok(pg_temp.falla('select * from private.app_secrets'), 'no lee secretos');

select pg_temp.soy('00000000-0000-4000-8000-00000000000b');
insert into public.profiles (id) values (auth.uid());
insert into public.endorsements (user_skill_id, endorser_id, level, relationship) select id, auth.uid(), 5, 'client' from public.user_skills where user_id = '00000000-0000-4000-8000-00000000000a';
select pg_temp.ok(confidence = 35, 'el aval de otra persona suma 10') from public.user_skills where user_id = '00000000-0000-4000-8000-00000000000a';
with x as (update public.profiles set bio = 'x' where id = '00000000-0000-4000-8000-00000000000a' returning 1) select pg_temp.ok(count(*) = 0, 'no edita perfiles ajenos') from x;
select pg_temp.ok(count(*) = 0, 'no ve pruebas ajenas') from public.skill_tests;
with x as (update public.skills set status = 'rejected' returning 1) select pg_temp.ok(count(*) = 0, 'no modera el catálogo') from x;

reset role;
select pg_temp.ok(array_agg("providerId") = '{google}', 'al entrar se borra una contraseña puesta por otra persona') from neon_auth.account where "userId" = '00000000-0000-4000-8000-00000000000a';

set local role anonymous;
select pg_temp.soy(null);
select pg_temp.ok(count(*) = 2, 'un visitante ve los perfiles') from public.profiles where username is null or username = 'prueba_a';
select pg_temp.ok(pg_temp.falla($$update public.profiles set bio = 'x'$$), 'un visitante no edita');
select pg_temp.ok(pg_temp.falla('select * from public.skill_tests'), 'un visitante no ve pruebas');
rollback;
