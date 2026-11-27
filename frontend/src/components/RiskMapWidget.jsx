import { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from "react-leaflet";
import { Globe, RefreshCw, AlertCircle } from "lucide-react";
import { regionCenters } from "../data/supplyChainMetadata";
import { getRiskColor, getRiskLevel } from "../utils/riskHelpers";

const normalizeRegionName = (name) => String(name || "").replace(/\s+/g, " ").trim();

function MapFocusController({ selectedRegion }) {
  const map = useMap();

  useEffect(() => {
    if (!selectedRegion) {
      map.setView([22, 15], 2, { animate: true });
      return;
    }
    const center = regionCenters[normalizeRegionName(selectedRegion)];
    if (center) {
      map.flyTo(center, 4, { duration: 0.7 });
    }
  }, [selectedRegion, map]);

  return null;
}

export default function RiskMapWidget({
  regions = [],
  countries = [],
  loading = false,
  error = "",
  onRetry,
  selectedRegion = null,
  onSelectRegion,
  riskFilter = "All",
  height = 360
}) {
  if (loading) {
    return (
      <div className="state-container loading" style={{ minHeight: height }}>
        <RefreshCw size={24} className="spinning" />
        <p>Loading regional risk coordinates...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="state-container error" style={{ minHeight: height }}>
        <AlertCircle size={24} className="red" />
        <p>{error}</p>
        {onRetry && (
          <button type="button" className="retry-btn" onClick={onRetry}>
            Retry
          </button>
        )}
      </div>
    );
  }

  const visibleRegions = (regions || []).filter((r) => {
    if (!regionCenters[normalizeRegionName(r.region)]) return false;
    if (!riskFilter || riskFilter === "All") return true;
    return getRiskLevel(Number(r.average_risk)).toLowerCase() === riskFilter.toLowerCase();
  });

  if (visibleRegions.length === 0) {
    return (
      <div className="state-container empty" style={{ minHeight: height }}>
        <Globe size={26} />
        <p>No regions match the selected risk filter.</p>
      </div>
    );
  }

  /* Hook for optional future country coordinates if backend supplies lat/lon */
  const countriesWithCoords = (countries || []).filter(
    (c) => Number.isFinite(Number(c.latitude)) && Number.isFinite(Number(c.longitude))
  );

  return (
    <div className="risk-map-container-shell">
      <div className="interactive-map" style={{ height: `${height}px` }}>
        <MapContainer
          center={[22, 15]}
          zoom={2}
          minZoom={2}
          scrollWheelZoom={true}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapFocusController selectedRegion={selectedRegion} />

          {visibleRegions.map((region) => {
            const regionName = normalizeRegionName(region.region);
            const center = regionCenters[regionName];
            if (!center) return null;

            const risk = Number(region.average_risk);
            const color = getRiskColor(risk);
            const level = getRiskLevel(risk);
            const isSelected = selectedRegion && normalizeRegionName(selectedRegion) === regionName;

            return (
              <CircleMarker
                key={regionName}
                center={center}
                radius={isSelected ? 15 : level === "High" ? 12 : level === "Medium" ? 10 : 8}
                pathOptions={{
                  color: isSelected ? "#1d4ed8" : color,
                  weight: isSelected ? 3 : 2,
                  fillColor: color,
                  fillOpacity: isSelected ? 0.95 : 0.78
                }}
                eventHandlers={{
                  click: () => {
                    if (onSelectRegion) onSelectRegion(regionName);
                  }
                }}
              >
                <Popup>
                  <div className="map-popup-card">
                    <strong>{regionName}</strong>
                    <div>Risk Level: <b>{level}</b></div>
                    <div>Average Risk: <b>{risk.toFixed(2)}%</b></div>
                    <div>Shipments: <b>{Number(region.shipments).toLocaleString()}</b></div>
                    <div>High-Risk Shipments: <b>{Number(region.high_risk_shipments).toLocaleString()}</b></div>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}

          {countriesWithCoords.map((c) => {
            const risk = Number(c.average_risk);
            const color = getRiskColor(risk);
            return (
              <CircleMarker
                key={`country-${c.country}`}
                center={[Number(c.latitude), Number(c.longitude)]}
                radius={6}
                pathOptions={{ color, fillColor: color, fillOpacity: 0.7 }}
              >
                <Popup>
                  <div className="map-popup-card">
                    <strong>{c.country}</strong>
                    <div>Average Risk: <b>{risk.toFixed(2)}%</b></div>
                    <div>Shipments: <b>{Number(c.shipments).toLocaleString()}</b></div>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>

      <div className="map-legend-row">
        <span className="legend-item-inline"><span className="legend-dot high" /> High Risk (≥70%)</span>
        <span className="legend-item-inline"><span className="legend-dot medium" /> Medium (30–69.99%)</span>
        <span className="legend-item-inline"><span className="legend-dot low" /> Low (&lt;30%)</span>
        {selectedRegion && onSelectRegion && (
          <button
            type="button"
            className="map-reset-btn"
            onClick={() => onSelectRegion(null)}
          >
            Reset Map View
          </button>
        )}
      </div>
    </div>
  );
}
