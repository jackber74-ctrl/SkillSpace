-- Índices para llaves foráneas que señaló el asesor de rendimiento.
create index evidences_user_idx on public.evidences (user_id);
create index skill_tests_user_idx on public.skill_tests (user_id);
create index skills_proposed_by_idx on public.skills (proposed_by);
