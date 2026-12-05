# Sabor Trujillano · Desayunos y Almuerzos

Web App móvil (PWA) en tiempo real para gestionar pedidos reservados de desayunos y almuerzos, cocina agrupada por plato, entregas (pagado o fiado), libreta de fiados y caja semanal (ingresos vs. egresos) para **Sabor Trujillano** (Zack & Medelin).

## Cuentas de acceso
- **Zack:** clave `1234` (entra directo a Menú / Pedidos)
- **Medelin:** clave `1234` (entra directo a Cocina en vivo)

## Desarrollo local
```bash
npm install
npm run dev
```

Variables necesarias en `.env` (ver `.env.example`):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

## Despliegue en Render (Static Site gratuito)
Configurado en `render.yaml`:
- **Build Command:** `npm ci && npm run build`
- **Publish Directory:** `dist`
- **Rewrite Rule:** `/*` → `/index.html`
- **Environment Variables:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
