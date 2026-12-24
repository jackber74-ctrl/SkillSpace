-- Llave con la que SkillSpace firma las credenciales verificables. La crea el servidor
-- la primera vez que firma y solo se lee con el token del servidor.
create table private.signing_keys (
  id smallint primary key default 1 check (id = 1),
  private_pem text not null,
  created_at timestamptz not null default now()
);
alter table private.signing_keys enable row level security;

-- Devuelve la llave guardada; si no hay, guarda la propuesta y la devuelve.
create function public.badge_signing_key(p_token text, p_new_pem text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_grader(p_token);
  if p_new_pem is not null then
    insert into private.signing_keys (private_pem) values (p_new_pem) on conflict (id) do nothing;
  end if;
  return (select private_pem from private.signing_keys where id = 1);
end;
$$;

revoke execute on function public.badge_signing_key(text, text) from public;
grant execute on function public.badge_signing_key(text, text) to anon, authenticated;
