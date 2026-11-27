
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

INPUT_FILE = ROOT / "dataset" / "processed" / "live_weather.csv"
OUTPUT_FILE = ROOT / "dataset" / "processed" / "weather_risk.csv"


def calculate_risk(row):
    score = 0
    reasons = []

    rain = row["rain_mm"]
    wind = row["wind_speed_kmh"]
    gust = row["wind_gusts_kmh"]
    temperature = row["temperature_c"]

    if pd.notna(rain) and rain >= 15:
        score += 35
        reasons.append("Heavy rainfall")

    if pd.notna(wind) and wind >= 40:
        score += 30
        reasons.append("Strong winds")

    if pd.notna(gust) and gust >= 60:
        score += 25
        reasons.append("Extreme wind gusts")

    if pd.notna(temperature) and temperature >= 40:
        score += 10
        reasons.append("Extreme temperature")

    if score >= 50:
        level = "HIGH"
    elif score >= 25:
        level = "MEDIUM"
    else:
        level = "LOW"

    return pd.Series({
        "weather_risk_score": score,
        "weather_risk_level": level,
        "risk_reasons": ", ".join(reasons) if reasons else "No configured weather risk trigger"
    })


def main():
    df = pd.read_csv(INPUT_FILE)

    risk = df.apply(calculate_risk, axis=1)
    result = pd.concat([df, risk], axis=1)

    result.to_csv(OUTPUT_FILE, index=False)

    print("\nWEATHER RISK ANALYSIS")
    print(result[
        ["order_city", "temperature_c", "rain_mm",
         "wind_speed_kmh", "weather_risk_score",
         "weather_risk_level"]
    ].to_string(index=False))

    print("\nSaved to:", OUTPUT_FILE)


if __name__ == "__main__":
    main()
