# BharatBiz AI — Frontend

Voice-first business assistant web app for Indian small business owners (React + Vite + Tailwind CSS).

## Excluded from Repository
The following generated/local folders are intentionally skipped via `.gitignore`:
- `node_modules/` — Installed locally via `npm install`
- `dist/` & `dist-ssr/` — Generated during `npm run build`

## Prerequisites
- Node.js (v18+ recommended; verified with v24)
- npm

## Setup & Run (Prototype / Mock Mode)
1. Clone the repository and checkout the branch:
   ```powershell
   git clone -b frontend-prototype https://github.com/manthanjain2107/BharatBiz-Ai.git
   cd BharatBiz-Ai
   ```
2. Install dependencies:
   ```powershell
   npm install
   ```
3. Ensure `.env` exists (if not present, copy from `.env.example`):
   ```powershell
   Copy-Item .env.example .env
   ```
4. Start the development server:
   ```powershell
   npm run dev
   ```
   Open `http://localhost:5173/` in your browser.

## Connecting to FastAPI Backend
Update `.env` with your FastAPI server URL and enable live modules as backend endpoints become ready:
- `VITE_API_BASE_URL=http://localhost:8000/api`
- Set `VITE_ENABLE_BACKEND_*=true` for each integrated service.

> Note: Do not commit real API keys or secrets into `.env`.

## Production Build
```powershell
npm run build
```
