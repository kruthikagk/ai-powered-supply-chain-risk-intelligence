
import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

INPUT_FILE = ROOT / "dataset" / "processed" / "weather_forecast_24h.csv"
OUTPUT_FILE = ROOT / "dataset" / "processed" / "forecast_weather_risk.csv"


def analyze_weather(group):
    score = 0
    reasons = []

    # Calculate forecast measurements
    total_rain = group["rain_mm"].sum()
    max_precipitation = group["precipitation_mm"].max()
    max_wind = group["wind_speed_kmh"].max()
    max_gust = group["wind_gusts_kmh"].max()
    max_temperature = group["temperature_c"].max()

    # Display actual forecast values
    print(
        group.name[0],
        "Rain:", round(total_rain, 2),
        "Max wind:", round(max_wind, 2),
        "Max gust:", round(max_gust, 2),
        "Max temp:", round(max_temperature, 2)
    )

    # Rainfall risk
    if total_rain >= 25:
        score += 35
        reasons.append("Heavy rainfall forecast")
    elif total_rain >= 10:
        score += 20
        reasons.append("Moderate rainfall forecast")

    # Strong wind risk
    if max_wind >= 40:
        score += 30
        reasons.append("Strong winds forecast")

    # Wind gust risk
    if max_gust >= 60:
        score += 25
        reasons.append("Severe wind gusts forecast")

    # Extreme temperature risk
    if max_temperature >= 40:
        score += 10
        reasons.append("Extreme temperature forecast")

    # Limit score to 100
    score = min(score, 100)

    # Risk classification
    if score >= 50:
        level = "HIGH"
    elif score >= 25:
        level = "MEDIUM"
    else:
        level = "LOW"

    return pd.Series({
        "forecast_rain_total_mm": round(total_rain, 2),
        "forecast_max_precipitation_mm": round(max_precipitation, 2),
        "forecast_max_wind_kmh": round(max_wind, 2),
        "forecast_max_gust_kmh": round(max_gust, 2),
        "forecast_max_temperature_c": round(max_temperature, 2),
        "forecast_weather_risk_score": score,
        "forecast_weather_risk_level": level,
        "forecast_risk_reasons": (
            "; ".join(reasons)
            if reasons
            else "No major weather trigger detected"
        )
    })


def main():
    data = pd.read_csv(INPUT_FILE)

    # Group forecast records by destination
    grouped = data.groupby(
        ["order_city", "order_country"]
    )

    results = grouped.apply(
        analyze_weather,
        include_groups=False
    )

    results = results.reset_index()

    # Save results
    results.to_csv(OUTPUT_FILE, index=False)

    print("\n24-hour weather risk analysis completed!")

    print("\nRisk distribution:")
    print(results["forecast_weather_risk_level"].value_counts())

    print("\nDestination risk details:")
    print(
        results[[
            "order_city",
            "order_country",
            "forecast_weather_risk_score",
            "forecast_weather_risk_level",
            "forecast_risk_reasons"
        ]].to_string(index=False)
    )

    print("\nSaved to:", OUTPUT_FILE)


if __name__ == "__main__":
    main()
