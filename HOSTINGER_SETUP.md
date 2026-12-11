# Deploying via Git on Hostinger Subdomain (`portal.renvoratech.com`)

This repository is set up for **Git deployment on Hostinger Business Plan (Node.js Web App)** with **MySQL (phpMyAdmin)**, **automatic database migrations**, and **persistent Hostinger SSD document storage**.

---

## Step 1: Push Your Code to GitHub

1. Initialize/commit your repository (make sure `.env`, `node_modules/`, and `uploads/` stay ignored by [.gitignore](.gitignore)):
   ```powershell
   git add .
   git commit -m "Prepare Renvora Tech portal for Hostinger Git deploy"
   git push origin main
   ```

---

## Step 2: Create MySQL Database in Hostinger hPanel

1. Go to **Hostinger hPanel -> Databases -> Management**.
2. Create a database & user (e.g., `u123456789_renvora`).
3. Save the **Database Name**, **Username**, **Password**, and **Host** (`localhost` or `127.0.0.1`).
4. *(Optional)* You can inspect tables anytime in **phpMyAdmin**, or import [backend/database/schema.sql](backend/database/schema.sql). Otherwise, the server automatically runs migrations on boot.

---

## Step 3: Create Persistent Upload Folder on Hostinger

1. Open **Hostinger hPanel -> Files -> File Manager**.
2. Create a folder **outside** your app deploy directory so redeployments never delete chat attachments:
   `/home/<your-hostinger-user>/renvora_uploads/chat`

---

## Step 4: Deploy via Git to a Subdomain of `renvoratech.com`

1. In **Hostinger hPanel -> Websites -> Add Website** (or **Node.js Apps** under your Business plan):
   - Choose **Node.js Web App**.
   - Select **Deploy from GitHub** and authorize/pick your repository & `main` branch.
   - **Domain / Subdomain:** Enter your subdomain, e.g. `portal.renvoratech.com` (or `team.renvoratech.com` / `hr.renvoratech.com`).
     - If `renvoratech.com` DNS is managed on Hostinger, Hostinger creates the DNS record + free SSL automatically.
     - If `renvoratech.com` DNS is external (e.g. Cloudflare/GoDaddy), add the `A` or `CNAME` record Hostinger shows for `portal` pointing to your Hostinger IP/target.
2. **Build & Startup Configuration (Root [package.json](package.json)):**
   - **Node.js Version:** `20.x` (or `18.x`)
   - **Build Command:** `npm run build` *(installs backend & frontend dependencies and builds `frontend/dist`)*
   - **Start Command / Entry File:** `npm start` (or `backend/server.js`)
3. **Add Environment Variables in Hostinger hPanel:**
   ```env
   NODE_ENV=production
   MYSQL_HOST=localhost
   MYSQL_PORT=3306
   MYSQL_USER=u123456789_renvora
   MYSQL_PASSWORD=YOUR_HOSTINGER_DB_PASSWORD
   MYSQL_DATABASE=u123456789_renvora
   MYSQL_AUTO_CREATE_DB=false
   JWT_SECRET=YOUR_LONG_RANDOM_SECRET
   UPLOAD_DIR=/home/<your-hostinger-user>/renvora_uploads/chat
   SERVE_FRONTEND=true
   CORS_ORIGIN=https://portal.renvoratech.com
   ```
4. Click **Deploy**. Hostinger will pull from Git, run `npm run build`, start `node backend/server.js`, execute all pending MySQL migrations (`schema_migrations`), and seed `admin@example.com` / `password`.

---

## Step 5: Verify & Future Updates

1. Check `https://portal.renvoratech.com/api/health` -> should return `{"message":"Server is running","database":"mysql","storageReady":true}`.
2. Open `https://portal.renvoratech.com` and log in with `admin@example.com` / `password`, then immediately change the password in **Settings -> Security & Password**.
3. **Future Updates:** Whenever you push code or new migration files (`backend/database/migrations/003_*.js`) to Git and click **Deploy** (or enable Hostinger Git auto-deploy webhook), Hostinger rebuilds and automatically migrates MySQL on restart.
