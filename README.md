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

## Cómo se calcula la confianza

`public.recompute_user_skill` suma, con tope de 100: evidencias (5 c/u, máx. 3), avales (10 × reputación × antigüedad; ×1,5 si quien avala domina la habilidad, ×0,5 si es recíproco) y la mejor prueba (hasta 25). El nivel verificado aparece desde 40 puntos.

## Administración

Para volver admin a alguien: `update public.profiles set is_admin = true where username = '...';` desde el SQL Editor. El panel está en `/es/admin`.

## Desarrollo

```bash
npm install
npm run dev
```

Abre http://localhost:3000 (redirige a `/es`).

## Estructura

- `messages/` textos por idioma (`es.json`, `en.json`)
- `src/i18n/` configuración de idiomas y navegación
- `src/proxy.ts` detecta el idioma y redirige
- `src/app/[locale]/` páginas
