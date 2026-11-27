
import pandas as pd
import requests
import time
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]

INPUT_FILE = ROOT / "dataset" / "processed" / "destination_coordinates.csv"
OUTPUT_FILE = ROOT / "dataset" / "processed" / "live_weather.csv"

API_URL = "https://api.open-meteo.com/v1/forecast"

def fetch_weather(row):
    params = {
        "latitude": row["latitude"],
        "longitude": row["longitude"],
        "current": [
            "temperature_2m",
            "relative_humidity_2m",
            "apparent_temperature",
            "precipitation",
            "rain",
            "weather_code",
            "wind_speed_10m",
            "wind_gusts_10m"
        ],
        "timezone": "auto",
        "forecast_days": 1
    }

    try:
        response = requests.get(
            API_URL,
            params=params,
            timeout=30
        )
        response.raise_for_status()

        data = response.json()
        current = data["current"]

        return {
            "order_city": row["order_city"],
            "order_country": row["order_country"],
            "latitude": row["latitude"],
            "longitude": row["longitude"],
            "temperature_c": current.get("temperature_2m"),
            "feels_like_c": current.get("apparent_temperature"),
            "humidity_percent": current.get("relative_humidity_2m"),
            "precipitation_mm": current.get("precipitation"),
            "rain_mm": current.get("rain"),
            "weather_code": current.get("weather_code"),
            "wind_speed_kmh": current.get("wind_speed_10m"),
            "wind_gusts_kmh": current.get("wind_gusts_10m"),
            "weather_time": current.get("time"),
            "timezone": data.get("timezone"),
            "fetched_at_utc": datetime.now(timezone.utc).isoformat()
        }

    except (requests.RequestException, KeyError, ValueError) as error:
        print(f"Weather fetch failed for {row['order_city']}: {error}")
        return None


def main():
    locations = pd.read_csv(INPUT_FILE)

    results = []

    for _, row in locations.iterrows():
        print(f"Fetching weather: {row['order_city']}")

        weather = fetch_weather(row)

        if weather:
            results.append(weather)
            print(
                f"  Temperature: {weather['temperature_c']} C | "
                f"Wind: {weather['wind_speed_kmh']} km/h"
            )

        time.sleep(0.2)

    if results:
        output = pd.DataFrame(results)
        output.to_csv(OUTPUT_FILE, index=False)

        print("\nWeather collection completed!")
        print("Successful locations:", len(results))
        print("Saved to:", OUTPUT_FILE)
    else:
        print("No weather records were collected.")


if __name__ == "__main__":
    main()
