# SkillSpace

Red para validar, consolidar, calificar y compartir habilidades reales.

## Stack

- Next.js (App Router) + TypeScript + Tailwind CSS
- next-intl: español (`/es`, por defecto) e inglés (`/en`)
- Supabase: base de datos con RLS y autenticación por enlace al correo (`supabase/migrations/`)
- Vercel: hosting; cada push a `main` publica en producción
- API de Claude (`claude-opus-5-5`): genera y califica las pruebas prácticas

## Variables de entorno

| Variable | Para qué |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave pública de Supabase |
| `SKILLSPACE_GRADER_TOKEN` | Token del servidor para crear y calificar pruebas; su hash vive en `private.app_secrets` |
| `ANTHROPIC_API_KEY` | Clave de la API de Claude; sin ella las pruebas con IA quedan desactivadas |
| `NEXT_PUBLIC_SITE_URL` | Opcional. Dominio público del sitio; aparece dentro de las credenciales firmadas, así que conviene fijarlo antes de emitirlas con un dominio propio |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Opcional. Correo de contacto de la página de privacidad |

## Cómo se calcula la confianza

`public.recompute_user_skill` suma, con tope de 100:

- Evidencias: 5 puntos cada una (8 si está en la cuenta de GitHub confirmada), máximo 3.
- Avales: 10 × reputación × antigüedad; ×1,5 si quien avala domina la habilidad, ×0,5 si es recíproco.
- Mejor prueba práctica: hasta 25. Incluye una pregunta de seguimiento con 5 minutos para contestar.
- Proyectos certificados: 35 si la organización está verificada; si no, valen como un aval.

El nivel verificado aparece desde 40 puntos o con una certificación de una organización verificada. Un trabajo semanal de `pg_cron` recalcula todo para aplicar la antigüedad.

## Credenciales

Cada certificación tiene página en `/es/credencial/[id]` y credencial Open Badges 3.0 firmada (VC-JWT, RS256) en `/api/credentials/[id]`. La clave se genera sola la primera vez y vive en `private.signing_keys`. Clave pública: `/api/issuer/key`. Revocaciones: `/api/issuer/status`.

## Administración

Para volver admin a alguien: `update public.profiles set is_admin = true where username = '...';` desde el SQL Editor. El panel está en `/es/admin`: habilidades propuestas, organizaciones por verificar y reportes.

## Desarrollo

```bash
npm install
npm run dev
```

Abre http://localhost:3000 (redirige a `/es`).

Para probar las reglas de la base en un Postgres local vacío:

```bash
createdb ss
for f in supabase/tests/local_setup.sql supabase/migrations/*.sql supabase/tests/validation.sql; do
  psql -v ON_ERROR_STOP=1 ss -f "$f"
done
```

## Estructura

- `messages/` textos por idioma (`es.json`, `en.json`)
- `src/i18n/` configuración de idiomas y navegación
- `src/proxy.ts` detecta el idioma y redirige
- `src/app/[locale]/` páginas
