
import pandas as pd
import os

path = "dataset/raw/DataCoSupplyChainDataset.csv"

print("Loading dataset...")

df = pd.read_csv(
    path,
    encoding="latin1",
    low_memory=False
)

print("\n========== DATASET OVERVIEW ==========")

print("Rows and columns:", df.shape)

print("\n========== COLUMN NAMES ==========")
for col in df.columns:
    print(col)

print("\n========== FIRST 5 RECORDS ==========")
print(df.head())

print("\n========== DATA TYPES ==========")
print(df.dtypes)

print("\n========== MISSING VALUES ==========")
print(df.isnull().sum())

print("\n========== DUPLICATES ==========")
print(df.duplicated().sum())

print("\n========== MEMORY USAGE ==========")
print(round(df.memory_usage(deep=True).sum() / (1024**2), 2), "MB")
