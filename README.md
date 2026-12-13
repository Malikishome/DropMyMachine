# DropMyMachine

A full-stack B2B marketplace connecting machine operators with location hosts. 
Instead of cold calling, operators browse verified listings posted by hotels, 
gyms, and retailers who want machines on their property.

## The Problem
Machine operators (vending, EV chargers, coffee kiosks) spend hours cold 
calling businesses to find placement locations. Businesses that want machines 
have no easy way to signal that — so both sides lose.

## The Solution
DropMyMachine flips the dynamic. Location hosts post what they want. 
Operators browse, filter, and send placement requests. No cold calling.

## Features
- Two user roles — operator and location owner with separate dashboards
- Location hosts can post machine placement listings
- Operators can browse and filter listings by city and machine type
- Request system with status tracking — pending, accepted, declined
- JWT-based authentication with role-based access control

## Tech Stack
- **Frontend:** React, Vite, Tailwind CSS, React Router
- **Backend:** Node.js, Express.js
- **Database:** PostgreSQL via Supabase
- **Authentication:** Supabase Auth
- **Deployment:** Vercel (frontend), Railway (backend)

## Getting Started

### Prerequisites
- Node.js v18+
- A Supabase account

### Installation

Clone the repository

```bash
git clone <repository-url>
cd DropMyMachine
```

Install each package from inside its own folder. There is no root-level install.

```bash
cd backend && npm install
cd ../client && npm install
```

Create `backend/.env` with `SUPABASE_URL` and `SUPABASE_ANON_KEY` from your Supabase project. `PORT` is optional and defaults to 3000. The client reads an optional `VITE_API_URL` and falls back to `http://localhost:3000`.

### Running

```bash
cd backend && npm run dev     # API with nodemon reload, http://localhost:3000
cd client && npm run dev      # Vite, http://localhost:5173
```

Use `npm start` in `backend/` to run without reload.

### Tests and build

```bash
cd backend && npm test
cd client && npm test
cd client && npm run build
```

### Deployment

The frontend deploys to Vercel and the backend to Railway. The repo holds the config
for both; creating the projects and setting their variables happens on each host.
Set up the backend first, because the client needs its public URL.

| | Backend (Railway) | Frontend (Vercel) |
|---|---|---|
| Root directory | `backend` | `client` |
| Install / build | default | `npm run build` (output `dist`) |
| Start | `npm start` | static |
| Config | `backend/railway.json` (health check on `/`) | `client/vercel.json` (routes every path to `index.html`) |
| Variables | `SUPABASE_URL`, `SUPABASE_ANON_KEY` (Railway sets `PORT` itself) | `VITE_API_URL` |

Set `VITE_API_URL` to the backend's public URL with no trailing slash. It is baked in at
build time, so set it before the first build and redeploy after changing it.

The `.env.example` file in each folder lists the variables with placeholder values.

Before launch: the API currently allows requests from any origin (`cors()` in
`backend/app.js`), and Row Level Security is still off in Supabase. Restrict both once
the frontend URL is known.
