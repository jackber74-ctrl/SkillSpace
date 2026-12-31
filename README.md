# SkillSpace

Red para validar, consolidar, calificar y compartir habilidades reales.

## Stack

- Next.js (App Router) + TypeScript + Tailwind CSS
- next-intl: español (`/es`, por defecto) e inglés (`/en`)
- Neon: Postgres con RLS a través de la Data API (`neon/`) y cuentas con Neon Auth (código de 6 dígitos al correo)
- Vercel: hosting; cada push a `main` publica en producción
- API de Claude (`claude-opus-5-5`): genera y califica las pruebas prácticas

## Variables de entorno

| Variable | Para qué |
| --- | --- |
| `SKILLSPACE_AUTH_URL` | Dirección de Neon Auth. Si falta, se usa `NEON_AUTH_BASE_URL`, que pone la integración de Vercel |
| `SKILLSPACE_DATA_API_URL` | Dirección de la Data API de Neon. Si falta, se usa `NEON_DATA_API_URL` |
| `NEON_AUTH_COOKIE_SECRET` | Texto aleatorio de 32 caracteres o más que firma las cookies |
| `SKILLSPACE_GRADER_TOKEN` | Token del servidor para crear y calificar pruebas; su hash vive en `private.app_secrets` |
| `ANTHROPIC_API_KEY` | Clave de la API de Claude; sin ella las pruebas con IA quedan desactivadas |

## Cómo se calcula la confianza

`public.recompute_user_skill` suma, con tope de 100: evidencias (5 c/u, máx. 3), avales (10 × reputación × antigüedad; ×1,5 si quien avala domina la habilidad, ×0,5 si es recíproco) y la mejor prueba (hasta 25). El nivel verificado aparece desde 40 puntos.

## Administración

Para volver admin a alguien: `update public.profiles set is_admin = true where username = '...';` desde el SQL Editor de Neon. El panel está en `/es/admin`.

## Base de datos

1. Crear la base en [Neon desde Vercel](https://vercel.com/marketplace/neon) con **Auth** encendido y activar la Data API con Neon Auth como proveedor.
2. Aplicar `neon/001_esquema.sql` y `neon/002_catalogo.sql`.
3. Guardar el hash del token de pruebas: `insert into private.app_secrets values ('grader', encode(sha256('TOKEN'), 'hex'));` con el mismo valor de `SKILLSPACE_GRADER_TOKEN`.
4. `neon/pruebas/permisos.sql` comprueba los permisos y deshace todo al terminar.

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
