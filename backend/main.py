
from pathlib import Path

import joblib
import pandas as pd

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Any


# Load trained model
MODEL_PATH = (
    Path(__file__).resolve().parents[1]
    / "ml"
    / "random_forest.pkl"
)

model = joblib.load(MODEL_PATH)

# Expected model features
FEATURES = [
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
    "order_dayofweek"
]

NUMERIC_FEATURES = [
    "Days for shipment (scheduled)",
    "Order Item Quantity",
    "Order Item Product Price",
    "Order Item Discount Rate",
    "order_month",
    "order_dayofweek"
]

app = FastAPI(
    title="Supply Chain Risk Intelligence API",
    version="1.0"
)

# Allow React frontend to connect
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ShipmentInput(BaseModel):
    features: dict[str, Any]


@app.get("/")
def home():
    return {"message": "Supply Chain Risk API is running"}


@app.get("/health")
def health():
    return {"status": "healthy", "model_loaded": True}


@app.post("/predict")
def predict(data: ShipmentInput):

    values = data.features

    missing = [f for f in FEATURES if f not in values]

    if missing:
        raise HTTPException(
            status_code=400,
            detail={"missing_features": missing}
        )

    try:
        row = {f: values[f] for f in FEATURES}

        for feature in NUMERIC_FEATURES:
            row[feature] = float(row[feature])

        input_df = pd.DataFrame([row], columns=FEATURES)

        prediction = int(model.predict(input_df)[0])
        probability = float(model.predict_proba(input_df)[0][1])

        return {
            "prediction": prediction,
            "risk_probability": round(probability, 4),
            "risk_percentage": round(probability * 100, 2),
            "status": (
                "Late Delivery Risk"
                if prediction == 1
                else "Low Late Delivery Risk"
            )
        }

    except (ValueError, TypeError) as error:
        raise HTTPException(status_code=400, detail=str(error))
