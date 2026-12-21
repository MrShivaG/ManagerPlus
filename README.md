# ManagerPlus

Multi-profile social media content management, bulk CSV scheduling, and automated publishing studio for **YouTube**, **Instagram Business (Reels)**, and **Facebook Pages**.

Designed to run lean on a **1 GB RAM / 2 vCPU / 30 GB VPS** (backend + media disk storage) paired with **MongoDB Atlas** and **Cloudflare Pages** (frontend).

---

## Features

- **Multi-Profile Workspace**: Manage multiple creator brands/profiles, each with its own YouTube channel, Instagram Business account, Facebook Page, timezone, and default growth settings.
- **Single-Owner Authentication**: Protected single-admin login backed by `scrypt` password hashing, HMAC-signed session tokens, and login rate limiting.
- **One-Click OAuth & Saved Meta Session**:
  - **YouTube**: Google OAuth 2.0 offline refresh tokens + resumable disk-stream video upload (`youtube.upload`).
  - **Meta (Facebook & Instagram)**: OAuth 2.0 upgraded to a 60-day long-lived user token saved encrypted on `AdminAccount`, so connecting additional profiles lets you pick another Facebook Page + linked Instagram account immediately without logging into Facebook again (with a manual **Re-authenticate** option anytime).
- **Direct Binary Publishing (Local & VPS)**:
  - YouTube resumable video upload from disk.
  - Instagram Reels uploaded directly from disk via Meta Resumable Upload (`rupload.facebook.com`).
  - Facebook Page videos and photos uploaded directly via `multipart/form-data`.
- **Automated Background Scheduler**: `node-cron` ticks every **15 seconds**, chronologically picking due scheduled posts using each profile's timezone and recording per-platform `PublishLog` entries.
- **CSV & Bulk Operations**: Standardized CSV template download & import (supporting platform-specific titles, descriptions, tags, visibilities, and schedules), bulk edit modal, bulk video/image upload + mapping, and single-entry drawer editor.
- **Light & Dark Glassmorphism UI**: Crisp light mode default with toggleable dark mode.

---

## Project Structure

```text
.
├── backend/                  # Express + TypeScript API & background scheduler
│   ├── src/
│   │   ├── config/           # Environment & MongoDB connection (SRV + DNS fallback)
│   │   ├── middleware/       # Auth guard
│   │   ├── models/           # AdminAccount, Profile, ContentEntry, PublishLog
│   │   ├── routes/           # auth, dashboard, entries, oauth, profiles
│   │   ├── services/         # csvParser, scheduler, publishOrchestrator, publishers/
│   │   └── utils/            # AES encryption & shared helpers
│   └── .env.example
├── frontend/                 # React + Vite + Tailwind CSS UI
│   ├── src/
│   │   ├── components/       # DashboardView, ContentView, ProfilesView, SettingsView, modals
│   │   ├── api.ts
│   │   └── App.tsx
│   └── .env.example
└── .gitignore
```

---

## Local Development

### Prerequisites
- Node.js `>= 20`
- MongoDB Atlas (or local MongoDB) connection string

### 1. Backend
```bash
cd backend
cp .env.example .env
# Set MONGODB_URI, TOKEN_ENCRYPTION_SECRET, and optional OAuth keys in .env
npm install
npm run dev
```
The API and 15-second scheduler start at `http://localhost:4005` (`GET /api/health`).

### 2. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
The UI starts at `http://localhost:5173`. On first launch, create the single owner username and password in the setup screen (or pre-seed via `ADMIN_USERNAME` / `ADMIN_PASSWORD` in `backend/.env`).

---

## Getting Google (YouTube) & Meta (Facebook / Instagram) Credentials

Replace `http://localhost:4005` below with your `PUBLIC_BACKEND_URL` (e.g. `https://api.yourdomain.com`) when deploying to production.

### 1. Google / YouTube Data API v3 Credentials

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Go to **APIs & Services → Library**, search for **YouTube Data API v3**, and click **Enable**.
3. Configure the **OAuth consent screen** (Google Auth Platform):
   - Choose **External** user type and fill in your App name, User support email, and Developer contact email.
   - Under **Data Access / Scopes**, add:
     - `https://www.googleapis.com/auth/youtube.upload`
     - `https://www.googleapis.com/auth/youtube.readonly`
     - `https://www.googleapis.com/auth/youtube`
   - Under **Audience / Test users**, add the Google account emails that own your YouTube channels.
   - *(Note: While the app is in **Testing** mode, Google refresh tokens expire after **7 days**; click **Publish App** in Production mode when ready for long-lived refresh tokens.)*
4. Go to **APIs & Services → Credentials → + Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized redirect URIs:
     ```text
     http://localhost:4005/api/oauth/youtube/callback
     ```
5. Copy the **Client ID** and **Client Secret** into `backend/.env`:
   ```env
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-client-secret
   GOOGLE_REDIRECT_URI=http://localhost:4005/api/oauth/youtube/callback
   ```
6. Restart the backend and click **Connect YouTube** inside ManagerPlus.

---

### 2. Meta (Facebook Pages & Instagram Business) Credentials

#### Prerequisites on Facebook & Instagram
- Switch each Instagram account to a **Professional (Business or Creator)** account and link it to a **Facebook Page** (Instagram App → **Settings → Business tools and controls / Linked Accounts** or Meta Business Suite).
- Ensure your Facebook profile has **Full Control** on every Page inside [Meta Business Suite](https://business.facebook.com/).

#### Create the Meta App
1. Open [Meta for Developers](https://developers.facebook.com/) → **My Apps → Create App**.
2. Choose **Business** (or select **Authenticate and request data from users with Facebook Login** / **Other → Business**).
3. In the left sidebar, go to **Use cases** (or **Add Product**):
   - Add **Facebook Login for Business** (or **Authenticate and request data from users with Facebook Login**) → click **Customize** / **Settings**.
   - Under **Valid OAuth Redirect URIs**, add:
     ```text
     http://localhost:4005/api/oauth/meta/callback
     ```
   - Enable these permissions/scopes in the use case (or via a **Facebook Login for Business Configuration**):
     - `pages_show_list`
     - `pages_read_engagement`
     - `pages_manage_posts`
     - `instagram_basic`
     - `instagram_content_publish`
     - `business_management`
   - *(Optional)* If your Meta App uses **Facebook Login for Business Configurations**, create a Configuration with the 6 scopes above and copy its Configuration ID into `META_LOGIN_CONFIG_ID`.
4. Go to **App settings → Basic** and copy **App ID** and **App secret** into `backend/.env`:
   ```env
   META_APP_ID=your-meta-app-id
   META_APP_SECRET=your-meta-app-secret
   META_LOGIN_CONFIG_ID=
   META_REDIRECT_URI=http://localhost:4005/api/oauth/meta/callback
   META_GRAPH_VERSION=v21.0
   ```
   *(Also add `http://localhost:5173` / your frontend domain in **App Domains** if Meta requests it, and add yourself/testers under **App roles** while the app is in Development mode.)*
5. Restart the backend, click **OAuth** on any profile in ManagerPlus, log into Facebook, and **select all Facebook Pages and Instagram accounts** you want to manage.
   - If a Page is missing later, open [Facebook Business Integrations](https://www.facebook.com/settings?tab=business_tools) → **View and edit** next to your app → check all Pages and Instagram accounts, then click **Re-authenticate** in the ManagerPlus Page picker modal.
   - *(Note: YouTube videos, Instagram Reels videos, and Facebook Page videos/photos upload directly from disk locally and on a VPS. Only Instagram **Image** posts require `PUBLIC_BACKEND_URL` to be a publicly reachable `https://` URL.)*

---

## Admin Password Reset

If you ever forget your single-owner admin password (without deleting your connected Profiles, Meta User session, or content entries):

```bash
cd backend
npm run build
npm run reset-admin -- "YourNewStrongPassword"
# Optional: also change username
npm run reset-admin -- "YourNewStrongPassword" "newusername"
```

---

## Production Deployment

1. **MongoDB Atlas Network Access:** Add your VPS public IP (or `0.0.0.0/0` if using a dynamic IP) under **Network Access** in MongoDB Atlas.
2. **Backend (VPS — `1 GB RAM / 2 vCPU / 30 GB Disk`):**
   ```bash
   cd backend
   npm install
   npm run build
   npm start   # runs: node --max-old-space-size=512 dist/server.js
   ```
   - Set `PUBLIC_BACKEND_URL=https://api.yourdomain.com`, `FRONTEND_URL=https://your-site.pages.dev`, `MONGODB_URI`, `TOKEN_ENCRYPTION_SECRET`, and OAuth env vars in `backend/.env`.
   - Keep the **same `TOKEN_ENCRYPTION_SECRET`** across migrations if you already saved YouTube/Meta OAuth tokens in MongoDB.
   - `GOOGLE_REDIRECT_URI` and `META_REDIRECT_URI` automatically default to `${PUBLIC_BACKEND_URL}/api/oauth/youtube/callback` and `${PUBLIC_BACKEND_URL}/api/oauth/meta/callback` unless explicitly overridden (remember to add those production URLs to Google Cloud & Meta App dashboards).

3. **Frontend (Cloudflare Pages):**
   - Root directory: `frontend`
   - Build command: `npm run build`
   - Output directory: `dist`
   - Environment variables: `VITE_API_BASE_URL=https://api.yourdomain.com` (and `VITE_STUDIO_API_KEY` if enabled on the backend).
