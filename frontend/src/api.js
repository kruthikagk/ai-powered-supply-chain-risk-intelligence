
const API_URL = "http://127.0.0.1:8000";

export async function predictShipment(features) {
  try {
    const response = await fetch(`${API_URL}/predict`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ features }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(JSON.stringify(result.detail));
    }

    return result;
  } catch (error) {
    console.error("Prediction API error:", error);
    throw error;
  }
}
