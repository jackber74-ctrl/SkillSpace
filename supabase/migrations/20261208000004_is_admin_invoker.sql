-- profiles es de lectura pública, así que is_admin() no necesita SECURITY DEFINER.
alter function public.is_admin() security invoker;
