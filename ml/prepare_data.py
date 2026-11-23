
import pandas as pd

# Load dataset
df = pd.read_csv(
    "dataset/raw/DataCoSupplyChainDataset.csv",
    encoding="latin1",
    low_memory=False
)

print("Original shape:", df.shape)

# Remove canceled shipments
df = df[df["Delivery Status"] != "Shipping canceled"].copy()

# Convert order date
df["order date (DateOrders)"] = pd.to_datetime(
    df["order date (DateOrders)"],
    errors="coerce"
)

# Feature engineering
df["order_month"] = df["order date (DateOrders)"].dt.month
df["order_dayofweek"] = df["order date (DateOrders)"].dt.dayofweek

# Select features available at order placement
features = [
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

# Keep Order Id for grouped evaluation
model_data = df[
    features + ["Order Id", "Late_delivery_risk"]
].copy()

# Handle missing values
model_data = model_data.dropna()

# Save processed dataset
model_data.to_csv(
    "dataset/processed/shipment_model_data.csv",
    index=False
)

print("\nPREPROCESSING COMPLETED")
print("Final shape:", model_data.shape)
print("Missing values:", model_data.isnull().sum().sum())
print("\nTarget distribution:")
print(model_data["Late_delivery_risk"].value_counts())

print("\nSaved successfully!")
