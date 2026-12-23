# Fam Lineage & Union

A private, calm, living record of one extended fam and the families joined to it. Built without Docker, without external trackers, and without invented sample relatives.

## Running locally (No Docker)

1. Start the local PostgreSQL cluster (port `5433`, stored in `.pgdata/`):
   ```bash
   npm run db:start
   ```
2. Apply migrations and generate the Prisma client:
   ```bash
   npm run db:generate
   npm run db:deploy
   ```
3. Create the admin account:
   ```bash
   ADMIN_PASSWORD="YourPassword" npm run create-admin -- shaniamutesi01@gmail.com "Shania Mutesi"
   ```
4. Start the app:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

## Deploying to Vercel from GitHub

1. Push this repository to GitHub (`.gitignore` already excludes `.env`, `.pgdata/`, `data/`, `node_modules/`, and `.next/`).
2. Provision a managed PostgreSQL database (such as Neon or Supabase) and copy its `DATABASE_URL` (with `?sslmode=require`).
3. Import the GitHub repository in **Vercel** and set these **Environment Variables**:
   - `DATABASE_URL` — your PostgreSQL connection string
   - `BETTER_AUTH_SECRET` — random 32+ byte secret (`openssl rand -base64 32`)
   - `BETTER_AUTH_URL` — your production URL (e.g. `https://your-app.vercel.app`)
   - `FAMILY_STEWARD_CONTACT` — `+250 790 741 424 · shaniamutesi01@gmail.com`
4. Run database migrations and create your production admin account once against the production database:
   ```bash
   npx prisma migrate deploy
   ADMIN_PASSWORD="YourPassword" npx tsx scripts/create-admin.ts shaniamutesi01@gmail.com "Shania Mutesi"
   ```
5. Verify deployment health at `GET /api/health` (`{"ok":true,"database":"connected"}`).
