
import pandas as pd

df = pd.read_csv(
    "dataset/raw/DataCoSupplyChainDataset.csv",
    encoding="latin1",
    low_memory=False
)

# 1. Delivery status counts
print("\nDELIVERY STATUS COUNTS")
print(df["Delivery Status"].value_counts())

# 2. Order date range
df["order date (DateOrders)"] = pd.to_datetime(
    df["order date (DateOrders)"],
    errors="coerce"
)

print("\nORDER DATE RANGE")
print("Start:", df["order date (DateOrders)"].min())
print("End:", df["order date (DateOrders)"].max())

# 3. Check target consistency within orders
order_labels = df.groupby("Order Id")[
    "Late_delivery_risk"
].nunique()

print("\nORDER TARGET CONSISTENCY")
print("Orders with multiple target labels:",
      (order_labels > 1).sum())

# 4. Check canceled shipment records
cancelled = df[
    df["Delivery Status"] == "Shipping canceled"
]

print("\nCANCELLED RECORDS:", len(cancelled))

# 5. Examine scheduled shipping days by delivery status
print("\nSCHEDULED SHIPPING DAYS BY STATUS")
print(
    df.groupby("Delivery Status")[
        "Days for shipment (scheduled)"
    ].mean()
)

print("\nVALIDATION COMPLETED!")
