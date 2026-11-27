# AI-Powered Supply Chain Risk Intelligence System

Full-stack ML-backed supply chain risk intelligence platform combining a scikit-learn prediction pipeline, FastAPI backend, and interactive React dashboard.

## Architecture & Team Boundaries

- **Person 1 (ML & Data)**: Owns `ml/` and `dataset/` (data preparation, feature engineering, training, evaluation, and serialized model artifacts).
- **Person 2 (Backend & Frontend)**: Owns `backend/` and `frontend/` (FastAPI API, React UI, risk visualizations, shipment intelligence, and management decision dashboard).
- **Integration Contract**: See [`ML_INTEGRATION_CONTRACT.md`](./ML_INTEGRATION_CONTRACT.md) and [`model_registry.json`](./model_registry.json) for the hot-swappable model schema and merge safety rules.

## Fresh Git Clone Setup

### 1. Clone the repository

```bash
git clone <repository-url>
cd ai-powered-supply-chain-risk-intelligence
```

### 2. Set up the Python backend environment

**Windows (PowerShell):**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

**macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 3. Install frontend dependencies

```bash
cd frontend
npm install
cd ..
```

### 4. Run the backend API

From the repository root (with `.venv` activated):

```bash
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

### 5. Run the frontend UI (in a second terminal)

```bash
cd frontend
npm run dev
```

Open the URL shown by Vite (default `http://localhost:5173`).

### 6. Build verification

```bash
cd frontend
npm run build
```

## Available API Endpoints

- `GET /health` — API health, active model metadata, and registry status
- `POST /predict` — Single shipment late-delivery risk prediction (13 features)
- `POST /simulate` — Baseline vs. scenario risk comparison (`risk_change_pp`)
- `GET /risk-summary` — Country, region, and overall risk distributions
- `GET /alerts` — Early warning alerts filtered by risk level / country / limit
- `GET /shipments/{order_id}` — Real Order ID lookup with line-item breakdown & guidance
- `GET /model/feature-importance` — Global feature importances from trained pipeline
- `GET /management-summary` — Order-level executive prioritization & KPI summary
