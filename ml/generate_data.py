
import pandas as pd
import numpy as np

np.random.seed(42)

n = 5000

data = pd.DataFrame({
    "supplier_reliability": np.random.uniform(0.3, 1.0, n),
    "distance_km": np.random.randint(100, 10000, n),
    "weather_severity": np.random.randint(0, 11, n),
    "traffic_level": np.random.randint(0, 11, n),
    "shipping_method": np.random.choice(["Air", "Road", "Sea"], n),
    "historical_delay_rate": np.random.uniform(0, 0.8, n),
    "port_congestion": np.random.randint(0, 11, n)
})

score = (
    -3
    + (1 - data["supplier_reliability"]) * 2
    + data["weather_severity"] * 0.18
    + data["traffic_level"] * 0.12
    + data["historical_delay_rate"] * 3
    + data["port_congestion"] * 0.10
    + data["distance_km"] / 10000 * 0.5
    + data["shipping_method"].map({
        "Air": 0.0, "Road": 0.2, "Sea": 0.5
    })
)

probability = 1 / (1 + np.exp(-score))
data["delayed"] = np.random.binomial(1, probability)

data.to_csv("dataset/shipments.csv", index=False)

print("Dataset created successfully!")
print(data.head())
print("\nShape:", data.shape)
print("\nDelay distribution:")
print(data["delayed"].value_counts())
