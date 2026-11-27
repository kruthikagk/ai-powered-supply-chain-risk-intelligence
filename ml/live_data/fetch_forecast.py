
import pandas as pd
import requests
import time
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]

INPUT_FILE = ROOT / "dataset" / "processed" / "destination_coordinates.csv"
OUTPUT_FILE = ROOT / "dataset" / "processed" / "weather_forecast_24h.csv"

API_URL = "https://api.open-meteo.com/v1/forecast"


def fetch_forecast(row):
    params = {
        "latitude": row["latitude"],
        "longitude": row["longitude"],
        "hourly": [
            "temperature_2m",
            "precipitation",
            "rain",
            "wind_speed_10m",
            "wind_gusts_10m"
        ],
        "forecast_days": 2,
        "timezone": "auto"
    }

    try:
        response = requests.get(API_URL, params=params, timeout=30)
        response.raise_for_status()

        data = response.json()
        hourly = data["hourly"]

        forecast = pd.DataFrame({
            "forecast_time": hourly["time"],
            "temperature_c": hourly["temperature_2m"],
            "precipitation_mm": hourly["precipitation"],
            "rain_mm": hourly["rain"],
            "wind_speed_kmh": hourly["wind_speed_10m"],
            "wind_gusts_kmh": hourly["wind_gusts_10m"]
        })

        # Select the next 24 forecast hours
        now = pd.Timestamp.now(tz=data["timezone"])
        forecast_times = pd.to_datetime(forecast["forecast_time"])

        forecast = forecast[
            forecast_times >= now.tz_localize(None)
        ].head(24).copy()

        forecast["order_city"] = row["order_city"]
        forecast["order_country"] = row["order_country"]
        forecast["latitude"] = row["latitude"]
        forecast["longitude"] = row["longitude"]
        forecast["fetched_at_utc"] = datetime.now(
            timezone.utc
        ).isoformat()

        return forecast

    except (requests.RequestException, KeyError, ValueError) as error:
        print(f"Forecast failed for {row['order_city']}: {error}")
        return None


def main():
    locations = pd.read_csv(INPUT_FILE)
    all_forecasts = []

    for _, row in locations.iterrows():
        print(f"Fetching 24-hour forecast: {row['order_city']}")

        result = fetch_forecast(row)

        if result is not None and not result.empty:
            all_forecasts.append(result)
            print(f"  Retrieved {len(result)} forecast hours")
        else:
            print("  No forecast data available")

        time.sleep(0.2)

    if all_forecasts:
        output = pd.concat(all_forecasts, ignore_index=True)
        output.to_csv(OUTPUT_FILE, index=False)

        print("\n24-hour forecast collection completed!")
        print("Cities:", output["order_city"].nunique())
        print("Total forecast records:", len(output))
        print("Saved to:", OUTPUT_FILE)
    else:
        print("No forecast records collected.")


if __name__ == "__main__":
    main()
