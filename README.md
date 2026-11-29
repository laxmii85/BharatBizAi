# BharatBiz AI — Integrated Frontend + Backend

This package combines the frontend you supplied (`frontend/`) with the FastAPI backend (`backend/`) and connects voice transcription to **local Whisper (faster-whisper)** and language understanding/business Q&A to **local Ollama**.

## Architecture

```text
Browser (React + Vite)
  ├─ Voice capture (MediaRecorder)
  │    └─ POST /api/voice/transcribe ──> faster-whisper (local model)
  │                                      └─ transcript
  │                                           └─ POST /api/voice/parse ──> Ollama JSON extraction
  │                                                                        └─ user reviews draft
  │                                                                             └─ confirm endpoint -> SQL database
  ├─ Advisor chat ──> POST /api/ai/query ──> database aggregates + Ollama answer
  └─ Khata / transactions / dashboard ──> FastAPI ──> SQLite (default)
```

## Included frontend modules

The supplied React app is preserved under `frontend/`: landing/login, voice assistant, dashboard, Khata, customers/suppliers, transactions, imports, insights, invoices, schemes, settings and profile screens. Its API service flags are enabled for the backend-supported authentication, profile, voice, AI, transactions, Khata and dashboard modules. Screens whose backend APIs are not yet implemented remain in prototype/mock mode (see limitations).

## Backend modules

- JWT-protected FastAPI service and per-business data scoping.
- Frontend-compatible demo OTP request/verify endpoints. OTP is returned as `demo_otp`; no SMS provider is configured.
- Business profile read/update.
- Party/Khata create/list/ledger.
- Transaction create/list and partial payment recording.
- Voice audio transcription using faster-whisper; transcript parsing using Ollama structured JSON; explicit draft confirmation/cancellation.
- Dashboard summary from stored records.
- Advisor Q&A using database aggregates as context for Ollama; deterministic fallback if Ollama is offline.
- CSV preview/import API exists in the backend, but the current frontend import adapter is left in mock mode because its column-mapping contract is not yet aligned.

## Prerequisites

- Python 3.11 (recommended)
- Node.js 20.19+ or 22.12+ for Vite 8
- Ollama installed and running locally
- Microphone permission; use `localhost` or HTTPS in the browser

## 1. Start Ollama

Install Ollama from https://ollama.com/download, then in a terminal:

```bash
ollama pull llama3.2:3b
ollama serve
```

Keep Ollama running on `http://localhost:11434`. You can choose another installed model by changing `OLLAMA_MODEL` in `backend/.env`. A larger model may give better extraction but requires more RAM/VRAM.

## 2. Start backend (Windows PowerShell)

```powershell
cd backend
py -3.11 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements-ai.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

If PowerShell blocks activation:
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.venv\Scripts\Activate.ps1
```

`requirements-ai.txt` installs faster-whisper. On first transcription, faster-whisper downloads the selected model (`small` by default); this can take time and requires internet once. For a lower-resource laptop, set `WHISPER_MODEL=base` or `tiny` in `backend/.env`. CPU int8 is configured by default. If you have compatible CUDA libraries and CTranslate2 setup, configure `WHISPER_DEVICE=cuda` and an appropriate compute type.

## 3. Start frontend

Open a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open the Vite URL printed in the terminal, normally http://localhost:5173.

## 4. First-run flow

1. Register/sign in through the frontend phone OTP flow. This build uses a **development OTP** returned by the API response; it does not send SMS. Use the displayed demo OTP.
2. Allow microphone permission.
3. Select Hindi, Gujarati or English and record a short business instruction.
4. Frontend sends the recording to `/api/voice/transcribe`.
5. Whisper returns the transcript; frontend sends it to `/api/voice/parse`.
6. Ollama attempts to extract transaction type, amount and party. Review the draft carefully, then confirm it to save.
7. Ask the advisor a question; backend sends only computed business aggregates and the question to Ollama.

## 5. Important API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/request-otp` | Generate development OTP |
| POST | `/api/auth/verify-otp` | Verify OTP and issue JWT |
| GET | `/api/auth/me` | Current user |
| GET/PUT | `/api/business-profile` | Business profile |
| GET/POST | `/api/parties` | List/create parties |
| GET | `/api/parties/{id}/ledger` | Party ledger |
| GET/POST | `/api/transactions` | List/create transactions |
| POST | `/api/transactions/{id}/payments` | Record payment |
| POST | `/api/voice/transcribe` | Whisper audio transcription |
| POST | `/api/voice/parse` | Ollama transaction extraction into draft |
| POST | `/api/voice/drafts/{id}/confirm` | Save reviewed voice draft |
| POST | `/api/voice/drafts/{id}/cancel` | Discard voice draft |
| GET | `/api/dashboard/summary` | Dashboard totals |
| POST | `/api/ai/query` | Ollama business Q&A |
| GET | `/health` | Backend health |

Swagger docs: http://127.0.0.1:8000/docs

## 6. Environment configuration

`backend/.env`:
- `DATABASE_URL=sqlite:///./bharatbiz.db`
- `SECRET_KEY`: replace with a long random value
- `OLLAMA_BASE_URL=http://localhost:11434`
- `OLLAMA_MODEL=llama3.2:3b`
- `WHISPER_MODEL=small` (try `base`/`tiny` for lower latency)
- `WHISPER_DEVICE=cpu`, `WHISPER_COMPUTE_TYPE=int8`

`frontend/.env` should have `VITE_API_BASE_URL=http://localhost:8000/api` and backend flags set to true for auth/profile/voice/AI/transactions/Khata/dashboard.

## 7. Security and production warnings

- Development OTP is returned to the client and is **not secure**. Replace with an SMS OTP provider and rate-limit requests before deployment.
- Whisper runs locally on the backend machine. Uploaded audio is temporarily written to a temp file and removed after transcription. Do not expose the development server publicly.
- Ollama runs locally; no cloud LLM API key is required. Business context is sent to the local Ollama service configured by `OLLAMA_BASE_URL`.
- The current voice parser is LLM-assisted, not guaranteed. It must remain a draft until the user confirms. Validate party identity and transaction type before saving real records.
- The current data model is an MVP ledger, not double-entry accounting. Dashboard margin is a rough proxy, not audited profit.
- SQLite + `create_all` is for development. Add Alembic migrations, PostgreSQL, backups, audit trail, idempotency, role-based authorization, rate limits, secure secrets and integration tests before production.
- Invoice, GST filing, compliance, scheme recommendations, XLSX/Tally import, advanced insights and full analytics remain unfinished or prototype-only in the supplied UI.

## Troubleshooting

- **Ollama connection refused:** run `ollama serve`, check `OLLAMA_BASE_URL`, and confirm `ollama list` includes the selected model.
- **Whisper unavailable:** install `pip install -r requirements-ai.txt`; first request downloads the model. Use `tiny` for smoke tests.
- **Microphone blocked:** use `localhost`/HTTPS and allow microphone access in browser settings.
- **CORS error:** add the frontend origin to `CORS_ORIGINS` in `backend/.env`, then restart FastAPI.
- **401 responses:** sign out and complete OTP sign-in again; the token is kept in frontend memory.
