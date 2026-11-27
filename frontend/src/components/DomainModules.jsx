import { useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Package,
  Printer,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Sliders,
  Sun,
  Moon
} from "lucide-react";
import { downloadCsv, formatFeatureName } from "../utils/riskHelpers";

/* =========================================================
   REUSABLE ASYNC STATE CONTAINER
   ========================================================= */

export function StateNotice({ type = "loading", message, subtext, onRetry, retryLabel = "Retry" }) {
  return (
    <div className={`state-container ${type}`}>
      {type === "loading" && <RefreshCw size={24} className="spinning" />}
      {type === "error" && <AlertCircle size={24} className="red" />}
      {type === "empty" && <Package size={24} />}
      <p>{message}</p>
      {subtext && <small className="empty-subtext">{subtext}</small>}
      {type === "error" && onRetry && (
        <button type="button" className="retry-btn" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}

/* =========================================================
   PHASE 2A: TWO-STATE DOMAIN MODULE (SUPPLIER & INVENTORY)
   Shows clean unavailable notice until Person 1 connects
   the real dataset & trained model, or renders live API data.
   ========================================================= */

export function DomainRiskView({
  domainTitle,
  unavailableHeading,
  unavailableMessage,
  unavailableSubtext,
  iconType = "supplier",
  data,
  loading,
  error,
  onRefresh,
  selectedDetail,
  detailLoading,
  detailError,
  onInspectRecord,
  onCloseDetail
}) {
  const [query, setQuery] = useState("");
  const [riskFilter, setRiskFilter] = useState("All");
  const [sortOrder, setSortOrder] = useState("desc");

  const Icon = iconType === "supplier" ? Building2 : Package;
  const idKey = iconType === "supplier" ? "supplier_id" : "product_id";
  const nameKey = iconType === "supplier" ? "supplier_name" : "category";
  const idLabel = iconType === "supplier" ? "Supplier ID" : "Product / SKU ID";
  const nameLabel = iconType === "supplier" ? "Supplier Name" : "Category";

  if (loading) {
    return (
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>{domainTitle}</h2>
          </div>
        </div>
        <StateNotice type="loading" message={`Checking ${domainTitle.toLowerCase()} status...`} />
      </section>
    );
  }

  if (error) {
    return (
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>{domainTitle}</h2>
          </div>
          <button type="button" className="action-btn" onClick={onRefresh}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
        <StateNotice type="error" message={error} onRetry={onRefresh} />
      </section>
    );
  }

  if (!data || data.available !== true) {
    return (
      <section className="panel domain-unavailable-panel">
        <div className="panel-heading">
          <div className="panel-title-with-badge">
            <Icon size={22} className="title-icon blue" />
            <div>
              <h2>{unavailableHeading}</h2>
              <p className="subtext">Module status from live backend registry</p>
            </div>
          </div>
          <button type="button" className="action-btn" onClick={onRefresh}>
            <RefreshCw size={14} /> Check Availability
          </button>
        </div>

        <div className="domain-empty-box">
          <div className="domain-empty-icon">
            <Icon size={32} />
          </div>
          <h3>{unavailableHeading}</h3>
          <p className="domain-empty-primary">{unavailableMessage}</p>
          <p className="domain-empty-secondary">{unavailableSubtext}</p>
          <div className="domain-status-chip">
            <Info size={14} />
            <span>
              Backend Status: <strong>{data?.status || "disabled"}</strong> &middot; Integration Contract Ready
            </span>
          </div>
        </div>
      </section>
    );
  }

  const records = (data.records || [])
    .filter((rec) => {
      if (riskFilter !== "All" && String(rec.risk_level).toLowerCase() !== riskFilter.toLowerCase()) {
        return false;
      }
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const idMatch = String(rec[idKey] || "").toLowerCase().includes(q);
        const nameMatch = String(rec[nameKey] || "").toLowerCase().includes(q);
        const countryMatch = String(rec.country || "").toLowerCase().includes(q);
        return idMatch || nameMatch || countryMatch;
      }
      return true;
    })
    .slice()
    .sort((a, b) =>
      sortOrder === "desc"
        ? Number(b.risk_probability) - Number(a.risk_probability)
        : Number(a.risk_probability) - Number(b.risk_probability)
    );

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <div className="panel-title-with-badge">
            <Icon size={22} className="title-icon blue" />
            <h2>{domainTitle}</h2>
            <span className="alerts-count-badge">{records.length} Shown</span>
          </div>
          <p className="subtext">
            Model: {data.model} &middot; Decision Threshold: {(Number(data.threshold || 0.3) * 100).toFixed(0)}%
          </p>
        </div>

        <button type="button" className="action-btn" onClick={onRefresh}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="domain-toolbar">
        <div className="search-input-wrap compact">
          <Search size={16} className="search-icon-inside" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Filter by ${idLabel} or ${nameLabel}...`}
            className="order-id-input"
          />
        </div>

        <div className="alerts-tabs">
          {["All", "High", "Medium", "Low"].map((lvl) => (
            <button
              key={lvl}
              type="button"
              className={`tab-btn ${riskFilter === lvl ? "active" : ""}`}
              onClick={() => setRiskFilter(lvl)}
            >
              {lvl}
            </button>
          ))}
        </div>

        <select
          className="alerts-limit-select"
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value)}
        >
          <option value="desc">Highest Risk First</option>
          <option value="asc">Lowest Risk First</option>
        </select>
      </div>

      {records.length === 0 ? (
        <StateNotice type="empty" message={`No ${iconType} records match the current filters.`} />
      ) : (
        <div className="table-wrap">
          <table className="alerts-table">
            <thead>
              <tr>
                <th>{idLabel}</th>
                <th>{nameLabel}</th>
                <th>Risk Score</th>
                <th>Risk Level</th>
                <th>Model</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {records.map((rec, idx) => (
                <tr key={rec[idKey] || idx}>
                  <td><strong>{rec[idKey] ?? "—"}</strong></td>
                  <td>{rec[nameKey] ?? "—"}</td>
                  <td><strong>{Number(rec.risk_percentage).toFixed(2)}%</strong></td>
                  <td>
                    <span className={`risk-pill ${String(rec.risk_level || "low").toLowerCase()}`}>
                      {String(rec.risk_level || "").toUpperCase()}
                    </span>
                  </td>
                  <td>{rec.model}</td>
                  <td>
                    {rec[idKey] ? (
                      <button
                        type="button"
                        className="inline-link-btn"
                        onClick={() => onInspectRecord(rec[idKey])}
                      >
                        View Details
                      </button>
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(detailLoading || detailError || selectedDetail) && (
        <div className="domain-detail-drawer">
          <div className="panel-heading">
            <h3>{iconType === "supplier" ? "Supplier" : "Inventory"} Record Details</h3>
            <button type="button" className="action-btn" onClick={onCloseDetail}>
              Close
            </button>
          </div>
          {detailLoading ? (
            <StateNotice type="loading" message="Loading record details..." />
          ) : detailError ? (
            <StateNotice type="error" message={detailError} />
          ) : selectedDetail ? (
            <div className="shipment-info-grid">
              {Object.entries(selectedDetail).map(([k, v]) => (
                <div className="info-item" key={k}>
                  <small>{k}</small>
                  <strong>{String(v ?? "—")}</strong>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

/* =========================================================
   REPORTS PAGE (REAL BACKEND EXPORTS)
   ========================================================= */

export function ReportsView({
  riskSummary,
  riskLoading,
  riskError,
  onRetryRisk,
  managementData,
  managementLoading,
  managementError,
  onRetryManagement,
  alerts,
  alertsMeta,
  importanceData,
  onRefreshAll
}) {
  const exportRegionSummaryCsv = () => {
    if (!riskSummary?.regions) return;
    downloadCsv(
      "risk_summary_regions.csv",
      ["Region", "Shipments", "Average_Risk_Pct", "High_Risk_Shipments"],
      riskSummary.regions.map((r) => [r.region, r.shipments, r.average_risk, r.high_risk_shipments])
    );
  };

  const exportCountryRiskCsv = () => {
    if (!riskSummary?.countries) return;
    const sorted = riskSummary.countries
      .slice()
      .sort((a, b) => Number(b.high_risk_shipments) - Number(a.high_risk_shipments));
    downloadCsv(
      "shipment_country_risk_report.csv",
      ["Country", "Shipments", "Average_Risk_Pct", "High_Risk_Shipments"],
      sorted.map((c) => [c.country, c.shipments, c.average_risk, c.high_risk_shipments])
    );
  };

  const exportManagementCsv = () => {
    if (!managementData?.country_prioritization) return;
    downloadCsv(
      "management_prioritization_report.csv",
      ["Country", "Priority", "Total_Unique_Orders", "High_Risk_Orders", "High_Risk_Pct", "Avg_Risk_Pct"],
      managementData.country_prioritization.map((c) => [
        c.country,
        c.priority,
        c.total_orders,
        c.high_risk_orders,
        c.high_risk_pct,
        c.avg_risk
      ])
    );
  };

  const exportImportanceCsv = () => {
    if (!importanceData) return;
    downloadCsv(
      "model_feature_importance.csv",
      ["Feature_Formatted", "Raw_Feature_Name", "Importance"],
      importanceData.map((f) => [formatFeatureName(f.feature), f.feature, f.importance])
    );
  };

  const isLoading = riskLoading || managementLoading;

  return (
    <section className="single-view-section">
      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>Risk Intelligence Reports &amp; Exports</h2>
            <p className="subtext">
              Downloadable CSV reports generated strictly from live backend ML scoring and dataset summaries.
            </p>
          </div>
          <div className="report-header-actions">
            <button type="button" className="action-btn" onClick={onRefreshAll} disabled={isLoading}>
              <RefreshCw size={14} className={isLoading ? "spinning" : ""} /> Refresh Data
            </button>
            <button type="button" className="action-btn primary" onClick={() => window.print()}>
              <Printer size={14} /> Print View
            </button>
          </div>
        </div>

        {(riskError || managementError) && (
          <StateNotice
            type="error"
            message={riskError || managementError}
            onRetry={riskError ? onRetryRisk : onRetryManagement}
          />
        )}

        <div className="reports-grid">
          {/* REPORT 1: RISK SUMMARY */}
          <div className="report-card">
            <div className="report-card-top">
              <div className="stat-icon blue"><FileSpreadsheet size={22} /></div>
              <div>
                <h3>Risk Summary Report</h3>
                <p>Global risk metrics &amp; regional exposure ({riskSummary?.regions?.length || 0} regions)</p>
              </div>
            </div>
            {riskSummary ? (
              <div className="report-metrics-list">
                <div><span>Overall Risk</span><strong>{riskSummary.overall_risk}%</strong></div>
                <div><span>High Risk Records</span><strong className="red-text">{Number(riskSummary.risk_distribution?.high || 0).toLocaleString()}</strong></div>
                <div><span>Medium Risk Records</span><strong className="orange-text">{Number(riskSummary.risk_distribution?.medium || 0).toLocaleString()}</strong></div>
                <div><span>Low Risk Records</span><strong className="green-text">{Number(riskSummary.risk_distribution?.low || 0).toLocaleString()}</strong></div>
              </div>
            ) : (
              <p className="subtext">Loading summary data...</p>
            )}
            <button
              type="button"
              className="simulate-button"
              disabled={!riskSummary?.regions?.length}
              onClick={exportRegionSummaryCsv}
            >
              <Download size={14} /> Export Regional CSV
            </button>
          </div>

          {/* REPORT 2: SHIPMENT RISK */}
          <div className="report-card">
            <div className="report-card-top">
              <div className="stat-icon red"><ShieldAlert size={22} /></div>
              <div>
                <h3>Shipment Risk Report</h3>
                <p>Country concentration across {riskSummary?.countries?.length || 0} countries &amp; alert feed</p>
              </div>
            </div>
            {riskSummary ? (
              <div className="report-metrics-list">
                <div><span>Shipments Scored</span><strong>{Number(riskSummary.shipments).toLocaleString()}</strong></div>
                <div><span>High-Risk Alerts (≥70%)</span><strong className="red-text">{Number(alertsMeta?.total_alerts ?? riskSummary.risk_distribution?.high ?? 0).toLocaleString()}</strong></div>
                <div><span>Top Sample Alerts Loaded</span><strong>{alerts?.length ?? 0}</strong></div>
                <div><span>Countries Monitored</span><strong>{riskSummary.countries?.length ?? 0}</strong></div>
              </div>
            ) : (
              <p className="subtext">Loading shipment metrics...</p>
            )}
            <button
              type="button"
              className="simulate-button"
              disabled={!riskSummary?.countries?.length}
              onClick={exportCountryRiskCsv}
            >
              <Download size={14} /> Export Country CSV
            </button>
          </div>

          {/* REPORT 3: MANAGEMENT REPORT */}
          <div className="report-card">
            <div className="report-card-top">
              <div className="stat-icon orange-icon"><Building2 size={22} /></div>
              <div>
                <h3>Management Prioritization Report</h3>
                <p>Unique order aggregation &amp; rule-based country priority rankings</p>
              </div>
            </div>
            {managementData ? (
              <div className="report-metrics-list">
                <div><span>Unique Orders Scored</span><strong>{Number(managementData.kpis?.total_unique_orders).toLocaleString()}</strong></div>
                <div><span>High-Risk Orders</span><strong className="red-text">{Number(managementData.kpis?.high_risk_orders).toLocaleString()} ({managementData.kpis?.high_risk_orders_pct}%)</strong></div>
                <div><span>Average Order Risk</span><strong>{managementData.kpis?.avg_order_risk}%</strong></div>
                <div><span>Executive Queue Items</span><strong>{managementData.priority_queue?.length ?? 0}</strong></div>
              </div>
            ) : (
              <p className="subtext">Loading management summary...</p>
            )}
            <button
              type="button"
              className="simulate-button"
              disabled={!managementData?.country_prioritization?.length}
              onClick={exportManagementCsv}
            >
              <Download size={14} /> Export Management CSV
            </button>
          </div>

          {/* REPORT 4: MODEL EXPLAINABILITY */}
          <div className="report-card">
            <div className="report-card-top">
              <div className="stat-icon blue"><Sliders size={22} /></div>
              <div>
                <h3>Global Explainability Report</h3>
                <p>Trained model feature weights (global reliance, non-causal)</p>
              </div>
            </div>
            <div className="report-metrics-list">
              <div><span>Features Returned</span><strong>{importanceData?.length ?? 0}</strong></div>
              <div>
                <span>Top Feature</span>
                <strong>{importanceData?.[0] ? formatFeatureName(importanceData[0].feature) : "—"}</strong>
              </div>
              <div>
                <span>Top Weight</span>
                <strong>{importanceData?.[0] ? `${(importanceData[0].importance * 100).toFixed(2)}%` : "—"}</strong>
              </div>
            </div>
            <button
              type="button"
              className="simulate-button"
              disabled={!importanceData?.length}
              onClick={exportImportanceCsv}
            >
              <Download size={14} /> Export Feature Weights CSV
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* =========================================================
   SETTINGS PAGE (HEALTH, THRESHOLD, REGISTRY, THEME)
   ========================================================= */

export function SettingsView({
  healthData,
  healthLoading,
  healthError,
  onRefreshHealth,
  supplierData,
  inventoryData,
  theme,
  onToggleTheme
}) {
  const registeredModels = healthData?.registered_models
    ? Object.entries(healthData.registered_models)
    : [];

  return (
    <section className="single-view-section settings-grid">
      {/* API & MODEL STATUS */}
      <div className="panel">
        <div className="panel-heading">
          <div className="panel-title-with-badge">
            <Server size={20} className="title-icon blue" />
            <h3>API &amp; Model Status</h3>
          </div>
          <button type="button" className="action-btn" onClick={onRefreshHealth} disabled={healthLoading}>
            <RefreshCw size={14} className={healthLoading ? "spinning" : ""} /> Refresh Status
          </button>
        </div>

        {healthLoading ? (
          <StateNotice type="loading" message="Querying /health endpoint..." />
        ) : healthError ? (
          <StateNotice type="error" message={healthError} onRetry={onRefreshHealth} />
        ) : healthData ? (
          <div className="settings-kv-grid">
            <div className="info-item">
              <small>Backend Connected</small>
              <strong className={healthData.status === "healthy" ? "green-text" : "red-text"}>
                {healthData.status === "healthy" ? "Connected (Healthy)" : `Degraded (${healthData.status})`}
              </strong>
            </div>
            <div className="info-item">
              <small>Model Loaded</small>
              <strong className={healthData.model_loaded ? "green-text" : "red-text"}>
                {healthData.model_loaded ? "Loaded & Ready" : "Not Loaded"}
              </strong>
            </div>
            <div className="info-item">
              <small>Active Shipment Model</small>
              <strong>{healthData.model || "—"}</strong>
            </div>
            <div className="info-item">
              <small>Input Features</small>
              <strong>{healthData.features ?? "—"} features</strong>
            </div>
            <div className="info-item">
              <small>Supplier Integration</small>
              <strong>{supplierData?.available ? "Integrated" : "Pending (Disabled)"}</strong>
            </div>
            <div className="info-item">
              <small>Inventory Integration</small>
              <strong>{inventoryData?.available ? "Integrated" : "Pending (Disabled)"}</strong>
            </div>
          </div>
        ) : null}
      </div>

      {/* RISK THRESHOLD + APPEARANCE */}
      <div className="panel">
        <div className="panel-heading">
          <div className="panel-title-with-badge">
            <Sliders size={20} className="title-icon blue" />
            <h3>Risk Threshold &amp; Appearance</h3>
          </div>
        </div>

        <div className="threshold-readonly-card">
          <div className="threshold-header">
            <span>Backend Decision Threshold</span>
            <strong>
              {healthData?.threshold !== undefined
                ? `${(Number(healthData.threshold) * 100).toFixed(0)}% (${healthData.threshold})`
                : "30% (0.30)"}
            </strong>
          </div>
          <p className="subtext" style={{ marginTop: "6px", marginBottom: "10px" }}>
            Read-only configuration governed by the backend model registry. Predictions &ge; 30% trigger Late Delivery Risk; &ge; 70% trigger High Risk.
          </p>
          <div className="threshold-bands">
            <span className="risk-pill low">Low &lt; 30%</span>
            <span className="risk-pill medium">Medium 30–69.99%</span>
            <span className="risk-pill high">High ≥ 70%</span>
          </div>
        </div>

        <div className="appearance-row">
          <div>
            <strong>Workspace Appearance</strong>
            <p className="subtext" style={{ marginTop: "4px", marginBottom: 0 }}>
              Switch the main workspace between clean Light mode and Dark mode.
            </p>
          </div>
          <button type="button" className="action-btn primary" onClick={onToggleTheme}>
            {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
            {theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
          </button>
        </div>
      </div>

      {/* REGISTERED DOMAINS */}
      <div className="panel settings-full-span">
        <div className="panel-heading">
          <div>
            <h3>Model Registry &amp; Domain Status</h3>
            <p className="subtext">Live status reported by backend /health from model_registry.json</p>
          </div>
        </div>
        {registeredModels.length === 0 ? (
          <StateNotice type="empty" message="No registered domains reported by /health." />
        ) : (
          <div className="table-wrap">
            <table className="alerts-table">
              <thead>
                <tr>
                  <th>Domain Key</th>
                  <th>Status</th>
                  <th>Enabled</th>
                  <th>Loaded</th>
                  <th>Algorithm</th>
                  <th>Artifact Path</th>
                </tr>
              </thead>
              <tbody>
                {registeredModels.map(([domainKey, info]) => (
                  <tr key={domainKey}>
                    <td><strong>{domainKey}</strong></td>
                    <td>
                      <span className={`risk-pill ${info.loaded ? "low" : "medium"}`}>
                        {info.status || (info.enabled ? "enabled" : "disabled")}
                      </span>
                    </td>
                    <td>{info.enabled ? <CheckCircle2 size={15} className="green-text" /> : "No"}</td>
                    <td>{info.loaded ? <CheckCircle2 size={15} className="green-text" /> : "No"}</td>
                    <td>{info.algorithm || "—"}</td>
                    <td><code>{info.file || "—"}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
