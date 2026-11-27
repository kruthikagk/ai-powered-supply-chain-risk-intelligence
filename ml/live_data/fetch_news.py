
import pandas as pd
import requests
import time
from pathlib import Path
from datetime import datetime, timezone
from requests.exceptions import RequestException

ROOT = Path(__file__).resolve().parents[2]

INPUT_FILE = ROOT / "dataset" / "processed" / "destination_coordinates.csv"
OUTPUT_FILE = ROOT / "dataset" / "processed" / "live_supply_chain_news.csv"

API_URL = "https://api.gdeltproject.org/api/v2/doc/doc"

KEYWORDS = [
    "flood",
    "storm",
    "hurricane",
    "port closure",
    "port disruption",
    "shipping disruption",
    "transport strike",
    "supply chain disruption",
    "road closure",
    "cargo delay"
]

HEADERS = {
    "User-Agent": "SupplyChainRiskIntelligence/1.0"
}

session = requests.Session()
session.headers.update(HEADERS)


def fetch_city_news(city):

    query = (
        f'"{city}" AND ('
        + " OR ".join(f'"{word}"' for word in KEYWORDS)
        + ")"
    )

    params = {
        "query": query,
        "mode": "ArtList",
        "format": "json",
        "maxrecords": 10,
        "sort": "DateDesc",
        "timespan": "1d"
    }

    for attempt in range(4):

        try:
            response = session.get(
                API_URL,
                params=params,
                timeout=(15, 45)
            )

            # Handle rate limiting
            if response.status_code == 429:

                retry_after = response.headers.get("Retry-After")

                wait_time = (
                    int(retry_after)
                    if retry_after and retry_after.isdigit()
                    else 30 * (2 ** attempt)
                )

                print(f"  Rate limited. Waiting {wait_time} seconds...")
                time.sleep(wait_time)
                continue

            response.raise_for_status()

            data = response.json()
            articles = data.get("articles", [])

            results = []

            for article in articles:

                results.append({
                    "destination_city": city,
                    "title": article.get("title", ""),
                    "url": article.get("url", ""),
                    "source": article.get("domain", ""),
                    "published_time": article.get("seendate", ""),
                    "source_country": article.get("sourcecountry", ""),
                    "fetched_at_utc": datetime.now(
                        timezone.utc
                    ).isoformat()
                })

            return results

        except RequestException as error:

            print(f"  Request error: {error}")

            if attempt < 3:
                wait_time = 15 * (2 ** attempt)
                print(f"  Retrying in {wait_time} seconds...")
                time.sleep(wait_time)

    print(f"  Skipping {city} after repeated failures.")
    return []


def main():
    locations = pd.read_csv(INPUT_FILE)
    cities = locations["order_city"].dropna().unique()

    all_articles = []

    columns = [
        "destination_city",
        "title",
        "url",
        "source",
        "published_time",
        "source_country",
        "fetched_at_utc"
    ]

    # Create the CSV immediately
    pd.DataFrame(columns=columns).to_csv(
        OUTPUT_FILE, index=False
    )

    print("Starting GDELT news collection...")
    print("Destinations:", len(cities))

    for index, city in enumerate(cities):

        print(f"\n[{index + 1}/{len(cities)}] Searching: {city}")

        articles = fetch_city_news(city)
        all_articles.extend(articles)

        # Save collected articles after every city
        news_df = pd.DataFrame(all_articles, columns=columns)

        if not news_df.empty:
            news_df = news_df.drop_duplicates(subset=["url"])

        news_df.to_csv(OUTPUT_FILE, index=False)

        print("Articles found:", len(articles))
        print("Total collected:", len(news_df))
        print("Progress saved!")

        if index < len(cities) - 1:
            time.sleep(10)

    print("\nNews collection completed!")
    print("Total articles:", len(news_df))
    print("Cities covered:", news_df["destination_city"].nunique())
    print("Saved to:", OUTPUT_FILE)

    session.close()




if __name__ == "__main__":
    main()
