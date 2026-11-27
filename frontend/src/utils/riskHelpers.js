/* =========================================================
   RISK CLASSIFICATION, VALIDATION, GUIDANCE & EXPORT UTILS
   ========================================================= */

export const getRiskColor = (risk) => {
  const val = Number(risk);
  if (val >= 70) return "#ef4444";
  if (val >= 30) return "#f59e0b";
  return "#10b981";
};

export const getRiskLevel = (risk) => {
  const val = Number(risk);
  if (val >= 70) return "High";
  if (val >= 30) return "Medium";
  return "Low";
};

export const formatFeatureName = (rawName) => {
  if (!rawName) return "";
  let clean = String(rawName);
  if (clean.startsWith("num__")) {
    clean = clean.replace("num__", "");
  } else if (clean.startsWith("cat__")) {
    clean = clean.replace("cat__", "").replace("_", ": ");
  }
  return clean;
};

export const formatCompactCount = (num) => {
  if (num === null || num === undefined || Number.isNaN(Number(num))) return "—";
  const val = Number(num);
  if (val >= 1000) return `${(val / 1000).toFixed(1)}k`;
  return String(val);
};

export const validatePredictionInputs = (data) => {
  const requiredStrings = [
    "Shipping Mode",
    "Order Country",
    "Order Region",
    "Market",
    "Customer Segment",
    "Department Name",
    "Category Name"
  ];

  for (const key of requiredStrings) {
    if (!data[key] || String(data[key]).trim() === "") {
      return `Please select a valid value for '${key}'.`;
    }
  }

  const numericRules = [
    { key: "Days for shipment (scheduled)", label: "Scheduled Shipment Days", min: 0, max: 4, integer: true },
    { key: "Order Item Quantity", label: "Item Quantity", min: 1, max: 5, integer: true },
    { key: "Order Item Product Price", label: "Product Price", min: 0.01, max: 10000, integer: false },
    { key: "Order Item Discount Rate", label: "Discount Rate", min: 0, max: 0.25, integer: false },
    { key: "order_month", label: "Order Month", min: 1, max: 12, integer: true },
    { key: "order_dayofweek", label: "Day of Week", min: 0, max: 6, integer: true }
  ];

  for (const rule of numericRules) {
    const raw = data[rule.key];
    if (raw === "" || raw === null || raw === undefined) {
      return `${rule.label} is required.`;
    }
    const num = Number(raw);
    if (Number.isNaN(num) || !Number.isFinite(num)) {
      return `${rule.label} must be a valid number.`;
    }
    if (rule.integer && !Number.isInteger(num)) {
      return `${rule.label} must be a whole number.`;
    }
    if (num < rule.min || num > rule.max) {
      return `${rule.label} must be between ${rule.min} and ${rule.max}.`;
    }
  }

  return null;
};

export const buildPredictionGuidance = (pred, inputs) => {
  if (!pred || !inputs) return null;
  const prob = Number(pred.risk_probability ?? 0);
  const pct = Number(pred.risk_percentage ?? 0);
  const mode = inputs["Shipping Mode"];
  const days = Number(inputs["Days for shipment (scheduled)"]);
  const country = inputs["Order Country"];
  const region = inputs["Order Region"];
  const qty = Number(inputs["Order Item Quantity"]);

  let priority = "Low";
  const recommendations = [];

  if (prob >= 0.70) {
    priority = "High";
    recommendations.push({
      action: "Prioritize Shipment Monitoring",
      detail: `Flag shipment parameters for active tracking; predicted late-delivery risk is high (${pct}%).`,
      category: "Monitoring",
      urgency: "Immediate"
    });
  } else if (prob >= 0.30) {
    priority = "Medium";
    recommendations.push({
      action: "Standard Risk Watch",
      detail: `Monitor carrier handoffs; predicted risk (${pct}%) exceeds the ${(pred.threshold * 100).toFixed(0)}% model decision threshold.`,
      category: "Monitoring",
      urgency: "Standard"
    });
  } else {
    priority = "Low";
    recommendations.push({
      action: "Routine Processing",
      detail: `Predicted late-delivery risk (${pct}%) is below the model alert threshold. Maintain standard workflow.`,
      category: "Monitoring",
      urgency: "Routine"
    });
  }

  if (days <= 2 && prob >= 0.30) {
    recommendations.push({
      action: "Review Delivery Window",
      detail: `Validate the ${days}-day scheduled window against dispatch capacity for ${country}.`,
      category: "Schedule",
      urgency: prob >= 0.70 ? "Immediate" : "Standard"
    });
  }

  if (mode === "First Class" || mode === "Same Day") {
    recommendations.push({
      action: "Expedited Service Validation",
      detail: `${mode} shipping requires prioritized carrier handoff to preserve promised delivery speed.`,
      category: "Logistics",
      urgency: prob >= 0.70 ? "Immediate" : "Standard"
    });
  } else {
    recommendations.push({
      action: "Destination Corridor Check",
      detail: `Verify routing and handoff status for ${country} (${region}).`,
      category: "Logistics",
      urgency: "Standard"
    });
  }

  if (qty > 1) {
    recommendations.push({
      action: "Multi-Unit Packing Check",
      detail: `Verify fulfillment readiness for all ${qty} units to avoid split or delayed dispatch.`,
      category: "Fulfillment",
      urgency: "Standard"
    });
  }

  return {
    priority,
    recommendations,
    operational_signals: {
      risk_score: `${pct}%`,
      shipping_mode: mode,
      scheduled_days: days,
      destination_country: country,
      destination_region: region,
      item_count: qty,
      customer_segment: inputs["Customer Segment"]
    }
  };
};

export const downloadCsv = (filename, headers, rows) => {
  const escapeCell = (val) => {
    const str = val === null || val === undefined ? "" : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(","))
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
