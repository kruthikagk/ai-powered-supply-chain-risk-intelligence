import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel


# ---------------------------------------------------------
# MODEL REGISTRY & CONFIGURATION
# ---------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[1]
REGISTRY_PATH = BASE_DIR / "model_registry.json"

DEFAULT_FEATURES = [
    "Shipping Mode",
    "Days for shipment (scheduled)",
    "Order Country",
    "Order Region",
    "Market",
    "Customer Segment",
    "Department Name",
    "Category Name",
    "Order Item Quantity",
    "Order Item Product Price",
    "Order Item Discount Rate",
    "order_month",
    "order_dayofweek",
]

DEFAULT_NUMERIC_FEATURES = [
    "Days for shipment (scheduled)",
    "Order Item Quantity",
    "Order Item Product Price",
    "Order Item Discount Rate",
    "order_month",
    "order_dayofweek",
]

DEFAULT_THRESHOLD = 0.30
DEFAULT_MODEL_FILE = "ml/random_forest.pkl"
DEFAULT_DATASET_FILE = "dataset/processed/shipment_model_data.csv"

ALGORITHM_DISPLAY_NAMES = {
    "RandomForestClassifier": "Random Forest",
    "XGBClassifier": "XGBoost",
    "LogisticRegression": "Logistic Regression",
}


def _load_model_registry() -> dict[str, Any]:
    """Load model_registry.json if present; return empty dict on fallback."""
    if not REGISTRY_PATH.exists():
        return {}
    try:
        with REGISTRY_PATH.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        return data if isinstance(data, dict) else {}
    except Exception as registry_err:
        print(f"WARNING: Could not parse model_registry.json: {registry_err}")
        return {}


_REGISTRY_DATA = _load_model_registry()
_REGISTRY_MODELS = _REGISTRY_DATA.get("models", {}) if isinstance(_REGISTRY_DATA.get("models"), dict) else {}
_SHIPMENT_CFG = _REGISTRY_MODELS.get("shipment_risk", {}) if isinstance(_REGISTRY_MODELS.get("shipment_risk"), dict) else {}

MODEL_PATH = BASE_DIR / _SHIPMENT_CFG.get("file", DEFAULT_MODEL_FILE)
DATASET_PATH = BASE_DIR / (_SHIPMENT_CFG.get("dataset") or DEFAULT_DATASET_FILE)
FEATURES = list(_SHIPMENT_CFG.get("features") or DEFAULT_FEATURES)
NUMERIC_FEATURES = list(_SHIPMENT_CFG.get("numeric_features") or DEFAULT_NUMERIC_FEATURES)
THRESHOLD = float(_SHIPMENT_CFG.get("threshold", DEFAULT_THRESHOLD))

_RAW_ALGORITHM = _SHIPMENT_CFG.get("algorithm") or "RandomForestClassifier"
ACTIVE_MODEL_NAME = ALGORITHM_DISPLAY_NAMES.get(_RAW_ALGORITHM, str(_RAW_ALGORITHM))

try:
    model = joblib.load(MODEL_PATH)
    MODEL_LOADED = True
except Exception as model_load_error:
    model = None
    MODEL_LOADED = False
    print(f"WARNING: Could not load model: {model_load_error}")

# Track all configured risk domain models from model_registry.json so future models
# (supplier_risk, inventory_risk, weather_risk, external_risk) degrade gracefully.
REGISTERED_MODELS: dict[str, dict[str, Any]] = {}
_DOMAIN_PIPELINES: dict[str, Any] = {}
for domain_key, cfg in _REGISTRY_MODELS.items():
    if not isinstance(cfg, dict):
        continue
    rel_file = cfg.get("file")
    enabled = bool(cfg.get("enabled", False))
    loaded = False
    status_note = "disabled"
    if domain_key == "shipment_risk":
        loaded = MODEL_LOADED
        status_note = "loaded" if MODEL_LOADED else "missing_or_invalid_artifact"
    elif enabled and rel_file:
        candidate = BASE_DIR / rel_file
        if candidate.exists():
            try:
                _DOMAIN_PIPELINES[domain_key] = joblib.load(candidate)
                loaded = True
                status_note = "ready"
            except Exception as err:
                status_note = f"load_error: {err}"
        else:
            status_note = "artifact_not_found"
    REGISTERED_MODELS[domain_key] = {
        "enabled": enabled,
        "loaded": loaded,
        "file": rel_file,
        "algorithm": cfg.get("algorithm"),
        "target_variable": cfg.get("target_variable"),
        "status": status_note,
    }


# ---------------------------------------------------------
# APP
# ---------------------------------------------------------

app = FastAPI(
    title="Supply Chain Risk Intelligence API",
    version="1.1",
    description=(
        "AI-powered supply chain risk intelligence. "
        "Uses a trained Random Forest model to predict late-delivery risk."
    )
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:5175",
        "http://127.0.0.1:5175",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------
# SCHEMAS
# ---------------------------------------------------------

class ShipmentInput(BaseModel):
    features: dict[str, Any]


class SimulationInput(BaseModel):
    baseline: dict[str, Any]
    scenario: dict[str, Any]


# ---------------------------------------------------------
# HELPERS
# ---------------------------------------------------------

def _require_model():
    """Raise a 503 if the model failed to load at startup."""
    if not MODEL_LOADED or model is None:
        raise HTTPException(
            status_code=503,
            detail="ML model is not available. Contact the system administrator."
        )


def _validate_features(values: dict) -> list[str]:
    """Return list of missing feature names."""
    return [f for f in FEATURES if f not in values]


def _run_prediction(values: dict) -> dict:
    """
    Build a DataFrame from the feature values and return
    the prediction result dict. Raises HTTPException on error.
    """
    missing = _validate_features(values)

    if missing:
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Missing required features",
                "missing_features": missing
            }
        )

    try:
        row = {feature: values[feature] for feature in FEATURES}

        for feature in NUMERIC_FEATURES:
            try:
                row[feature] = float(row[feature])
            except (ValueError, TypeError):
                raise HTTPException(
                    status_code=400,
                    detail={
                        "message": f"Invalid numeric value for feature '{feature}'",
                        "feature": feature,
                        "received": str(row[feature])
                    }
                )

        input_df = pd.DataFrame([row], columns=FEATURES)

        probability = float(model.predict_proba(input_df)[0][1])

        prediction = int(probability >= THRESHOLD)

        status = "Late Delivery Risk" if prediction == 1 else "Low Late Delivery Risk"

        if probability >= 0.70:
            risk_level = "High"
        elif probability >= 0.30:
            risk_level = "Medium"
        else:
            risk_level = "Low"

        return {
            "prediction": prediction,
            "risk_probability": round(probability, 4),
            "risk_percentage": round(probability * 100, 2),
            "threshold": THRESHOLD,
            "risk_level": risk_level,
            "status": status
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="An unexpected error occurred during prediction. Please try again."
        )


# ---------------------------------------------------------
# ROUTES
# ---------------------------------------------------------

@app.get("/")
def home():
    return {
        "message": "Supply Chain Risk API is running",
        "version": "1.1",
        "docs": "/docs"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy" if MODEL_LOADED else "degraded",
        "model_loaded": MODEL_LOADED,
        "model": ACTIVE_MODEL_NAME,
        "threshold": THRESHOLD,
        "features": len(FEATURES),
        "registry_loaded": bool(_REGISTRY_DATA),
        "registered_models": REGISTERED_MODELS,
    }


@app.post("/predict")
def predict(data: ShipmentInput):
    _require_model()
    return _run_prediction(data.features)


# ---------------------------------------------------------
# SCENARIO SIMULATION
# ---------------------------------------------------------

@app.post("/simulate")
def simulate(data: SimulationInput):
    """
    Run two predictions — one for the baseline shipment and one
    for the modified scenario shipment — then return a structured
    comparison showing risk change in percentage points.

    This does NOT retrain the model. It calls predict_proba twice.
    """
    _require_model()

    baseline_result = _run_prediction(data.baseline)
    scenario_result = _run_prediction(data.scenario)

    baseline_pct = baseline_result["risk_percentage"]
    scenario_pct = scenario_result["risk_percentage"]
    risk_change = round(scenario_pct - baseline_pct, 2)

    return {
        "baseline": baseline_result,
        "scenario": scenario_result,
        "risk_change_pp": risk_change,
        "risk_change_direction": (
            "increase" if risk_change > 0
            else "decrease" if risk_change < 0
            else "no_change"
        ),
        "note": (
            "Risk change is expressed in percentage points, "
            "not relative percentage."
        )
    }


# ---------------------------------------------------------
# CACHED DATASET & SCORING
# ---------------------------------------------------------

_SCORED_DATASET_CACHE: pd.DataFrame | None = None


def _get_scored_dataset() -> pd.DataFrame:
    """
    Load and score the processed shipment dataset in-memory once.
    Reused across /risk-summary and /alerts for high responsiveness
    without repeated 172k-row model scoring.
    """
    global _SCORED_DATASET_CACHE

    if _SCORED_DATASET_CACHE is not None:
        return _SCORED_DATASET_CACHE

    _require_model()

    data_path = DATASET_PATH

    if not data_path.exists():
        raise HTTPException(
            status_code=404,
            detail=(
                "Processed dataset not found at "
                f"dataset/processed/shipment_model_data.csv. "
                "Please ensure the data preparation step has been run."
            )
        )

    df = pd.read_csv(data_path)

    # Select features matching model training
    X = df[FEATURES].copy()

    # Convert numeric columns safely
    for feature in NUMERIC_FEATURES:
        X[feature] = pd.to_numeric(X[feature], errors="coerce").fillna(0)

    # Compute risk probabilities using the pre-trained Random Forest model
    probabilities = model.predict_proba(X)[:, 1]

    df["risk_probability"] = probabilities
    df["risk_percentage"] = probabilities * 100

    # Classify into risk levels using the exact project definitions:
    # 0 - 29.99% = Low, 30 - 69.99% = Medium, 70 - 100% = High
    df["risk_level"] = pd.cut(
        probabilities,
        bins=[-1.0, 0.30, 0.70, 1.0],
        labels=["Low", "Medium", "High"]
    )

    _SCORED_DATASET_CACHE = df
    return _SCORED_DATASET_CACHE


# ---------------------------------------------------------
# RISK SUMMARY
# ---------------------------------------------------------

@app.get("/risk-summary")
def risk_summary():
    _require_model()

    try:
        df = _get_scored_dataset()

        # -------------------------------------------------
        # COUNTRY SUMMARY
        # -------------------------------------------------
        country_summary = (
            df.groupby("Order Country", dropna=False)
            .agg(
                shipments=("Order Country", "size"),
                average_risk=("risk_percentage", "mean"),
                high_risk_shipments=(
                    "risk_level",
                    lambda x: (x == "High").sum()
                )
            )
            .reset_index()
        )

        # -------------------------------------------------
        # REGION SUMMARY
        # -------------------------------------------------
        region_summary = (
            df.groupby("Order Region", dropna=False)
            .agg(
                shipments=("Order Region", "size"),
                average_risk=("risk_percentage", "mean"),
                high_risk_shipments=(
                    "risk_level",
                    lambda x: (x == "High").sum()
                )
            )
            .reset_index()
        )

        # -------------------------------------------------
        # OVERALL STATISTICS
        # -------------------------------------------------
        total_shipments = len(df)
        high_risk = int((df["risk_level"] == "High").sum())
        medium_risk = int((df["risk_level"] == "Medium").sum())
        low_risk = int((df["risk_level"] == "Low").sum())
        overall_risk = float(df["risk_percentage"].mean())

        return {
            "overall_risk": round(overall_risk, 2),
            "shipments": total_shipments,
            "risk_distribution": {
                "high": high_risk,
                "medium": medium_risk,
                "low": low_risk
            },
            "countries": [
                {
                    "country": row["Order Country"],
                    "shipments": int(row["shipments"]),
                    "average_risk": round(float(row["average_risk"]), 2),
                    "high_risk_shipments": int(row["high_risk_shipments"])
                }
                for _, row in country_summary.iterrows()
            ],
            "regions": [
                {
                    "region": row["Order Region"],
                    "shipments": int(row["shipments"]),
                    "average_risk": round(float(row["average_risk"]), 2),
                    "high_risk_shipments": int(row["high_risk_shipments"])
                }
                for _, row in region_summary.iterrows()
            ]
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to process risk summary. Please check the dataset."
        )


# ---------------------------------------------------------
# EARLY WARNING ALERTS
# ---------------------------------------------------------

@app.get("/alerts")
def get_alerts(
    limit: int = 20,
    risk_level: str = "High",
    country: str | None = None
):
    """
    Returns real ML-backed early warning alerts for shipments exceeding risk thresholds.
    Prioritizes High Risk (predicted late delivery risk >= 70%).
    All records come directly from the processed dataset evaluated with the trained Random Forest model.
    Contains strictly shipment/order-level attributes (Order Id, country, region, shipping mode, days).
    No supplier data is fabricated.
    """
    _require_model()

    try:
        df = _get_scored_dataset()

        filtered_df = df

        # Filter by risk level (High: >= 70%, Medium: 30-69.99%, Low: <30%, All)
        if risk_level and risk_level.lower() != "all":
            level_clean = risk_level.capitalize()
            if level_clean in ["High", "Medium", "Low"]:
                filtered_df = filtered_df[filtered_df["risk_level"] == level_clean]

        # Optional filter by country
        if country and country.strip():
            filtered_df = filtered_df[
                filtered_df["Order Country"].astype(str).str.lower() == country.strip().lower()
            ]

        # Sort strictly descending by risk probability (highest risk first)
        sorted_df = filtered_df.sort_values(by="risk_probability", ascending=False)
        total_matching = len(sorted_df)

        capped_limit = min(max(1, limit), 100)
        top_alerts = sorted_df.head(capped_limit)

        alerts = []
        for _, row in top_alerts.iterrows():
            prob = float(row["risk_probability"])
            pred = int(prob >= THRESHOLD)
            alerts.append({
                "order_id": int(row["Order Id"]) if pd.notnull(row["Order Id"]) else None,
                "country": str(row["Order Country"]),
                "region": str(row["Order Region"]),
                "shipping_mode": str(row["Shipping Mode"]),
                "scheduled_days": int(row["Days for shipment (scheduled)"]) if pd.notnull(row["Days for shipment (scheduled)"]) else 0,
                "risk_probability": round(prob, 4),
                "risk_percentage": round(prob * 100, 2),
                "risk_level": str(row["risk_level"]),
                "status": "Late Delivery Risk" if pred == 1 else "On-Time Expected"
            })

        return {
            "threshold": THRESHOLD,
            "high_risk_threshold": 0.70,
            "filter": {
                "risk_level": risk_level,
                "country": country,
                "limit": capped_limit
            },
            "total_alerts": total_matching,
            "alerts": alerts
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to load early warning alerts. Please check the dataset."
        )


# ---------------------------------------------------------
# MODEL FEATURE IMPORTANCE
# ---------------------------------------------------------

@app.get("/model/feature-importance")
def feature_importance():
    """
    Returns global feature importances from the trained Random Forest model.

    IMPORTANT: This is model-level (global) feature importance.
    It describes which features the model relies on most across all predictions.
    It does NOT explain any specific individual shipment prediction.

    No model retraining occurs here. This reads the already-trained model.
    """
    _require_model()

    try:
        # The model is a Pipeline with named steps
        preprocessor = model.named_steps["preprocessor"]
        classifier = model.named_steps["model"]

        feature_names = preprocessor.get_feature_names_out()
        if hasattr(classifier, "feature_importances_"):
            importances = classifier.feature_importances_
        elif hasattr(classifier, "coef_"):
            importances = np.abs(np.ravel(classifier.coef_))
        else:
            raise HTTPException(
                status_code=500,
                detail="Loaded classifier does not expose feature_importances_ or coef_."
            )

        result = sorted(
            [
                {
                    "feature": str(name),
                    "importance": round(float(imp), 6)
                }
                for name, imp in zip(feature_names, importances)
            ],
            key=lambda x: x["importance"],
            reverse=True
        )

        return {
            "model": ACTIVE_MODEL_NAME,
            "importance_type": "model_level_global",
            "note": (
                "These are global feature importances from the trained model. "
                "They indicate which features the model uses most across all data, "
                "not why any single shipment received a particular prediction."
            ),
            "features": result[:20]
        }

    except KeyError as error:
        raise HTTPException(
            status_code=500,
            detail=(
                f"Model structure error: {error}. "
                "The model may not have named_steps (expected a Pipeline)."
            )
        )

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to extract feature importances from the model."
        )


# ---------------------------------------------------------
# SHIPMENT SEARCH & DETAIL INTELLIGENCE (Phase 6 & 7)
# ---------------------------------------------------------

def generate_risk_recommendations(shipment: dict, risk: dict, items: list) -> dict:
    """
    Generate actionable risk intelligence and rule-based operational guidance
    based on the predicted risk level and available shipment parameters.
    No fabricated causal claims or non-existent fields are used.
    """
    prob = risk.get("probability", 0.0)
    pct = risk.get("percentage", 0.0)
    level = risk.get("level", "Low")
    mode = shipment.get("shipping_mode", "Standard Class")
    days = shipment.get("scheduled_days", 0)
    country = shipment.get("country", "")
    region = shipment.get("region", "")
    item_count = len(items)

    recommendations = []

    if prob >= 0.70:
        priority = "High"
        recommendations.append({
            "action": "Prioritize Shipment Monitoring",
            "detail": f"Flag order for immediate operational tracking; predicted late-delivery risk is high ({pct}%).",
            "category": "Monitoring",
            "urgency": "Immediate"
        })
        recommendations.append({
            "action": "Review Delivery Window",
            "detail": f"Validate the {days}-day scheduled window against regional dispatch capacity for {country}.",
            "category": "Schedule",
            "urgency": "Immediate"
        })
        recommendations.append({
            "action": "Destination Corridor Check",
            "detail": f"Verify routing and handoff status for {country} ({region}).",
            "category": "Logistics",
            "urgency": "Standard"
        })
        if item_count > 1:
            recommendations.append({
                "action": "Coordinate Multi-Item Fulfillment",
                "detail": f"Ensure all {item_count} line items are packed and dispatched together to avoid multi-package delivery splits.",
                "category": "Fulfillment",
                "urgency": "Standard"
            })
        if mode in ["First Class", "Same Day"]:
            recommendations.append({
                "action": "Expedited Service Validation",
                "detail": f"Expedited service mode ({mode}) requires prioritized carrier handoff to preserve promised delivery speed.",
                "category": "Logistics",
                "urgency": "Immediate"
            })
    elif prob >= 0.30:
        priority = "Medium"
        recommendations.append({
            "action": "Closer Shipment Tracking",
            "detail": f"Maintain active tracking; risk score ({pct}%) exceeds the 30% late-delivery decision threshold.",
            "category": "Monitoring",
            "urgency": "Standard"
        })
        recommendations.append({
            "action": "Verify Scheduled Timeline",
            "detail": f"Confirm the scheduled {days}-day delivery window aligns with carrier pickup times.",
            "category": "Schedule",
            "urgency": "Standard"
        })
        recommendations.append({
            "action": "Monitor Destination Milestones",
            "detail": f"Track milestone check-ins upon arrival in {region}.",
            "category": "Logistics",
            "urgency": "Routine"
        })
        if item_count > 1:
            recommendations.append({
                "action": "Consolidate Multi-Item Packing",
                "detail": f"Verify all {item_count} items are processed in a single dispatch batch.",
                "category": "Fulfillment",
                "urgency": "Routine"
            })
    else:
        priority = "Low"
        recommendations.append({
            "action": "Standard Monitoring",
            "detail": f"Continue standard operational tracking; predicted late-delivery risk ({pct}%) is within the low threshold (<30%).",
            "category": "Monitoring",
            "urgency": "Routine"
        })
        recommendations.append({
            "action": "Routine Schedule Execution",
            "detail": f"Proceed with standard {days}-day delivery protocol via {mode}.",
            "category": "Schedule",
            "urgency": "Routine"
        })

    operational_signals = {
        "risk_score": f"{pct}%",
        "risk_level": level,
        "priority": priority,
        "shipping_mode": mode,
        "scheduled_days": days,
        "destination_country": country,
        "destination_region": region,
        "item_count": item_count,
        "customer_segment": shipment.get("customer_segment", "Consumer"),
        "signal_summary": (
            f"{priority} Priority: {pct}% predicted risk for {mode} delivery to {country} ({days} days scheduled, {item_count} item{'s' if item_count > 1 else ''})."
        )
    }

    return {
        "priority": priority,
        "operational_signals": operational_signals,
        "recommendations": recommendations,
        "note": (
            "These recommendations provide transparent operational guidance based on the Random Forest "
            "predicted risk and available dataset attributes. They represent operational best practices, "
            "not deterministic causal claims."
        )
    }


@app.get("/shipments/{order_id}")
def get_shipment(order_id: int):
    """
    Lookup a shipment by its real Order Id from the processed dataset.
    Returns shipment details along with ML risk assessment, operational signals,
    and actionable risk recommendations.
    If the order contains multiple line items, all items are included
    without discarding records.
    """
    _require_model()

    if order_id <= 0:
        raise HTTPException(
            status_code=400,
            detail="Order Id must be a positive integer."
        )

    try:
        df = _get_scored_dataset()

        order_rows = df[df["Order Id"] == order_id]

        if order_rows.empty:
            raise HTTPException(
                status_code=404,
                detail=f"Shipment with Order Id {order_id} was not found"
            )

        # Primary row for common shipment metadata
        first_row = order_rows.iloc[0]

        # Calculate average / primary risk across items in this order
        mean_prob = float(order_rows["risk_probability"].mean())
        mean_pct = round(mean_prob * 100, 2)
        pred = int(mean_prob >= THRESHOLD)

        if mean_prob >= 0.70:
            risk_level = "High"
        elif mean_prob >= 0.30:
            risk_level = "Medium"
        else:
            risk_level = "Low"

        status = "Late Delivery Risk" if pred == 1 else "On-Time Expected"

        # Line items breakdown
        items = []
        for idx, (_, r) in enumerate(order_rows.iterrows()):
            item_prob = float(r["risk_probability"])
            items.append({
                "item_index": idx + 1,
                "department": str(r["Department Name"]),
                "category": str(r["Category Name"]),
                "quantity": int(r["Order Item Quantity"]) if pd.notnull(r["Order Item Quantity"]) else 1,
                "product_price": round(float(r["Order Item Product Price"]), 2) if pd.notnull(r["Order Item Product Price"]) else 0.0,
                "discount_rate": round(float(r["Order Item Discount Rate"]), 4) if pd.notnull(r["Order Item Discount Rate"]) else 0.0,
                "risk_probability": round(item_prob, 4),
                "risk_percentage": round(item_prob * 100, 2),
                "risk_level": str(r["risk_level"])
            })

        shipment_data = {
            "shipping_mode": str(first_row["Shipping Mode"]),
            "scheduled_days": int(first_row["Days for shipment (scheduled)"]) if pd.notnull(first_row["Days for shipment (scheduled)"]) else 0,
            "country": str(first_row["Order Country"]),
            "region": str(first_row["Order Region"]),
            "market": str(first_row["Market"]),
            "customer_segment": str(first_row["Customer Segment"]),
            "department": str(first_row["Department Name"]),
            "category": str(first_row["Category Name"]),
            "quantity": int(first_row["Order Item Quantity"]) if pd.notnull(first_row["Order Item Quantity"]) else 1,
            "product_price": round(float(first_row["Order Item Product Price"]), 2) if pd.notnull(first_row["Order Item Product Price"]) else 0.0,
            "discount_rate": round(float(first_row["Order Item Discount Rate"]), 4) if pd.notnull(first_row["Order Item Discount Rate"]) else 0.0,
            "order_month": int(first_row["order_month"]) if pd.notnull(first_row["order_month"]) else 1,
            "order_dayofweek": int(first_row["order_dayofweek"]) if pd.notnull(first_row["order_dayofweek"]) else 0
        }

        risk_data = {
            "probability": round(mean_prob, 4),
            "percentage": mean_pct,
            "level": risk_level,
            "prediction": pred,
            "status": status,
            "threshold": THRESHOLD
        }

        # Generate Phase 7 Actionable Risk Intelligence
        intel = generate_risk_recommendations(shipment_data, risk_data, items)

        return {
            "order_id": int(order_id),
            "item_count": len(order_rows),
            "priority": intel["priority"],
            "shipment": shipment_data,
            "items": items,
            "risk": risk_data,
            "operational_signals": intel["operational_signals"],
            "recommendations": intel["recommendations"],
            "intelligence_note": intel["note"]
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to retrieve shipment information for Order Id {order_id}."
        )


# ---------------------------------------------------------
# MANAGEMENT DECISION DASHBOARD & RISK PRIORITIZATION (Phase 8)
# ---------------------------------------------------------

_MANAGEMENT_SUMMARY_CACHE = None


def _calculate_management_summary(scored_df: pd.DataFrame) -> dict:
    """
    Computes executive decision metrics distinguishing unique orders from line-item records.
    Implements rule-based country & regional risk prioritization and executive priority queues.
    """
    total_line_records = int(len(scored_df))
    
    # 1. Unique Order aggregation
    order_grp = scored_df.groupby("Order Id").agg(
        order_risk=("risk_probability", "mean"),
        country=("Order Country", "first"),
        region=("Order Region", "first")
    ).reset_index()
    
    total_unique_orders = int(len(order_grp))
    
    # Order-level Risk Distribution
    # High: >= 0.70, Medium: 0.30 to < 0.70, Low: < 0.30
    high_orders_mask = order_grp["order_risk"] >= 0.70
    med_orders_mask = (order_grp["order_risk"] >= 0.30) & (order_grp["order_risk"] < 0.70)
    low_orders_mask = order_grp["order_risk"] < 0.30
    
    high_risk_orders_count = int(high_orders_mask.sum())
    med_risk_orders_count = int(med_orders_mask.sum())
    low_risk_orders_count = int(low_orders_mask.sum())
    
    high_risk_pct = round((high_risk_orders_count / total_unique_orders) * 100, 2) if total_unique_orders > 0 else 0.0
    med_risk_pct = round((med_risk_orders_count / total_unique_orders) * 100, 2) if total_unique_orders > 0 else 0.0
    low_risk_pct = round((low_risk_orders_count / total_unique_orders) * 100, 2) if total_unique_orders > 0 else 0.0
    avg_order_risk = round(float(order_grp["order_risk"].mean() * 100), 2) if total_unique_orders > 0 else 0.0

    # Line-record distribution for comparison
    rec_high = int((scored_df["risk_probability"] >= 0.70).sum())
    rec_med = int(((scored_df["risk_probability"] >= 0.30) & (scored_df["risk_probability"] < 0.70)).sum())
    rec_low = int((scored_df["risk_probability"] < 0.30).sum())

    # 2. Country Prioritization (aggregated by unique orders)
    def assign_priority(high_cnt: int, high_share: float, mean_risk: float) -> str:
        if high_cnt >= 1000 or (high_cnt >= 500 and high_share >= 35.0):
            return "Critical"
        elif high_cnt >= 250 or (high_cnt >= 50 and mean_risk >= 60.0):
            return "High"
        elif high_cnt >= 50 or (high_cnt >= 10 and mean_risk >= 50.0):
            return "Moderate"
        else:
            return "Low"

    country_grp = order_grp.groupby("country").agg(
        total_orders=("Order Id", "count"),
        high_risk_orders=("order_risk", lambda x: int((x >= 0.70).sum())),
        avg_risk=("order_risk", lambda x: round(float(x.mean() * 100), 2))
    ).reset_index()

    country_grp["high_risk_pct"] = (
        (country_grp["high_risk_orders"] / country_grp["total_orders"]) * 100
    ).round(2)

    country_prioritization = []
    for _, row in country_grp.iterrows():
        p_label = assign_priority(row["high_risk_orders"], row["high_risk_pct"], row["avg_risk"])
        country_prioritization.append({
            "country": str(row["country"]),
            "total_orders": int(row["total_orders"]),
            "high_risk_orders": int(row["high_risk_orders"]),
            "high_risk_pct": float(row["high_risk_pct"]),
            "avg_risk": float(row["avg_risk"]),
            "priority": p_label
        })

    # Sort primarily by high_risk_orders descending, then avg_risk descending
    country_prioritization.sort(key=lambda x: (x["high_risk_orders"], x["avg_risk"]), reverse=True)

    # 3. Regional Prioritization & Concentration (aggregated by unique orders)
    region_grp = order_grp.groupby("region").agg(
        total_orders=("Order Id", "count"),
        high_risk_orders=("order_risk", lambda x: int((x >= 0.70).sum())),
        avg_risk=("order_risk", lambda x: round(float(x.mean() * 100), 2))
    ).reset_index()

    region_grp["high_risk_pct"] = (
        (region_grp["high_risk_orders"] / region_grp["total_orders"]) * 100
    ).round(2)

    # Share of global high-risk orders
    region_grp["share_of_global_high_risk"] = (
        (region_grp["high_risk_orders"] / high_risk_orders_count) * 100
    ).round(2) if high_risk_orders_count > 0 else 0.0

    regional_prioritization = []
    for _, row in region_grp.iterrows():
        p_label = assign_priority(row["high_risk_orders"], row["high_risk_pct"], row["avg_risk"])
        regional_prioritization.append({
            "region": str(row["region"]),
            "total_orders": int(row["total_orders"]),
            "high_risk_orders": int(row["high_risk_orders"]),
            "high_risk_pct": float(row["high_risk_pct"]),
            "share_of_global_high_risk": float(row["share_of_global_high_risk"]),
            "avg_risk": float(row["avg_risk"]),
            "priority": p_label
        })

    regional_prioritization.sort(key=lambda x: (x["high_risk_orders"], x["avg_risk"]), reverse=True)

    # 4. Management Priority Queue (Top actionable executive hotspots)
    priority_queue = []
    # Add top critical/high countries and regions with clear actionable operational context
    for c in country_prioritization[:5]:
        priority_queue.append({
            "type": "Country",
            "name": c["country"],
            "priority": c["priority"],
            "high_risk_orders": c["high_risk_orders"],
            "high_risk_pct": c["high_risk_pct"],
            "avg_risk": c["avg_risk"],
            "action": f"Review scheduled dispatch buffers and carrier SLA performance for {c['country']}."
        })

    for r in regional_prioritization[:3]:
        priority_queue.append({
            "type": "Region",
            "name": r["region"],
            "priority": r["priority"],
            "high_risk_orders": r["high_risk_orders"],
            "high_risk_pct": r["high_risk_pct"],
            "avg_risk": r["avg_risk"],
            "action": f"Allocate regional fulfillment contingencies and alternate freight capacity across {r['region']}."
        })

    return {
        "kpis": {
            "total_unique_orders": total_unique_orders,
            "total_line_records": total_line_records,
            "high_risk_orders": high_risk_orders_count,
            "high_risk_orders_pct": high_risk_pct,
            "medium_risk_orders": med_risk_orders_count,
            "medium_risk_orders_pct": med_risk_pct,
            "low_risk_orders": low_risk_orders_count,
            "low_risk_orders_pct": low_risk_pct,
            "avg_order_risk": avg_order_risk,
            "line_record_breakdown": {
                "high": rec_high,
                "medium": rec_med,
                "low": rec_low
            }
        },
        "country_prioritization": country_prioritization,
        "regional_prioritization": regional_prioritization,
        "priority_queue": priority_queue,
        "methodology": {
            "aggregation": "Order-level aggregation (mean predicted risk across item lines per Order Id).",
            "prioritization_rule": "Rule-based scoring derived from high-risk order volume and risk percentage thresholds. Not a causal ML model.",
            "thresholds": "Critical: high_risk_orders >= 1000 or (>= 500 and high_risk_pct >= 35%); High: >= 250 or (>= 50 and avg_risk >= 60%); Moderate: >= 50 or (>= 10 and avg_risk >= 50%); Low: remaining."
        }
    }


@app.get("/management-summary")
def get_management_summary():
    """
    Phase 8 Management Decision Dashboard & Risk Prioritization endpoint.
    Returns executive metrics distinguishing unique orders from line-item records,
    country/regional risk prioritization tables, and executive priority queue.
    """
    global _MANAGEMENT_SUMMARY_CACHE
    if _MANAGEMENT_SUMMARY_CACHE is not None:
        return _MANAGEMENT_SUMMARY_CACHE

    try:
        scored_df = _get_scored_dataset()
        _MANAGEMENT_SUMMARY_CACHE = _calculate_management_summary(scored_df)
        return _MANAGEMENT_SUMMARY_CACHE
    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to generate management summary: {str(error)}"
        )


# ---------------------------------------------------------
# PHASE 2A: SUPPLIER & INVENTORY RISK INTEGRATION INTERFACES
# ---------------------------------------------------------

def _domain_unavailable_response(domain_key: str, display_label: str) -> dict[str, Any]:
    """Return a transparent unavailable response without fabricating metrics."""
    reg_info = REGISTERED_MODELS.get(domain_key, {})
    return {
        "available": False,
        "domain": domain_key,
        "status": reg_info.get("status", "disabled"),
        "message": f"{display_label} risk model/data is not yet integrated."
    }


def _classify_domain_risk(probability: float, threshold: float) -> str:
    """Classify probability into Low/Medium/High using registered model threshold."""
    high_cutoff = max(threshold, 0.70)
    if probability >= high_cutoff:
        return "High"
    if probability >= threshold:
        return "Medium"
    return "Low"


def _evaluate_domain_records(
    domain_key: str,
    display_label: str,
    id_field: str,
    id_column_candidates: list[str],
    name_field: str | None = None,
    name_column_candidates: list[str] | None = None,
    entity_id: str | None = None,
    limit: int = 20,
    risk_level: str | None = None,
) -> dict[str, Any]:
    """
    Score real supplier or inventory records from model_registry.json when enabled
    and backed by both a valid trained pipeline and real dataset. Returns a
    transparent unavailable payload otherwise.
    """
    cfg = _REGISTRY_MODELS.get(domain_key, {})
    pipeline = _DOMAIN_PIPELINES.get(domain_key)
    dataset_rel = cfg.get("dataset") if isinstance(cfg, dict) else None
    features = list(cfg.get("features") or []) if isinstance(cfg, dict) else []

    if (
        not isinstance(cfg, dict)
        or not cfg.get("enabled")
        or pipeline is None
        or not dataset_rel
        or not features
    ):
        return _domain_unavailable_response(domain_key, display_label)

    dataset_file = BASE_DIR / str(dataset_rel)
    if not dataset_file.exists():
        return _domain_unavailable_response(domain_key, display_label)

    raw_algo = cfg.get("algorithm") or "Unknown"
    model_name = ALGORITHM_DISPLAY_NAMES.get(raw_algo, str(raw_algo))
    threshold = float(cfg.get("threshold", DEFAULT_THRESHOLD))
    numeric_cols = set(cfg.get("numeric_features") or [])

    df = pd.read_csv(dataset_file)
    missing_cols = [c for c in features if c not in df.columns]
    if missing_cols:
        raise HTTPException(
            status_code=500,
            detail=f"{display_label} dataset is missing registered features: {missing_cols}"
        )

    id_col = next((c for c in id_column_candidates if c in df.columns), None)
    if entity_id is not None:
        if id_col is None:
            return _domain_unavailable_response(domain_key, display_label)
        clean_id = str(entity_id).strip()
        df = df[df[id_col].astype(str).str.strip() == clean_id].copy()
        if df.empty:
            raise HTTPException(
                status_code=404,
                detail=f"{display_label} record '{clean_id}' was not found."
            )

    X = df[features].copy()
    for col in numeric_cols:
        if col in X.columns:
            X[col] = pd.to_numeric(X[col], errors="coerce").fillna(0)

    probabilities = pipeline.predict_proba(X)[:, 1]
    name_col = next((c for c in (name_column_candidates or []) if c in df.columns), None)

    records = []
    for idx, (_, row) in enumerate(df.iterrows()):
        prob = float(probabilities[idx])
        level = _classify_domain_risk(prob, threshold)
        if risk_level and risk_level.lower() != "all" and level.lower() != risk_level.strip().lower():
            continue
        item: dict[str, Any] = {
            "available": True,
            "risk_probability": round(prob, 4),
            "risk_percentage": round(prob * 100, 2),
            "risk_level": level,
            "threshold": threshold,
            "model": model_name,
        }
        if id_col is not None:
            item[id_field] = str(row[id_col])
        if name_field and name_col is not None:
            item[name_field] = str(row[name_col])
        records.append(item)

    records.sort(key=lambda r: r["risk_probability"], reverse=True)

    if entity_id is not None:
        return records[0]

    capped_limit = min(max(1, limit), 100)
    return {
        "available": True,
        "domain": domain_key,
        "model": model_name,
        "threshold": threshold,
        "total_records": len(records),
        "records": records[:capped_limit],
    }


@app.get("/suppliers/risk")
def get_suppliers_risk(limit: int = 20, risk_level: str | None = None):
    """Return real ML-backed supplier risk scores or transparent unavailable state."""
    return _evaluate_domain_records(
        domain_key="supplier_risk",
        display_label="Supplier",
        id_field="supplier_id",
        id_column_candidates=["supplier_id", "Supplier Id", "Vendor", "vendor_id"],
        name_field="supplier_name",
        name_column_candidates=["supplier_name", "Supplier Name", "Vendor", "vendor_name"],
        limit=limit,
        risk_level=risk_level,
    )


@app.get("/suppliers/{supplier_id}")
def get_supplier_detail(supplier_id: str):
    """Return supplier-level ML risk assessment or transparent unavailable state."""
    if not str(supplier_id).strip():
        raise HTTPException(status_code=400, detail="Supplier ID must not be empty.")
    return _evaluate_domain_records(
        domain_key="supplier_risk",
        display_label="Supplier",
        id_field="supplier_id",
        id_column_candidates=["supplier_id", "Supplier Id", "Vendor", "vendor_id"],
        name_field="supplier_name",
        name_column_candidates=["supplier_name", "Supplier Name", "Vendor", "vendor_name"],
        entity_id=supplier_id,
    )


@app.get("/inventory/risk")
def get_inventory_risk(limit: int = 20, risk_level: str | None = None):
    """Return real ML-backed inventory risk scores or transparent unavailable state."""
    return _evaluate_domain_records(
        domain_key="inventory_risk",
        display_label="Inventory",
        id_field="product_id",
        id_column_candidates=["product_id", "Product Id", "SKU", "sku_id", "Product Card Id"],
        name_field="category",
        name_column_candidates=["category", "Category", "Category Name", "product_name"],
        limit=limit,
        risk_level=risk_level,
    )


@app.get("/inventory/{product_id}")
def get_inventory_detail(product_id: str):
    """Return product/SKU-level ML inventory risk or transparent unavailable state."""
    if not str(product_id).strip():
        raise HTTPException(status_code=400, detail="Product ID must not be empty.")
    return _evaluate_domain_records(
        domain_key="inventory_risk",
        display_label="Inventory",
        id_field="product_id",
        id_column_candidates=["product_id", "Product Id", "SKU", "sku_id", "Product Card Id"],
        name_field="category",
        name_column_candidates=["category", "Category", "Category Name", "product_name"],
        entity_id=product_id,
    )
