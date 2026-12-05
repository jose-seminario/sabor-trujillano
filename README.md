# Zack & Medelin · Pedidos, Cocina y Fiados

Web App móvil (PWA) en tiempo real para gestionar pedidos reservados de desayunos y almuerzos, cocina agrupada por plato, entregas (pagado o fiado), libreta de fiados y caja semanal (ingresos vs. egresos).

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

## Subir a GitHub y desplegar gratis en Render (Static Site)
1. Crea un repositorio vacío en tu GitHub y enlázalo:
   ```bash
   git remote add origin https://github.com/TU_USUARIO/zack-medelin.git
   git push -u origin main
   ```
2. En [Render](https://render.com) elige **New + → Static Site** (o **Blueprint** usando `render.yaml`):
   - **Build Command:** `npm ci && npm run build`
   - **Publish Directory:** `dist`
   - **Rewrite Rule:** `/*` → `/index.html` (para evitar 404 al recargar)
3. Agrega estas **Environment Variables** en Render:
   - `VITE_SUPABASE_URL` = `https://gymzhhlukzmnbzgjfzxs.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = `sb_publishable_44C7_paT7S1vat0Q9LJPww_0ITTODi1`
