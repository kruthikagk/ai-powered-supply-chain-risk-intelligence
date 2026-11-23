
import pandas as pd
import joblib

from sklearn.model_selection import GroupShuffleSplit
from sklearn.metrics import precision_score, recall_score, f1_score

df = pd.read_csv("dataset/processed/shipment_model_data.csv")

X = df.drop(columns=["Late_delivery_risk", "Order Id"])
y = df["Late_delivery_risk"]
groups = df["Order Id"]

splitter = GroupShuffleSplit(
    n_splits=1, test_size=0.2, random_state=42
)

_, test_idx = next(splitter.split(X, y, groups))

X_test = X.iloc[test_idx]
y_test = y.iloc[test_idx]

model = joblib.load("ml/random_forest.pkl")
probabilities = model.predict_proba(X_test)[:, 1]

print("\nTHRESHOLD COMPARISON\n")

for threshold in [0.3, 0.4, 0.5, 0.6, 0.7]:
    predictions = (probabilities >= threshold).astype(int)

    print(f"\nThreshold: {threshold}")
    print("Precision:", round(precision_score(y_test, predictions), 3))
    print("Recall:", round(recall_score(y_test, predictions), 3))
    print("F1:", round(f1_score(y_test, predictions), 3))
