# ML Integration Contract

## AI-Powered Supply Chain Risk Intelligence System

> Version: 1.0
> Last Updated: 2026-11-27
> Status: Active

This document defines the integration contract between:

- **Person 1** (ML/Model Training) — trains, evaluates, and delivers model artifacts
- **Person 2** (Frontend/Backend) — loads models, serves predictions, and renders the dashboard

Both parties must follow this contract so that work can proceed independently and merge via GitHub without breaking the application.

---

## 1. Model Architecture Overview

The system uses sklearn `Pipeline` objects that bundle preprocessing and classification into a single serializable artifact. The backend loads models via `joblib` and calls `predict_proba()` to obtain risk probabilities.

```
Pipeline
├── Step: "preprocessor" → ColumnTransformer
│   ├── "num" → SimpleImputer(median) → StandardScaler
│   └── "cat" → SimpleImputer(most_frequent) → OneHotEncoder(handle_unknown="ignore")
└── Step: "model" → Classifier (RandomForest / XGBoost / other)
```

**Critical rule**: The pipeline step names MUST be `"preprocessor"` and `"model"`. The backend accesses `model.named_steps["preprocessor"]` and `model.named_steps["model"]` for feature importance extraction.

---

## 2. Current Shipment Risk Model (Deployed)

### 2.1 Model File

| Property | Value |
|---|---|
| File | `ml/random_forest.pkl` |
| Format | joblib-serialized sklearn Pipeline |
| Algorithm | RandomForestClassifier (n_estimators=150, max_depth=15) |
| Target Variable | `Late_delivery_risk` (binary: 0 = on-time, 1 = late) |
| Training Data | `dataset/processed/shipment_model_data.csv` (172,765 rows) |
| Split Method | GroupShuffleSplit by Order Id (80/20, random_state=42) |

### 2.2 Input Features (13 features, exact order)

```python
FEATURES = [
    "Shipping Mode",                    # categorical
    "Days for shipment (scheduled)",    # numeric
    "Order Country",                    # categorical
    "Order Region",                     # categorical
    "Market",                           # categorical
    "Customer Segment",                 # categorical
    "Department Name",                  # categorical
    "Category Name",                    # categorical
    "Order Item Quantity",              # numeric
    "Order Item Product Price",         # numeric
    "Order Item Discount Rate",         # numeric
    "order_month",                      # numeric (1-12)
    "order_dayofweek"                   # numeric (0-6, Monday=0)
]
```

**Numeric features** (converted to float before inference):
```python
NUMERIC_FEATURES = [
    "Days for shipment (scheduled)",
    "Order Item Quantity",
    "Order Item Product Price",
    "Order Item Discount Rate",
    "order_month",
    "order_dayofweek"
]
```

**Categorical features** (remaining 7): Shipping Mode, Order Country, Order Region, Market, Customer Segment, Department Name, Category Name

### 2.3 Output Schema

The backend constructs prediction results from `predict_proba()`:

```json
{
    "prediction": 1,
    "risk_probability": 0.9489,
    "risk_percentage": 94.89,
    "threshold": 0.30,
    "risk_level": "High",
    "status": "Late Delivery Risk"
}
```

| Field | Type | Description |
|---|---|---|
| `prediction` | int (0 or 1) | 1 if risk_probability >= THRESHOLD |
| `risk_probability` | float | predict_proba output for class 1, rounded to 4 decimal places |
| `risk_percentage` | float | risk_probability × 100, rounded to 2 decimal places |
| `threshold` | float | Currently 0.30 |
| `risk_level` | string | "High" (≥0.70), "Medium" (0.30–0.6999), "Low" (<0.30) |
| `status` | string | "Late Delivery Risk" if prediction=1, else "Low Late Delivery Risk" |

### 2.4 Evaluation Metrics (Current Model)

| Model | Accuracy | Precision | Recall | F1 | ROC AUC |
|---|---|---|---|---|---|
| Logistic Regression | 0.6898 | 0.8656 | 0.5457 | 0.6694 | 0.7351 |
| **Random Forest** | **0.6918** | **0.8418** | **0.5719** | **0.6811** | **0.7366** |
| XGBoost | 0.6908 | 0.8575 | 0.5550 | 0.6738 | 0.7323 |

---

## 3. Model Delivery Specification

When Person 1 delivers a new or updated model, the following checklist must be satisfied:

### 3.1 Required Deliverables

| Item | Location | Description |
|---|---|---|
| Model file | `ml/<model_name>.pkl` | joblib-serialized sklearn Pipeline |
| Model config | `model_registry.json` | Updated entry in the registry (see Section 5) |
| Evaluation metrics | `dataset/processed/model_comparison.csv` | Updated CSV with Accuracy, Precision, Recall, F1, ROC_AUC |
| Feature importance | `dataset/processed/feature_importance.csv` | Updated CSV with Feature and Importance columns |

### 3.2 Pipeline Requirements

1. **Pipeline structure**: Must be `sklearn.pipeline.Pipeline` with exactly two named steps:
   - `"preprocessor"` — a `ColumnTransformer` handling numeric and categorical features
   - `"model"` — the classifier

2. **predict_proba support**: The classifier MUST implement `predict_proba()` returning `[P(class_0), P(class_1)]`.

3. **Feature order**: The preprocessor must accept columns in the exact order listed in `FEATURES` (Section 2.2). If features change, the `model_registry.json` must be updated AND Person 2 must be notified.

4. **OneHotEncoder**: Must use `handle_unknown="ignore"` to prevent crashes on unseen category values during inference.

5. **Serialization**: Use `joblib.dump(pipeline, path)` — not pickle.

### 3.3 Backwards Compatibility Rules

| Change Type | Breaking? | Action Required |
|---|---|---|
| Retrain same model with same features | No | Update .pkl file and metrics CSV |
| Change hyperparameters | No | Update .pkl file and metrics CSV |
| Switch algorithm (RF → XGBoost) | No | Update .pkl, metrics CSV, and model_registry.json `algorithm` |
| Add a feature | **YES** | Coordinate with Person 2; update FEATURES, registry, frontend form |
| Remove a feature | **YES** | Coordinate with Person 2; update FEATURES, registry, frontend form |
| Rename a feature | **YES** | Coordinate with Person 2; update FEATURES, registry, frontend form |
| Change target variable | **YES** | Coordinate with Person 2; update all endpoints and UI |
| Change Pipeline step names | **YES** | Coordinate with Person 2; backend depends on "preprocessor" and "model" |

---

## 4. Future Model Interfaces

The abstract describes five risk domains. Only Shipment Risk is currently implemented. The following interfaces are defined for future models. Person 1 should follow these schemas when delivering new models.

### 4.1 Supplier Risk Model (Future)

**Purpose**: Predict supplier disruption risk based on supplier performance, delivery history, and geographic factors.

| Property | Expected Value |
|---|---|
| File | `ml/supplier_risk.pkl` |
| Algorithm | RandomForest / XGBoost (Person 1's choice) |
| Target | `supplier_disruption_risk` (binary: 0 = reliable, 1 = disruption risk) |

**Expected Input Features** (Person 1 to finalize based on available data):
- Supplier country/region
- Historical on-time delivery rate
- Order volume
- Product category
- Lead time

**Output**: Same `predict_proba` structure — backend will apply the same threshold/level/status logic.

### 4.2 Inventory Risk Model (Future)

**Purpose**: Predict inventory stockout or overstock risk.

| Property | Expected Value |
|---|---|
| File | `ml/inventory_risk.pkl` |
| Algorithm | RandomForest / XGBoost (Person 1's choice) |
| Target | `inventory_risk` (binary: 0 = adequate, 1 = at risk) |

**Expected Input Features** (Person 1 to finalize):
- Product category
- Current stock level
- Reorder point
- Demand velocity
- Seasonality indicators

### 4.3 Weather Risk Model (Future)

**Purpose**: Assess weather-related disruption risk for shipment corridors.

| Property | Expected Value |
|---|---|
| File | `ml/weather_risk.pkl` |
| Algorithm | RandomForest / XGBoost (Person 1's choice) |
| Target | `weather_disruption_risk` (binary: 0 = clear, 1 = weather risk) |

**Expected Input Features** (Person 1 to finalize):
- Origin region
- Destination region
- Shipping mode
- Season/month
- Historical weather disruption frequency

### 4.4 News/External Event Risk Model (Future)

**Purpose**: Assess risk from external events (port closures, geopolitical events, natural disasters).

| Property | Expected Value |
|---|---|
| File | `ml/external_risk.pkl` |
| Algorithm | RandomForest / XGBoost (Person 1's choice) |
| Target | `external_event_risk` (binary: 0 = stable, 1 = event risk) |

**Expected Input Features** (Person 1 to finalize):
- Country/region
- Market
- Event category
- Historical event frequency

---

## 5. Model Registry

The file `model_registry.json` in the project root defines which models the backend should load and their configurations. See that file for the current registry entries.

**Person 1**: After training a new model, update the corresponding entry in `model_registry.json`.

**Person 2**: The backend reads this registry at startup. If a model file is missing, that model type degrades gracefully (the backend still serves other models).

---

## 6. Backend Integration Points

### 6.1 Current Endpoints

| Endpoint | Method | Model Used | Purpose |
|---|---|---|---|
| `/health` | GET | — | Health check, reports model loaded status |
| `/predict` | POST | shipment_risk | Single shipment risk prediction |
| `/simulate` | POST | shipment_risk | Compare baseline vs scenario (two predictions) |
| `/risk-summary` | GET | shipment_risk | Aggregate risk statistics across full dataset |
| `/alerts` | GET | shipment_risk | ML-scored early warning alerts |
| `/model/feature-importance` | GET | shipment_risk | Global feature importances from trained model |
| `/shipments/{order_id}` | GET | shipment_risk | Shipment lookup with risk assessment and recommendations |
| `/management-summary` | GET | shipment_risk | Executive decision dashboard metrics |

### 6.2 How the Backend Loads Models

```python
REGISTRY_PATH = BASE_DIR / "model_registry.json"
# Reads models.shipment_risk from model_registry.json at startup,
# falling back to ml/random_forest.pkl and the 13 default features if absent.
model = joblib.load(MODEL_PATH)
```

The backend loads the active `shipment_risk` model **once at startup** from `model_registry.json` (making model swaps hot-swappable via configuration without editing backend or frontend code). Future domains (`supplier_risk`, `inventory_risk`, `weather_risk`, `external_risk`) are tracked in `REGISTERED_MODELS` and degrade gracefully when disabled or absent. If the active `shipment_risk` model file is missing or corrupt, the server starts in degraded mode (`MODEL_LOADED = False`) and prediction endpoints return HTTP 503.

### 6.3 How Scoring Works

For single predictions (`/predict`, `/simulate`):
1. Build a 1-row DataFrame with all 13 features
2. Convert numeric features to float
3. Call `model.predict_proba(df)[0][1]` for P(late delivery)
4. Apply threshold logic and return result

For dataset scoring (`/risk-summary`, `/alerts`, `/shipments`, `/management-summary`):
1. Load `dataset/processed/shipment_model_data.csv` (once, cached)
2. Score all 172,765 rows with `model.predict_proba(X)[:, 1]`
3. Classify into risk levels using the same thresholds
4. Cache the scored DataFrame for reuse

---

## 7. Dataset Contract

### 7.1 Processed Dataset

| Property | Value |
|---|---|
| File | `dataset/processed/shipment_model_data.csv` |
| Rows | 172,765 |
| Columns | 15 (13 features + Order Id + Late_delivery_risk) |

### 7.2 Column Schema

| Column | Type | Role |
|---|---|---|
| Shipping Mode | string | Feature (categorical) |
| Days for shipment (scheduled) | int | Feature (numeric) |
| Order Country | string | Feature (categorical) |
| Order Region | string | Feature (categorical) |
| Market | string | Feature (categorical) |
| Customer Segment | string | Feature (categorical) |
| Department Name | string | Feature (categorical) |
| Category Name | string | Feature (categorical) |
| Order Item Quantity | int | Feature (numeric) |
| Order Item Product Price | float | Feature (numeric) |
| Order Item Discount Rate | float | Feature (numeric) |
| order_month | int (1-12) | Feature (numeric) |
| order_dayofweek | int (0-6) | Feature (numeric) |
| Order Id | int | Grouping key (not a feature) |
| Late_delivery_risk | int (0/1) | Target variable |

### 7.3 Raw Dataset

| File | Description |
|---|---|
| `dataset/raw/DataCoSupplyChainDataset.csv` | Original supply chain dataset |
| `dataset/raw/DescriptionDataCoSupplyChain.csv` | Column descriptions |

**Person 1** runs `ml/prepare_data.py` to produce the processed dataset from the raw data.

---

## 8. Person 1 Instructions

### What You Own
- `ml/` directory — all Python scripts and model files
- Model training, evaluation, and hyperparameter tuning
- Dataset preparation (`ml/prepare_data.py` → `dataset/processed/`)
- Model comparison analysis

### What You Must Follow
1. **Pipeline structure**: Always use `Pipeline([("preprocessor", ...), ("model", ...)])`
2. **Feature names**: Keep the exact 13 feature names unless coordinating a breaking change with Person 2
3. **Serialization**: Use `joblib.dump()` to save to `ml/<model_name>.pkl`
4. **Registry**: Update `model_registry.json` when delivering a new model
5. **Metrics**: Update `dataset/processed/model_comparison.csv` and `feature_importance.csv`
6. **Never modify**: `backend/`, `frontend/`, `model_registry.json` schema (only update values)

### Merge Safety
Before merging to main:
```bash
# 1. Verify your model loads correctly
python -c "import joblib; m = joblib.load('ml/random_forest.pkl'); print(m.named_steps.keys())"

# 2. Verify pipeline structure
python -c "import joblib; m = joblib.load('ml/random_forest.pkl'); print(type(m.named_steps['preprocessor'])); print(type(m.named_steps['model']))"

# 3. Verify predict_proba works
python -c "
import joblib, pandas as pd
m = joblib.load('ml/random_forest.pkl')
df = pd.read_csv('dataset/processed/shipment_model_data.csv', nrows=5)
features = ['Shipping Mode','Days for shipment (scheduled)','Order Country','Order Region','Market','Customer Segment','Department Name','Category Name','Order Item Quantity','Order Item Product Price','Order Item Discount Rate','order_month','order_dayofweek']
print(m.predict_proba(df[features])[:, 1])
"
```

---

## 9. Person 2 Instructions

### What You Own
- `backend/main.py` — FastAPI application, all endpoints, model loading logic
- `frontend/` — React application, dashboard, all UI components
- `model_registry.json` — schema definition (Person 1 updates values)

### What You Must Follow
1. **Never modify**: `ml/`, `dataset/`, `random_forest.pkl`, training scripts
2. **Model loading**: Read model path from `model_registry.json` (future) or hardcoded path
3. **Feature list**: Must match exactly what Person 1's model expects
4. **Threshold**: Currently 0.30 (adjustable in backend without model change)
5. **Risk levels**: High (≥0.70), Medium (0.30–0.6999), Low (<0.30) — defined in backend

### Merge Safety
Before merging to main:
```bash
# 1. Verify Person 1's files are untouched
git diff --stat -- ml/ dataset/

# 2. Build frontend
cd frontend && npm run build

# 3. Start backend and test endpoints
cd backend && python -m uvicorn main:app --host 0.0.0.0 --port 8000
# In another terminal:
curl http://127.0.0.1:8000/health
curl -X POST http://127.0.0.1:8000/predict -H "Content-Type: application/json" -d "{\"features\":{\"Shipping Mode\":\"Standard Class\",\"Days for shipment (scheduled)\":4,\"Order Country\":\"India\",\"Order Region\":\"South Asia\",\"Market\":\"Pacific Asia\",\"Customer Segment\":\"Consumer\",\"Department Name\":\"Fitness\",\"Category Name\":\"Sporting Goods\",\"Order Item Quantity\":1,\"Order Item Product Price\":100,\"Order Item Discount Rate\":0.05,\"order_month\":6,\"order_dayofweek\":3}}"
```

---

## 10. GitHub Workflow

### Branch Strategy
- Person 1 works on: `feature/ml-*` branches (e.g., `feature/ml-xgboost-tuning`)
- Person 2 works on: `feature/frontend-*`, `feature/backend-*`, `feature/phase-*` branches
- Both merge to: `main`

### Merge Conflict Prevention
- Person 1 ONLY modifies files in `ml/` and `dataset/processed/`
- Person 2 ONLY modifies files in `backend/` and `frontend/` and project-root configs
- If Person 1 changes features → Person 2 must be notified BEFORE merging
- Both should run the merge safety checks from Sections 8 and 9 before merging

### Post-Merge Verification
After any merge to main:
```bash
git pull origin main
cd backend && python -m uvicorn main:app --port 8000 &
cd frontend && npm run dev &
# Verify all tabs load, predictions work, alerts load
```
