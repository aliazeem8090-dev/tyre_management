# Tire Stock Manager

Single-owner app to manage tire companies, sizes, stock, sales and profit.

- **Frontend:** plain HTML/CSS/JS in `public/` (no build step)
- **Backend:** Vercel serverless functions in `api/` (Node.js)
- **Database:** Postgres (free Neon database through Vercel)
- **Login:** one owner password, kept in an environment variable

Everything runs on free plans (Vercel Hobby + Neon Free).

```
tire-stock/
├─ public/
│  ├─ index.html      ← page + styles
│  └─ app.js          ← dashboard logic, talks to /api
├─ api/               ← each file = one endpoint on Vercel
│  ├─ login.js        POST   /api/login      { password }
│  ├─ logout.js       POST   /api/logout
│  ├─ state.js        GET    /api/state      → all companies, sizes, sales
│  ├─ companies.js    POST / PATCH / DELETE  /api/companies
│  ├─ sizes.js        POST / PATCH / DELETE  /api/sizes   (PATCH {id, delta} = +/- stock)
│  └─ sales.js        POST / DELETE          /api/sales   (delete = undo, stock returned)
├─ lib/
│  ├─ db.js           ← Postgres pool, table setup, getState()
│  ├─ auth.js         ← password check + signed session cookie
│  └─ http.js         ← error handling + input validation
├─ dev-server.js      ← runs the same app locally (no Vercel CLI needed)
├─ .env.example
└─ package.json
```

The tables are created automatically the first time the API runs, so there's no migration step.

---

## 1. Run it locally in VS Code

You need **Node.js 20 or newer** (`node -v` to check). Get it from nodejs.org if you don't have it.

1. Open the `tire-stock` folder in VS Code (File → Open Folder).
2. Open the terminal (`` Ctrl+` ``) and install dependencies:
   ```bash
   npm install
   ```
3. Create a free database first (step 2 below), or use any Postgres you have.
4. Copy `.env.example` to `.env` and fill it in:
   ```
   DATABASE_URL=postgresql://...your Neon connection string...
   OWNER_PASSWORD=pick-a-strong-password
   AUTH_SECRET=any-long-random-text-at-least-32-characters
   ```
   To generate a random secret:
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
5. Start it:
   ```bash
   npm run dev
   ```
6. Open http://localhost:3000 and log in with your `OWNER_PASSWORD`.

## 2. Create the free database (Neon)

**Option A — through Vercel (easiest, after step 3):** in your Vercel project go to
**Storage → Create Database → Neon (Serverless Postgres)**, choose the **Free** plan and connect it
to the project. Vercel adds `DATABASE_URL` to the project automatically. To use the same database
locally, copy `DATABASE_URL` from **Settings → Environment Variables** into your `.env`.

**Option B — directly:** sign up at neon.com (free plan), create a project, and copy the
connection string from the dashboard's **Connect** button. Paste it as `DATABASE_URL` in `.env`
and later in Vercel.

## 3. Deploy to Vercel (free)

1. Push the folder to a GitHub repo:
   ```bash
   git init
   git add .
   git commit -m "Tire Stock Manager"
   git branch -M main
   git remote add origin https://github.com/<you>/tire-stock.git
   git push -u origin main
   ```
   (`.env` and `node_modules` are in `.gitignore`, so your password is never uploaded.)
2. On vercel.com → **Add New → Project** → import the repo.
   Framework preset: **Other**. Leave the build and output settings empty. Vercel serves
   `public/` as the site and `api/` as the backend.
3. Before (or right after) the first deploy, add the environment variables under
   **Settings → Environment Variables**:
   - `OWNER_PASSWORD` — your login password
   - `AUTH_SECRET` — long random text (not the same as the password)
   - `DATABASE_URL` — added for you if you used Option A
4. **Redeploy** (Deployments → ⋯ → Redeploy) so the variables take effect.
5. Open your `https://<project>.vercel.app` URL and log in.

Every `git push` to `main` deploys a new version automatically.

---

## How it works

- **Stock can't go negative.** A sale reduces stock and records the sale in one database
  transaction, so two sales at the same moment can't both take the last tire.
- **Deleting a sale** (✕ in the sales history) returns those tires to stock.
- **Deleting a company** removes its sizes but **keeps its sales history**, so profit totals stay right.
- **Profit** uses the cost price at the moment of sale. Changing a size's cost later doesn't rewrite past profit.
- The **login cookie** is signed, HttpOnly and lasts 30 days. Changing `AUTH_SECRET` logs out every device.
- Low-stock warning shows at 4 or fewer tires. Change `LOW` at the top of `public/app.js`.

## Notes on the free plans

- Neon's free database **sleeps when unused** and wakes on the next request, so the first load
  after a quiet period can take a second or two longer. Data is not lost.
- Back up now and then: Neon dashboard → your project → **Backup & Restore**, or run
  `pg_dump "$DATABASE_URL" > backup.sql` if you have Postgres tools installed.
