# Spendly — Control de Gastos

App de finanzas personales y empresariales. Maneja dos entornos (**persona natural** y **empresa** — preconfigurado con *Apolo Next SAC*), transacciones multi-moneda (PEN/USD), categorías, proyectos/consultorías/emprendimientos, presupuestos, analítica y exportación CSV.

## Stack

- **Backend:** FastAPI · Motor (MongoDB async) · Pydantic v2 · bcrypt
- **Frontend:** React 19 · CRA/craco · Tailwind · shadcn/ui · Recharts · sonner
- **Auth:** email + password (bcrypt) y Google OAuth (vía Emergent)
- **DB:** MongoDB

## Estructura

```
backend/
  server.py            # API FastAPI (una sola app)
  requirements.txt
frontend/
  src/
    App.js             # rutas
    components/        # Landing, Dashboard, TransactionForm, Analytics, ...
    components/ui/     # shadcn/ui
tests/
backend_test.py        # smoke test de la API
frontend_test.py       # checks básicos del frontend
.github/workflows/     # CI
```

## Setup local

### Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env    # editar
uvicorn server:app --reload --port 8000
```

`.env` requerido:

```
MONGO_URL=mongodb://localhost:27017
DB_NAME=spendly
CORS_ORIGINS=http://localhost:3000
```

### Frontend

```bash
cd frontend
yarn install
echo "REACT_APP_BACKEND_URL=http://localhost:8000" > .env
yarn start
```

## Conceptos

- **Workspace:** espacio de trabajo aislado. Cada usuario recibe al registrarse dos workspaces por defecto: **Personal** (tipo `personal`) y **Apolo Next SAC** (tipo `business`). Puede crear más. Las transacciones, categorías, actividades y presupuestos viven dentro de un workspace.
- **Actividad:** en workspaces `business`, cualquier transacción puede asociarse a una **actividad** — proyecto, emprendimiento o consultoría — con cliente, fechas y presupuesto estimado.
- **Presupuesto:** límite mensual/semanal por categoría y moneda dentro de un workspace.
- **Tipo de cambio:** cada workspace mantiene un tipo de cambio manual PEN↔USD para convertir totales en el dashboard.

## Endpoints principales

```
POST /api/auth/register           — email/password (password ≥ 6)
POST /api/auth/login
POST /api/auth/session            — canjear session_id de Google OAuth
GET  /api/auth/me
POST /api/auth/logout

GET/POST        /api/workspaces
PUT/DELETE      /api/workspaces/{id}
POST            /api/workspaces/{id}/switch
PUT             /api/workspaces/{id}/exchange-rate

GET/POST        /api/activities            — ?type=project|venture|consultancy
PUT/DELETE      /api/activities/{id}

GET/POST        /api/budgets
PUT/DELETE      /api/budgets/{id}

GET/POST        /api/categories
PUT/DELETE      /api/categories/{id}

GET/POST        /api/transactions          — filtros: type, currency, category, activity_id, start_date, end_date
PUT/DELETE      /api/transactions/{id}
GET             /api/transactions/export   — CSV

GET             /api/analytics/summary     — totales, por categoría, por fecha, por actividad
```

Todas las rutas protegidas requieren cookie `session_token` o header `Authorization: Bearer <token>`, y todas operan contra el **workspace activo** del usuario.

## Tests

```bash
# Backend smoke test (requiere la API corriendo)
python backend_test.py

# Frontend smoke test
python frontend_test.py
```

CI corre lint de backend (flake8) + build de frontend en cada push — ver `.github/workflows/ci.yml`.

## Deploy a producción

Lo mínimo para salir de preview a producción:

1. **MongoDB managed** (Atlas u otro). Apuntar `MONGO_URL` y `DB_NAME`.
2. **Backend:** contenedor/servicio (Fly.io, Render, Railway, ECS...). Exponer `uvicorn server:app` tras TLS. Env vars: `MONGO_URL`, `DB_NAME`, `CORS_ORIGINS` (dominio del frontend, sin wildcard).
3. **Frontend:** `yarn build` y servir `build/` desde Vercel/Netlify/Cloudflare Pages. Env var: `REACT_APP_BACKEND_URL` al dominio del backend.
4. **Cookies:** el backend ya emite `SameSite=None; Secure; HttpOnly`. Necesitas HTTPS en ambos dominios y el backend debe permitir el origen exacto del frontend en `CORS_ORIGINS`.
5. **Google OAuth:** el flow actual usa `auth.emergentagent.com`. Para una cuenta propia de Google Cloud, cambiar el bloque `/api/auth/session` y el botón de login por el flujo OAuth directo (client_id propio).
6. **Secretos:** no commitear `.env`. En prod, inyectar vía el panel del proveedor.

## Roadmap pendiente

- Transacciones recurrentes (suscripciones, sueldos mensuales)
- Adjuntar recibos (S3 o similar)
- Tipo de cambio automático (SUNAT / exchange API)
- Export PDF
- Notificaciones (email / push) al superar presupuesto
- App móvil / PWA offline

## Licencia

Privado — uso interno.
