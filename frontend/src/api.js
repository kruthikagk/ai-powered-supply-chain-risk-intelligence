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

    let result = null;
    try {
      result = await response.json();
    } catch {
      result = null;
    }

    if (!response.ok) {
      const detailMsg =
        typeof result?.detail === "string"
          ? result.detail
          : result?.detail?.message ||
            (result?.detail ? JSON.stringify(result.detail) : `Server error (${response.status})`);
      throw new Error(detailMsg);
    }

    return result;
  } catch (error) {
    console.error("Prediction API error:", error);
    if (error instanceof TypeError) {
      throw new Error("Unable to reach the prediction API. Please check that the backend server is running.");
    }
    throw error;
  }
}


export async function getRiskSummary() {
  try {
    const response = await fetch(`${API_URL}/risk-summary`);

    const result = await response.json();

    if (!response.ok) {
      throw new Error(JSON.stringify(result.detail));
    }

    return result;
  } catch (error) {
    console.error("Risk summary API error:", error);
    throw error;
  }
}


/**
 * Simulate a scenario by running two predictions:
 * one for the baseline features and one for the modified
 * scenario features. Returns both results for comparison.
 *
 * @param {object} baselineFeatures - Original shipment features
 * @param {object} scenarioFeatures - Modified shipment features
 * @returns {{ baseline: object, scenario: object }}
 */
export async function simulateScenario(baselineFeatures, scenarioFeatures) {
  try {
    const response = await fetch(`${API_URL}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseline: baselineFeatures,
        scenario: scenarioFeatures,
      }),
    });

    let result = null;
    try {
      result = await response.json();
    } catch {
      result = null;
    }

    if (!response.ok) {
      const detailMsg =
        typeof result?.detail === "string"
          ? result.detail
          : result?.detail?.message ||
            (result?.detail ? JSON.stringify(result.detail) : `Simulation error (${response.status})`);
      throw new Error(detailMsg);
    }

    return result;
  } catch (error) {
    console.error("Simulation API error:", error);
    if (error instanceof TypeError) {
      throw new Error("Unable to reach the simulation API. Please check that the backend server is running.");
    }
    throw error;
  }
}


/**
 * Fetch model-level feature importances from the backend.
 * This reads from the already-trained Random Forest model.
 * It does NOT retrain the model.
 */
export async function getFeatureImportance() {
  try {
    const response = await fetch(`${API_URL}/model/feature-importance`);

    const result = await response.json();

    if (!response.ok) {
      throw new Error(JSON.stringify(result.detail));
    }

    return result;
  } catch (error) {
    console.error("Feature importance API error:", error);
    throw error;
  }
}


/**
 * Fetch real ML-backed early warning alerts for shipments exceeding risk thresholds.
 *
 * @param {object} options
 * @param {number} [options.limit=20] - Maximum alerts to fetch (default: 20)
 * @param {string} [options.risk_level="High"] - Filter by risk level ("High", "Medium", "Low", "All")
 * @param {string} [options.country=null] - Optional country filter
 * @returns {Promise<object>}
 */
export async function getAlerts({ limit = 20, risk_level = "High", country = null } = {}) {
  try {
    const params = new URLSearchParams();
    if (limit) params.append("limit", limit);
    if (risk_level) params.append("risk_level", risk_level);
    if (country) params.append("country", country);

    const query = params.toString() ? `?${params.toString()}` : "";
    const response = await fetch(`${API_URL}/alerts${query}`);

    let result = null;
    try {
      result = await response.json();
    } catch {
      result = null;
    }

    if (!response.ok) {
      const detailMsg =
        typeof result?.detail === "string"
          ? result.detail
          : result?.detail?.message ||
            (result?.detail ? JSON.stringify(result.detail) : `Unable to load alerts (HTTP ${response.status}).`);
      throw new Error(detailMsg);
    }

    return result;
  } catch (error) {
    console.error("Alerts API error:", error);
    if (error instanceof TypeError) {
      throw new Error("Unable to reach the alerts API. Please ensure the backend server is running.");
    }
    throw error;
  }
}


/**
 * Lookup a shipment by its real Order Id from the processed dataset.
 *
 * @param {number|string} orderId - The Order ID to lookup
 * @returns {Promise<object>}
 */
export async function getShipment(orderId) {
  try {
    const cleanId = String(orderId).trim();
    if (!cleanId) {
      throw new Error("Please enter a valid Order ID.");
    }

    const response = await fetch(`${API_URL}/shipments/${encodeURIComponent(cleanId)}`);
    const result = await response.json();

    if (!response.ok) {
      const message =
        typeof result.detail === "string"
          ? result.detail
          : result?.detail?.message || "Shipment not found.";
      throw new Error(message);
    }

    return result;
  } catch (error) {
    console.error("Shipment lookup API error:", error);
    throw error;
  }
}


/**
 * Fetch executive management decision metrics, unique order aggregations,
 * regional risk concentrations, and rule-based priority queue (Phase 8).
 *
 * @returns {Promise<object>}
 */
export async function getManagementSummary() {
  try {
    const response = await fetch(`${API_URL}/management-summary`);
    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        typeof result.detail === "string"
          ? result.detail
          : "Unable to load management summary."
      );
    }

    return result;
  } catch (error) {
    console.error("Management summary API error:", error);
    throw error;
  }
}


async function _fetchDomainJson(path, httpErrorPrefix, networkErrorMsg, { signal } = {}) {
  try {
    const response = await fetch(`${API_URL}${path}`, signal ? { signal } : undefined);

    let result = null;
    try {
      result = await response.json();
    } catch {
      result = null;
    }

    if (!response.ok) {
      const detailMsg =
        typeof result?.detail === "string"
          ? result.detail
          : result?.detail?.message ||
            (result?.detail ? JSON.stringify(result.detail) : `${httpErrorPrefix} (HTTP ${response.status}).`);
      throw new Error(detailMsg);
    }

    return result;
  } catch (error) {
    console.error(`${httpErrorPrefix}:`, error);
    if (error instanceof TypeError) {
      throw new Error(networkErrorMsg);
    }
    throw error;
  }
}


export async function getHealth({ signal = null } = {}) {
  return _fetchDomainJson(
    "/health",
    "Health API error",
    "Unable to reach the backend health API. Please ensure the backend server is running.",
    { signal }
  );
}


/**
 * Fetch supplier risk overview (Phase 2A). Returns `{ available: false, message }`
 * cleanly when supplier data/model is not yet integrated.
 */
export async function getSupplierRisk({ limit = 20, risk_level = null, signal = null } = {}) {
  const params = new URLSearchParams();
  if (limit) params.append("limit", limit);
  if (risk_level) params.append("risk_level", risk_level);
  const query = params.toString() ? `?${params.toString()}` : "";

  return _fetchDomainJson(
    `/suppliers/risk${query}`,
    "Supplier risk API error",
    "Unable to reach the supplier risk API. Please ensure the backend server is running.",
    { signal }
  );
}


/**
 * Fetch supplier risk detail for a specific supplier ID (Phase 2A).
 */
export async function getSupplier(supplierId, { signal = null } = {}) {
  const cleanId = String(supplierId ?? "").trim();
  if (!cleanId) {
    throw new Error("Please enter a valid Supplier ID.");
  }

  return _fetchDomainJson(
    `/suppliers/${encodeURIComponent(cleanId)}`,
    "Supplier detail API error",
    "Unable to reach the supplier detail API. Please ensure the backend server is running.",
    { signal }
  );
}


/**
 * Fetch inventory risk overview (Phase 2A). Returns `{ available: false, message }`
 * cleanly when inventory data/model is not yet integrated.
 */
export async function getInventoryRisk({ limit = 20, risk_level = null, signal = null } = {}) {
  const params = new URLSearchParams();
  if (limit) params.append("limit", limit);
  if (risk_level) params.append("risk_level", risk_level);
  const query = params.toString() ? `?${params.toString()}` : "";

  return _fetchDomainJson(
    `/inventory/risk${query}`,
    "Inventory risk API error",
    "Unable to reach the inventory risk API. Please ensure the backend server is running.",
    { signal }
  );
}


/**
 * Fetch inventory risk detail for a specific product/SKU ID (Phase 2A).
 */
export async function getInventory(productId, { signal = null } = {}) {
  const cleanId = String(productId ?? "").trim();
  if (!cleanId) {
    throw new Error("Please enter a valid Product ID.");
  }

  return _fetchDomainJson(
    `/inventory/${encodeURIComponent(cleanId)}`,
    "Inventory detail API error",
    "Unable to reach the inventory detail API. Please ensure the backend server is running.",
    { signal }
  );
}
