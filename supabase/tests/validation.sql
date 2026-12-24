-- Pruebas de las reglas de validación. Todo corre en una transacción que se deshace.
\set ON_ERROR_STOP on
begin;

create function pg_temp.be(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', case when p is null then '' else json_build_object('sub', p)::text end, true);
$$;
create function pg_temp.ok(p_cond boolean, p_name text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FALLA: %', p_name; end if;
  raise notice 'ok: %', p_name;
end $$;
create function pg_temp.fails(p_sql text, p_name text) returns void language plpgsql as $$
begin
  begin execute p_sql;
  exception when others then raise notice 'ok: % (%)', p_name, sqlerrm; return; end;
  raise exception 'FALLA, debió rechazarse: %', p_name;
end $$;

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
update public.profiles set username = 'ana_t' where id::text like '%a';
update public.profiles set username = 'beto_t' where id::text like '%b';
update public.profiles set username = 'caro_t' where id::text like '%c';
update public.profiles set username = 'admin_t', is_admin = true where id::text like '%d';
update private.app_secrets set sha256 = encode(extensions.digest('t', 'sha256'), 'hex') where name = 'grader';

select min(id) as s1, max(id) as s2 from public.skills \gset
\set ana '''00000000-0000-0000-0000-00000000000a'''
\set beto '''00000000-0000-0000-0000-00000000000b'''
\set caro '''00000000-0000-0000-0000-00000000000c'''
\set admin '''00000000-0000-0000-0000-00000000000d'''

set local role authenticated;

-- Integridad
select pg_temp.be(:ana);
insert into public.user_skills (user_id, skill_id, declared_level, confidence) values (:ana, :s1, 3, 99);
select pg_temp.ok((select confidence = 0 from public.user_skills where user_id = :ana), 'nadie fija su confianza');
update public.user_skills set skill_id = :s2, confidence = 90 where user_id = :ana;
select pg_temp.ok((select skill_id = :s1 and confidence = 0 from public.user_skills where user_id = :ana), 'una habilidad no se cambia por otra');
select id as us1 from public.user_skills where user_id = :ana \gset

select public.start_skill_test('t', :us1, 'es', 'tarea', 'rubrica') as t1 \gset
select pg_temp.fails('select rubric from public.skill_tests', 'la rúbrica no se lee');
select pg_temp.ok((select task = 'tarea' from public.skill_tests where id = :t1), 'la tarea sí se lee');
select pg_temp.fails(format('select public.get_skill_test_rubric(''x'', %s)', :t1), 'rúbrica sin token');
select pg_temp.ok(public.get_skill_test_rubric('t', :t1) = 'rubrica', 'rúbrica con token');
select public.start_skill_test('t', :us1, 'es', 'tarea', 'rubrica');
select public.start_skill_test('t', :us1, 'es', 'tarea', 'rubrica');
delete from public.user_skills where id = :us1;
insert into public.user_skills (user_id, skill_id, declared_level) values (:ana, :s1, 3);
select id as us1 from public.user_skills where user_id = :ana \gset
select pg_temp.fails(format('select public.start_skill_test(''t'', %s, ''es'', ''a'', ''b'')', :us1), 'reagregar no reinicia el límite');

-- Organización y proyecto
select pg_temp.be(:beto);
insert into public.organizations (name, website, verified) values ('Org Beto', 'https://beto.example', true);
select id as org from public.organizations where owner_id = :beto \gset
select pg_temp.ok((select not verified from public.organizations where id = :org), 'nadie se verifica solo');
select public.create_project('Proyecto de prueba', 'Una descripción suficientemente larga', :org, array[:s1, :s2]::bigint[], 3::smallint) as p1 \gset
select pg_temp.fails(format('select public.apply_to_project(%s, null)', :p1), 'no te postulas a tu proyecto');
select pg_temp.fails('insert into public.projects (owner_id, title, description) values (auth.uid(), ''directo'', ''una descripcion bastante larga'')', 'proyectos solo por función');

select pg_temp.be(:ana);
select pg_temp.fails(format('select public.create_project(''Suplantar'', ''Una descripción suficientemente larga'', %s, array[%s]::bigint[], 3::smallint)', :org, :s1), 'no publicas por otra organización');
select public.apply_to_project(:p1, 'hola');
select id as m1 from public.project_members where user_id = :ana \gset
select pg_temp.fails(format('select public.decide_application(%s, true)', :m1), 'no te aceptas solo');
select pg_temp.be(:caro);
select pg_temp.ok((select count(*) = 0 from public.project_members), 'postulaciones privadas');

select pg_temp.be(:beto);
select pg_temp.fails(format('select public.certify_contribution(%s, %s, 4::smallint, ''Entregó todo lo que se pidió'')', :m1, :s1), 'no se certifica sin aceptar');
select public.decide_application(:m1, true);
select public.certify_contribution(:m1, :s1, 4::smallint, 'Entregó todo lo que se pidió') as c1 \gset
select pg_temp.ok((select confidence = 10 and verified_level is null from public.user_skills where id = :us1), 'sin verificar pesa como aval');
insert into public.endorsements (user_skill_id, endorser_id, level, relationship) values (:us1, :beto, 5, 'manager');
select pg_temp.ok((select confidence = 10 from public.user_skills where id = :us1), 'certificar y avalar no suma doble');
select pg_temp.fails('insert into public.certifications (project_id, user_skill_id, certifier_id, level, summary) select project_id, user_skill_id, certifier_id, 5, summary from public.certifications', 'certificaciones solo por función');

select pg_temp.be(:admin);
update public.organizations set verified = true where id = :org;
select pg_temp.ok((select confidence = 35 and verified_level = 4 from public.user_skills where id = :us1), 'verificada pesa 35, verifica el nivel y recalcula');
select pg_temp.be(:ana);
insert into public.evidences (user_skill_id, user_id, url, title) values (:us1, :ana, 'https://a.example', 'Evidencia');
select pg_temp.ok((select confidence = 40 and verified_level = 4 from public.user_skills where id = :us1), 'certificación más evidencia valida el nivel');
select pg_temp.fails(format('select public.revoke_certification(%L)', :'c1'), 'la persona certificada no revoca');

-- Búsqueda
select pg_temp.ok((select count(*) = 1 from public.search_talent(array[(select name_es from public.skills where id = :s1)], 40::smallint)), 'busca una habilidad');
select pg_temp.ok((select count(*) = 0 from public.search_talent(array[(select name_es from public.skills where id = :s1), (select name_es from public.skills where id = :s2)], 0::smallint)), 'exige todas las habilidades');
select pg_temp.ok((select count(*) = 0 from public.search_talent(array['', ' '], 0::smallint)), 'sin términos no devuelve a nadie');

select pg_temp.be(:beto);
update public.organizations set name = 'Banco Famoso' where id = :org;
select pg_temp.ok((select not verified from public.organizations where id = :org), 'cambiar el nombre quita la verificación');
select pg_temp.ok((select confidence = 15 from public.user_skills where id = :us1), 'y baja lo certificado');
select public.revoke_certification(:'c1');
select pg_temp.ok((select confidence = 15 from public.user_skills where id = :us1), 'al revocar vuelve a contar el aval');
select public.close_project(:p1);
select pg_temp.be(:caro);
select pg_temp.fails(format('select public.apply_to_project(%s, null)', :p1), 'proyecto cerrado no recibe postulaciones');

-- Seguimiento de la prueba
select pg_temp.be(:beto);
insert into public.user_skills (user_id, skill_id, declared_level) values (:beto, :s2, 3);
select id as us2 from public.user_skills where user_id = :beto and skill_id = :s2 \gset
select public.start_skill_test('t', :us2, 'es', 'tarea', 'rubrica') as t2 \gset
select pg_temp.fails(format('select public.grade_skill_test(''t'', %s, 90::smallint, 4::smallint, ''x'')', :t2), 'no se califica sin seguimiento');
select public.ask_test_followup('t', :t2, 'mi respuesta', '¿por qué?');
reset role;
update public.skill_tests set followup_started_at = now() - interval '10 minutes' where id = :t2;
set local role authenticated;
select pg_temp.ok(public.save_test_followup('t', :t2, 'tarde') = '', 'seguimiento tarde queda vacío');
select public.grade_skill_test('t', :t2, 80::smallint, 4::smallint, 'bien');
select pg_temp.ok((select confidence = 20 from public.user_skills where id = :us2), 'la prueba suma');

-- GitHub, archivos, reportes
insert into public.evidences (user_skill_id, user_id, url, title) values (:us2, :beto, 'https://github.com/Beto/repo', 'Repo'), (:us2, :beto, 'https://github.com/beto-otro/repo', 'Ajeno');
select pg_temp.ok((select confidence = 30 from public.user_skills where id = :us2), 'evidencias sin confirmar');
select pg_temp.fails('insert into public.linked_accounts (user_id, provider, handle) values (auth.uid(), ''github'', ''beto'')', 'nadie se confirma solo');
select public.link_account('t', 'github', 'Beto');
select pg_temp.ok((select confidence = 33 from public.user_skills where id = :us2), 'solo la propia sube a 8');
insert into storage.objects (bucket_id, name) values ('evidence', '00000000-0000-0000-0000-00000000000b/a.png');
select pg_temp.fails('insert into storage.objects (bucket_id, name) values (''evidence'', ''00000000-0000-0000-0000-00000000000a/a.png'')', 'no subes a la carpeta de otra persona');
insert into public.reports (profile_id, reason) values (:ana, 'Motivo de prueba');
select pg_temp.ok((select count(*) = 0 from public.reports), 'reportes privados');

-- Borrar la cuenta de quien certificó con organización verificada conserva la credencial
select pg_temp.be(:ana);
select id as us1b from public.user_skills where user_id = :ana \gset
select pg_temp.be(:beto);
select public.create_project('Segundo proyecto', 'Una descripción suficientemente larga', :org, array[:s1]::bigint[], 3::smallint) as p2 \gset
select pg_temp.be(:ana);
select public.apply_to_project(:p2, null);
select id as m2 from public.project_members where user_id = :ana and project_id = :p2 \gset
select pg_temp.be(:beto);
select public.decide_application(:m2, true);
select public.certify_contribution(:m2, :s1, 5::smallint, 'Entregó todo lo que se pidió');
select pg_temp.be(:admin);
update public.organizations set verified = true where id = :org;
select pg_temp.be(:beto);
select public.delete_my_account();
select pg_temp.ok((select count(*) = 0 from public.profiles where id = :beto), 'la cuenta se borra');
select pg_temp.ok((select status = 'closed' and owner_id is null from public.projects where id = :p2), 'sus proyectos se cierran');
select pg_temp.ok((select confidence = 40 and verified_level = 5 from public.user_skills where id = :us1b), 'la certificación de la organización permanece');

-- Llave de firma
set local role anon;
select pg_temp.fails('select public.badge_signing_key(''x'')', 'llave sin token');
select pg_temp.ok(public.badge_signing_key('t') is null, 'sin llave todavía');
select pg_temp.ok(public.badge_signing_key('t', 'uno') = 'uno', 'guarda la primera');
select pg_temp.ok(public.badge_signing_key('t', 'dos') = 'uno', 'no la reemplaza');
select pg_temp.fails('select public.create_project(''Anónimo'', ''Una descripción suficientemente larga'', null, array[1]::bigint[], 3::smallint)', 'anónimo no publica');
rollback;
