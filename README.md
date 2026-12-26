# SeferNet — Hyper-Local Digital Neighborhood & Community Coordination Platform

**Initial Deployment Context:** Kebele 14, Bahir Dar, Ethiopia  
**Stack:** React Native + Expo + TypeScript (Frontend) • Python FastAPI + SQLAlchemy + Alembic (Backend) • PostgreSQL 17 (Database)

---

## Quick Start (Local Development)

### 1. Start PostgreSQL 17
Option A (Local PostgreSQL 17 cluster initialized in `backend/.pgdata` on port `5433`):
```powershell
.\backend\start_postgres.ps1
```
Option B (Docker Compose on port `5432`, update `DATABASE_URL` in `backend/.env` to port `5432`):
```powershell
docker compose up -d
```

### 2. Run Migrations & Seed Development Demo Data
```powershell
cd backend
.\venv\Scripts\python.exe -m alembic upgrade head
.\venv\Scripts\python.exe seed.py
# To wipe and reseed fresh demo data:
.\venv\Scripts\python.exe seed.py --reset
```
Demo login credentials are printed to the terminal and saved locally in `DEV_CREDENTIALS.local.txt` (gitignored).

### 3. Start the FastAPI Backend
```powershell
cd backend
.\venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```
- API Root: `http://127.0.0.1:8000`
- Swagger / OpenAPI Docs: `http://127.0.0.1:8000/docs`

### 4. Start the Expo / React Native Frontend
In a separate terminal:
```powershell
cd frontend
npm run web      # Mobile & Desktop Web preview
# or:
npm start        # Expo Go QR code for Android / iOS device
```
Set `EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:8000` if testing on a physical phone over Wi-Fi (by default, the client automatically derives the Expo host IP or uses `10.0.2.2:8000` on Android emulator and `http://localhost:8000` on Web).

### 5. Run Automated Tests
```powershell
cd backend
.\venv\Scripts\python.exe -m pytest -v -s
```
