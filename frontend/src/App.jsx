import { predictShipment } from "./api";
import { useState } from "react";

import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup
} from "react-leaflet";

import "leaflet/dist/leaflet.css";

import {
  LayoutDashboard, Users, Truck, Map, ChartNoAxesColumn,
  Bell, Network, FileText, Settings, Search, CalendarDays,
  ShieldAlert, Building2, Menu, ChevronDown, Clock,
  Package, Cloud, Ship, AlertTriangle, Globe
} from "lucide-react";

import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis,
  Tooltip, CartesianGrid
} from "recharts";

import "./App.css";

const regions = [
  { name: "Asia", risk: 82, color: "#ef4444" },
  { name: "Europe", risk: 64, color: "#f59e0b" },
  { name: "North America", risk: 38, color: "#eab308" },
  { name: "South America", risk: 29, color: "#10b981" },
  { name: "Africa", risk: 41, color: "#eab308" },
];

const factors = [
  ["Geopolitical Risk", "28%", Globe, "red"],
  ["Port Congestion", "24%", Ship, "orange"],
  ["Weather Events", "18%", Cloud, "blue"],
  ["Supplier Reliability", "16%", Building2, "blue"],
  ["Fuel Price Increase", "9%", Package, "blue"],
  ["Natural Disasters", "5%", AlertTriangle, "purple"],
];

const suppliers = [
  ["S001", "Global Parts Ltd", "China", "82%", "Port Congestion, Geopolitical", "high"],
  ["S002", "Tech Components", "India", "64%", "Delivery delays", "medium"],
  ["S003", "Auto Supply Co", "Germany", "58%", "Weather, Route disruption", "medium"],
  ["S004", "BuildRight Inc", "USA", "27%", "Low current risk", "low"],
  ["S005", "Prime Materials", "Brazil", "71%", "Supplier instability", "high"],
];

const timeline = [
  { date: "Sep 25", risk: 35 },
  { date: "Sep 29", risk: 48 },
  { date: "Oct 2", risk: 44 },
  { date: "Oct 6", risk: 55 },
  { date: "Oct 9", risk: 78 },
  { date: "Oct 13", risk: 65 },
  { date: "Oct 16", risk: 42 },
  { date: "Oct 20", risk: 58 },
  { date: "Oct 23", risk: 46 },
];

function App() {
  const testPrediction = async () => {
  const features = {
    "Shipping Mode": "Standard Class",
    "Days for shipment (scheduled)": 4,
    "Order Country": "India",
    "Order Region": "South Asia",
    "Market": "Asia Pacific",
    "Customer Segment": "Consumer",
    "Department Name": "Fan Shop",
    "Category Name": "Fishing",
    "Order Item Quantity": 2,
    "Order Item Product Price": 59.99,
    "Order Item Discount Rate": 0.1,
    "order_month": 11,
    "order_dayofweek": 2
  };

  const result = await predictShipment(features);
  console.log("ML Prediction:", result);
};
  const [selectedDate, setSelectedDate] = useState("2026-11-22");

  return (
    <div className="dashboard">
<button onClick={testPrediction}>
  Test ML Prediction
</button>
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><Package size={27} /></div>
          <span>SupplyChain <b>AI</b></span>
        </div>

        <nav>
          <p className="nav-label">WORKSPACE</p>
          <a className="selected"><LayoutDashboard />Dashboard</a>
          <a><Users />Suppliers</a>
          <a><Truck />Shipments</a>
          <a><Map />Risk Map</a>
          <a><ChartNoAxesColumn />Predictions</a>
          <a><Bell />Alerts <span className="nav-count">3</span></a>
          <a><Network />What-If Simulation</a>
          <a><FileText />Reports</a>
          <a><Settings />Settings</a>
        </nav>

        <div className="sidebar-footer">
          <div className="avatar">K</div>
          <div>
            <strong>Supply Chain AI</strong>
            <small>Risk Intelligence</small>
          </div>
        </div>
      </aside>

      {/* Main Area */}
      <main className="main-area">

        {/* Topbar */}
        <div className="topbar">
          <button className="menu-button"><Menu size={21} /></button>

          <div className="search-box">
            <Search size={17} />
            <input placeholder="Search supplier, shipment, region..." />
          </div>

          <button className="notification">
            <Bell size={20} /><i>3</i>
          </button>

          <div className="profile">
            <div className="avatar">K</div>
            <strong>Project Admin</strong>
            <ChevronDown size={16} />
          </div>
        </div>

        <div className="page-content">

          {/* Page Heading */}
          <header className="page-heading">
            <div>
              <h1>Supply Chain Risk Dashboard</h1>
              <p>AI-powered early warning system for supply chain disruptions</p>
            </div>

            {/* Interactive Date Picker */}
            <div className="date-picker-wrapper">
              <CalendarDays size={20} />

              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                onClick={(e) => e.currentTarget.showPicker()}
                className="date-input"
              />
            </div>
          </header>

          {/* Statistics */}
          <section className="stat-grid">

            <div className="stat-card">
              <div className="stat-icon red"><ShieldAlert /></div>
              <div>
                <p>Overall Risk Level</p>
                <h2 className="red-text">HIGH</h2>
                <small>Demo risk indicator</small>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon blue"><Truck /></div>
              <div>
                <p>Active Shipments</p>
                <h2>1,284 <span className="growth">▲ 12%</span></h2>
                <small>Demo shipment count</small>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon blue"><Building2 /></div>
              <div>
                <p>Suppliers Monitored</p>
                <h2>532 <span className="growth">▲ 5%</span></h2>
                <small>Demo supplier count</small>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon red"><AlertTriangle /></div>
              <div>
                <p>Disruption Alerts</p>
                <h2>12 <span className="negative">▲ 3</span></h2>
                <small>Demo alert count</small>
              </div>
            </div>

          </section>

          {/* Map and Risk Panels */}
          <section className="middle-grid">

            <div className="panel map-panel">
              <h3>Global Supply Chain Risk Map</h3>

              <div className="interactive-map">
                <MapContainer
                  center={[25, 20]}
                  zoom={2}
                  minZoom={2}
                  scrollWheelZoom={true}
                  style={{ height: "100%", width: "100%" }}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />

                  <CircleMarker
                    center={[35.86, 104.19]}
                    radius={12}
                    pathOptions={{
                      color: "#dc2626",
                      fillColor: "#dc2626",
                      fillOpacity: 0.8
                    }}
                  >
                    <Popup>
                      <strong>China</strong><br />
                      Risk Level: High<br />
                      Risk: Port congestion (demo)
                    </Popup>
                  </CircleMarker>

                  <CircleMarker
                    center={[20.59, 78.96]}
                    radius={10}
                    pathOptions={{
                      color: "#f59e0b",
                      fillColor: "#f59e0b",
                      fillOpacity: 0.8
                    }}
                  >
                    <Popup>
                      <strong>India</strong><br />
                      Risk Level: Medium<br />
                      Risk: Delivery delays (demo)
                    </Popup>
                  </CircleMarker>

                  <CircleMarker
                    center={[51.16, 10.45]}
                    radius={9}
                    pathOptions={{
                      color: "#f59e0b",
                      fillColor: "#f59e0b",
                      fillOpacity: 0.8
                    }}
                  >
                    <Popup>
                      <strong>Germany</strong><br />
                      Risk Level: Medium<br />
                      Risk: Weather disruption (demo)
                    </Popup>
                  </CircleMarker>

                  <CircleMarker
                    center={[37.09, -95.71]}
                    radius={9}
                    pathOptions={{
                      color: "#16a579",
                      fillColor: "#16a579",
                      fillOpacity: 0.8
                    }}
                  >
                    <Popup>
                      <strong>USA</strong><br />
                      Risk Level: Low<br />
                      Demo risk location
                    </Popup>
                  </CircleMarker>

                  <CircleMarker
                    center={[-14.23, -51.92]}
                    radius={9}
                    pathOptions={{
                      color: "#ef4444",
                      fillColor: "#ef4444",
                      fillOpacity: 0.8
                    }}
                  >
                    <Popup>
                      <strong>Brazil</strong><br />
                      Risk Level: High<br />
                      Risk: Supplier instability (demo)
                    </Popup>
                  </CircleMarker>

                </MapContainer>
              </div>
            </div>

            <div className="right-stack">

              <div className="panel region-panel">
                <h3>Risk by Region</h3>

                {regions.map((r) => (
                  <div className="region-row" key={r.name}>
                    <span>{r.name}</span>
                    <div className="region-track">
                      <div
                        style={{
                          width: `${r.risk}%`,
                          background: r.color
                        }}
                      />
                    </div>
                    <strong style={{ color: r.color }}>{r.risk}%</strong>
                  </div>
                ))}
              </div>

              <div className="panel factors-panel">
                <h3>Top Risk Factors</h3>

                {factors.map(([name, value, Icon, color]) => (
                  <div className="factor-row" key={name}>
                    <Icon className={color} size={16} />
                    <span>{name}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>

            </div>
          </section>

          {/* Bottom Dashboard Panels */}
          <section className="bottom-grid">

            <div className="panel supplier-panel">
              <div className="panel-heading">
                <h3>High Risk Suppliers</h3>
                <button>View All</button>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Supplier ID</th>
                      <th>Name</th>
                      <th>Location</th>
                      <th>Risk Level</th>
                      <th>Main Reason</th>
                    </tr>
                  </thead>

                  <tbody>
                    {suppliers.map((s) => (
                      <tr key={s[0]}>
                        <td>{s[0]}</td>
                        <td>{s[1]}</td>
                        <td>{s[2]}</td>
                        <td>
                          <span className={`risk-pill ${s[5]}`}>
                            {s[3]}
                          </span>
                        </td>
                        <td>{s[4]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="panel timeline-panel">
              <h3>Disruption Timeline</h3>
              <p className="subtext">Illustrative risk trend</p>

              <ResponsiveContainer width="100%" height={205}>
                <AreaChart data={timeline}>
                  <defs>
                    <linearGradient id="riskFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ef4444" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="#ef4444" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#e8edf3"
                  />

                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Tooltip />

                  <Area
                    type="monotone"
                    dataKey="risk"
                    stroke="#ef5555"
                    fill="url(#riskFill)"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="panel simulation-panel">
              <h3>What-If Simulation</h3>

              <select defaultValue="Shanghai Port Closure">
                <option>Shanghai Port Closure</option>
                <option>Severe Weather Disruption</option>
                <option>Supplier Shutdown</option>
              </select>

              <button className="simulate-button">Run Simulation</button>

              <div className="impact-box">
                <strong>Expected Impact <span>DEMO</span></strong>
                <p><Clock /> Delivery delay <b>+8 days</b></p>
                <p><Clock /> Cost increase <b>+17%</b></p>
                <p><Users /> Affected suppliers <b>12</b></p>
                <p><Package /> Affected products <b>34</b></p>
              </div>
            </div>

          </section>

          <footer>
            AI-Powered Supply Chain Risk Intelligence & Early Warning System
          </footer>

        </div>
      </main>
    </div>
  );
}

export default App;
