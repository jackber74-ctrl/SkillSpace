# SkillSpace

Red para validar, consolidar, calificar y compartir habilidades reales.

## Stack

- Next.js (App Router) + TypeScript + Tailwind CSS
- next-intl: español (`/es`, por defecto) e inglés (`/en`)
- Próximamente: Supabase (base de datos, autenticación, archivos), Vercel (hosting), API de Claude (evaluación de pruebas)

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
