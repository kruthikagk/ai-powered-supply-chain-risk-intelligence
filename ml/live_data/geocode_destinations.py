
import pandas as pd
import requests
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

DATA_FILE = ROOT / "dataset" / "raw" / "DataCoSupplyChainDataset.csv"
OUTPUT_FILE = ROOT / "dataset" / "processed" / "destination_coordinates.csv"

# English city names and ISO country codes for the 20 most frequent destinations
CITY_ALIASES = {
    "Santo Domingo": ("Santo Domingo", "DO"),
    "New York City": ("New York", "US"),
    "Los Angeles": ("Los Angeles", "US"),
    "Tegucigalpa": ("Tegucigalpa", "HN"),
    "Managua": ("Managua", "NI"),
    "Mexico City": ("Mexico City", "MX"),
    "Manila": ("Manila", "PH"),
    "Philadelphia": ("Philadelphia", "US"),
    "San Francisco": ("San Francisco", "US"),
    "San Salvador": ("San Salvador", "SV"),
    "London": ("London", "GB"),
    "Seattle": ("Seattle", "US"),
    "Viena": ("Vienna", "AT"),
    "Yakarta": ("Jakarta", "ID"),
    "Berlín": ("Berlin", "DE"),
    "Buenos Aires": ("Buenos Aires", "AR"),
    "Lagos": ("Lagos", "NG"),
    "San Pedro Sula": ("San Pedro Sula", "HN"),
    "Bangkok": ("Bangkok", "TH"),
    "Houston": ("Houston", "US"),
}

def get_coordinates(city, country_code):
    url = "https://geocoding-api.open-meteo.com/v1/search"

    params = {
        "name": city,
        "count": 10,
        "language": "en",
        "format": "json",
        "countryCode": country_code
    }

    try:
        response = requests.get(url, params=params, timeout=20)
        response.raise_for_status()

        results = response.json().get("results", [])

        if not results:
            return None

        # Select the most populated matching result
        place = max(results, key=lambda x: x.get("population", 0))

        return {
            "latitude": place["latitude"],
            "longitude": place["longitude"],
            "timezone": place.get("timezone"),
            "matched_city": place["name"],
            "matched_country": place.get("country")
        }

    except requests.RequestException as error:
        print(f"API error for {city}: {error}")
        return None


def main():
    df = pd.read_csv(
        DATA_FILE,
        encoding="latin1",
        usecols=["Order City", "Order Country"]
    )

    top_cities = (
        df.groupby(["Order City", "Order Country"])
        .size()
        .sort_values(ascending=False)
        .head(20)
        .reset_index(name="shipment_count")
    )

    records = []

    for _, row in top_cities.iterrows():
        original_city = row["Order City"]

        if original_city not in CITY_ALIASES:
            print(f"Skipping unmapped city: {original_city}")
            continue

        search_city, country_code = CITY_ALIASES[original_city]

        print(f"Geocoding: {search_city}, {country_code}")

        location = get_coordinates(search_city, country_code)

        if location:
            records.append({
                "order_city": original_city,
                "order_country": row["Order Country"],
                "country_code": country_code,
                "shipment_count": row["shipment_count"],
                **location
            })
            print("  Coordinates found:", location["latitude"],
                  location["longitude"])
        else:
            print("  No matching location found")

        time.sleep(0.2)

    output = pd.DataFrame(records)
    output.to_csv(OUTPUT_FILE, index=False)

    print("\nCompleted!")
    print("Successfully geocoded:", len(output), "of", len(top_cities))
    print("Saved to:", OUTPUT_FILE)


if __name__ == "__main__":
    main()
