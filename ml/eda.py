
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

# Load dataset
df = pd.read_csv(
    "dataset/raw/DataCoSupplyChainDataset.csv",
    encoding="latin1",
    low_memory=False
)

# 1. Target distribution
print("\nTARGET DISTRIBUTION")
print(df["Late_delivery_risk"].value_counts())

print("\nTARGET PERCENTAGE")
print(df["Late_delivery_risk"].value_counts(normalize=True) * 100)

# 2. Delivery status distribution
print("\nDELIVERY STATUS")
print(df["Delivery Status"].value_counts())

# 3. Check relationship between target and delivery status
print("\nTARGET VS DELIVERY STATUS")
print(pd.crosstab(
    df["Late_delivery_risk"],
    df["Delivery Status"]
))

# 4. Compare actual and scheduled shipping days
print("\nSHIPPING DAYS")
print(df[[
    "Days for shipping (real)",
    "Days for shipment (scheduled)"
]].describe())

# 5. Check unique orders and order items
print("\nUNIQUE ORDERS:", df["Order Id"].nunique())
print("UNIQUE ORDER ITEMS:", df["Order Item Id"].nunique())

# 6. Shipping method distribution
print("\nSHIPPING METHODS")
print(df["Shipping Mode"].value_counts())

# 7. Visualizations

plt.figure(figsize=(7, 4))
sns.countplot(data=df, x="Late_delivery_risk")
plt.title("Late Delivery Risk Distribution")
plt.savefig("dataset/late_delivery_distribution.png")
plt.show()

plt.figure(figsize=(9, 5))
sns.countplot(
    data=df,
    x="Delivery Status",
    hue="Late_delivery_risk"
)
plt.title("Delivery Status vs Late Delivery Risk")
plt.xticks(rotation=20)
plt.tight_layout()
plt.savefig("dataset/delivery_status_analysis.png")
plt.show()

plt.figure(figsize=(8, 5))
sns.countplot(data=df, x="Shipping Mode",
              hue="Late_delivery_risk")
plt.title("Shipping Mode vs Late Delivery Risk")
plt.tight_layout()
plt.savefig("dataset/shipping_mode_analysis.png")
plt.show()

print("\nEDA COMPLETED!")
