# ManagerPlus — Frontend

React + Vite + Tailwind CSS dashboard for **ManagerPlus** (multi-profile YouTube, Instagram Business Reels, and Facebook Pages content & upload scheduler).

## Cloudflare Pages Deployment

1. Connect this repository (`MrShivaG/ManagerPlus-frontend`) in **Cloudflare Workers & Pages**.
2. Build settings:
   - **Framework preset:** `Vite` (or `None`)
   - **Root directory:** *(leave blank / `/`)*
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. **Environment variables** (**Production** and **Preview**):
   - `VITE_API_BASE_URL` = `https://api.<your-domain>` *(your HTTPS backend URL, no trailing slash)*
   - `VITE_STUDIO_API_KEY` = *(optional, only if `STUDIO_API_KEY` is configured on the backend)*

> Whenever you update `VITE_*` variables in Cloudflare Pages, trigger a new deployment so Vite embeds the updated values into the static bundle.

## Local Development

```bash
cp .env.example .env
npm install
npm run dev
```

Runs at `http://localhost:5173` (defaulting to `VITE_API_BASE_URL=http://localhost:4005`).
