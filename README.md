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

## OAuth Redirect URIs

Add these exact callback URLs to your developer consoles (replace `http://localhost:4005` with your `PUBLIC_BACKEND_URL` in production):

- **Google Cloud Console (YouTube Data API v3):**
  `http://localhost:4005/api/oauth/youtube/callback`
- **Meta App Dashboard (Facebook Login for Business / Instagram):**
  `http://localhost:4005/api/oauth/meta/callback`

---

## Production Deployment

1. **Backend (VPS — `1 GB RAM / 2 vCPU / 30 GB Disk`):**
   ```bash
   cd backend
   npm install
   npm run build
   npm start   # runs: node --max-old-space-size=512 dist/server.js
   ```
   Configure `PUBLIC_BACKEND_URL=https://api.yourdomain.com`, `FRONTEND_URL=https://your-site.pages.dev`, `MONGODB_URI`, `TOKEN_ENCRYPTION_SECRET`, and OAuth env vars in `backend/.env`.

2. **Frontend (Cloudflare Pages):**
   - Root directory: `frontend`
   - Build command: `npm run build`
   - Output directory: `dist`
   - Environment variables: `VITE_API_BASE_URL=https://api.yourdomain.com` (and `VITE_STUDIO_API_KEY` if enabled on the backend).
