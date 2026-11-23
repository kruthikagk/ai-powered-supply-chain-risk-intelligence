
import joblib
import pandas as pd

model = joblib.load("ml/random_forest.pkl")

preprocessor = model.named_steps["preprocessor"]
classifier = model.named_steps["model"]

features = preprocessor.get_feature_names_out()
importance = classifier.feature_importances_

result = pd.DataFrame({
    "Feature": features,
    "Importance": importance
})

result = result.sort_values(
    by="Importance", ascending=False
)

print("\nTOP 15 IMPORTANT FEATURES\n")
print(result.head(15).to_string(index=False))

result.to_csv(
    "dataset/processed/feature_importance.csv",
    index=False
)

print("\nFeature importance saved!")
