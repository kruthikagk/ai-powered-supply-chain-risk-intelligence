import { useEffect, useMemo, useRef, useState } from "react";
import {
  predictShipment,
  getRiskSummary,
  simulateScenario,
  getFeatureImportance,
  getAlerts,
  getShipment,
  getManagementSummary,
  getSupplierRisk,
  getSupplier,
  getInventoryRisk,
  getInventory,
  getHealth
} from "./api";

import "leaflet/dist/leaflet.css";

import {
  LayoutDashboard,
  Building2,
  Package,
  Truck,
  Map as MapIcon,
  ChartNoAxesColumn,
  Bell,
  Sliders,
  Briefcase,
  FileText,
  Settings as SettingsIcon,
  Search,
  CalendarDays,
  ShieldAlert,
  Menu,
  ChevronDown,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  Info,
  AlertCircle,
  CheckCircle2,
  Layers,
  Target,
  Box,
  X,
  RotateCcw,
  Sun,
  Moon
} from "lucide-react";

import {
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  Cell
} from "recharts";

import {
  shippingModes,
  countries,
  markets,
  customerSegments,
  departments,
  categories,
  countryRegions,
  SCENARIO_PRESETS,
  DEFAULT_BASELINE
} from "./data/supplyChainMetadata";

import {
  getRiskColor,
  getRiskLevel,
  formatFeatureName,
  formatCompactCount,
  validatePredictionInputs,
  buildPredictionGuidance
} from "./utils/riskHelpers";

import RiskMapWidget from "./components/RiskMapWidget";
import {
  StateNotice,
  DomainRiskView,
  ReportsView,
  SettingsView
} from "./components/DomainModules";

import "./App.css";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, section: "CORE" },
  { id: "suppliers", label: "Suppliers", icon: Building2, section: "CORE" },
  { id: "inventory", label: "Inventory", icon: Package, section: "CORE" },
  { id: "shipments", label: "Shipments", icon: Truck, section: "OPERATIONS" },
  { id: "map", label: "Risk Map", icon: MapIcon, section: "OPERATIONS" },
  { id: "prediction", label: "Predictions", icon: ChartNoAxesColumn, section: "OPERATIONS" },
  { id: "alerts", label: "Alerts", icon: Bell, section: "OPERATIONS", hasBadge: true },
  { id: "simulation", label: "What-If Simulation", icon: Sliders, section: "OPERATIONS" },
  { id: "analytics", label: "Management", icon: Briefcase, section: "INTELLIGENCE" },
  { id: "reports", label: "Reports", icon: FileText, section: "INTELLIGENCE" },
  { id: "settings", label: "Settings", icon: SettingsIcon, section: "SYSTEM" }
];

const PAGE_TITLES = {
  dashboard: {
    title: "Supply Chain Risk Dashboard",
    subtitle: "AI-powered early warning system for supply chain disruptions"
  },
  suppliers: {
    title: "Supplier Risk Intelligence",
    subtitle: "Supplier disruption scoring and reliability monitoring"
  },
  inventory: {
    title: "Inventory Risk Intelligence",
    subtitle: "SKU-level stockout and replenishment vulnerability monitoring"
  },
  shipments: {
    title: "Shipment Search & Detail Intelligence",
    subtitle: "Order-level lookups, line-item breakdown, and operational risk recommendations"
  },
  map: {
    title: "Global Supply Chain Risk Map",
    subtitle: "Regional risk density and country exposure derived from ML-scored shipments"
  },
  prediction: {
    title: "Shipment Risk Prediction",
    subtitle: "Real-time 13-feature late-delivery inference via the trained Random Forest model"
  },
  alerts: {
    title: "Early Warning Alerts",
    subtitle: "ML-scored shipments ranked by predicted late-delivery probability"
  },
  simulation: {
    title: "What-If Scenario Simulation",
    subtitle: "Compare baseline vs. modified shipment parameters on POST /simulate"
  },
  analytics: {
    title: "Management Decision & Risk Prioritization",
    subtitle: "Order-level executive KPIs, regional concentration, and priority queues"
  },
  reports: {
    title: "Risk Reports & CSV Exports",
    subtitle: "Export real backend-computed risk summaries and model explainability data"
  },
  settings: {
    title: "System Settings & Model Status",
    subtitle: "Backend API health, read-only risk thresholds, and domain integration registry"
  }
};

function App() {
  /* ---------------------------------------------------------
     NAVIGATION, SIDEBAR & THEME STATE
     --------------------------------------------------------- */
  const [activeTab, setActiveTab] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("sc_risk_theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      try {
        localStorage.setItem("sc_risk_theme", next);
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  };

  const handleTabSelect = (tab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleSidebar = () => {
    if (window.innerWidth <= 850) {
      setMobileMenuOpen((prev) => !prev);
    } else {
      setSidebarOpen((prev) => !prev);
    }
  };

  /* ---------------------------------------------------------
     HEADER POPOVERS (SEARCH, NOTIFICATIONS, PROFILE)
     --------------------------------------------------------- */
  const [globalQuery, setGlobalQuery] = useState("");
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const headerControlsRef = useRef(null);
  const searchBoxRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target)) {
        setSearchDropdownOpen(false);
      }
      if (headerControlsRef.current && !headerControlsRef.current.contains(event.target)) {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setSearchDropdownOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  /* ---------------------------------------------------------
     CORE BACKEND STATES
     --------------------------------------------------------- */
  const [healthData, setHealthData] = useState(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState("");

  const [riskSummary, setRiskSummary] = useState(null);
  const [riskLoading, setRiskLoading] = useState(true);
  const [riskError, setRiskError] = useState("");

  const [importanceData, setImportanceData] = useState(null);
  const [importanceLoading, setImportanceLoading] = useState(true);
  const [importanceError, setImportanceError] = useState("");

  const [managementData, setManagementData] = useState(null);
  const [managementLoading, setManagementLoading] = useState(true);
  const [managementError, setManagementError] = useState("");

  /* Notification Bell keeps a dedicated High-Risk summary feed */
  const [highAlerts, setHighAlerts] = useState([]);
  const [highAlertsMeta, setHighAlertsMeta] = useState(null);
  const [highAlertsLoading, setHighAlertsLoading] = useState(true);

  /* Alerts Page State */
  const [alerts, setAlerts] = useState(null);
  const [alertsMeta, setAlertsMeta] = useState(null);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [alertsError, setAlertsError] = useState("");
  const [alertsFilter, setAlertsFilter] = useState("High");
  const [alertsCountry, setAlertsCountry] = useState("");
  const [alertsLimit, setAlertsLimit] = useState(20);

  /* Supplier & Inventory State (Phase 2A) */
  const [supplierData, setSupplierData] = useState(null);
  const [supplierLoading, setSupplierLoading] = useState(true);
  const [supplierError, setSupplierError] = useState("");
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [supplierDetailLoading, setSupplierDetailLoading] = useState(false);
  const [supplierDetailError, setSupplierDetailError] = useState("");

  const [inventoryData, setInventoryData] = useState(null);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState("");
  const [selectedInventory, setSelectedInventory] = useState(null);
  const [inventoryDetailLoading, setInventoryDetailLoading] = useState(false);
  const [inventoryDetailError, setInventoryDetailError] = useState("");

  /* Dashboard & Risk Map Interaction State */
  const [dashboardSelectedRegion, setDashboardSelectedRegion] = useState(null);
  const [showAllDashboardRegions, setShowAllDashboardRegions] = useState(false);
  const [mapRiskFilter, setMapRiskFilter] = useState("All");
  const [mapSelectedRegion, setMapSelectedRegion] = useState(null);
  const [mapSelectedCountry, setMapSelectedCountry] = useState(null);
  const [mapCountryQuery, setMapCountryQuery] = useState("");
  const [showAllMgmtCountries, setShowAllMgmtCountries] = useState(false);

  /* Shipment Search & Detail Intelligence State */
  const [searchOrderId, setSearchOrderId] = useState("");
  const [searchedShipment, setSearchedShipment] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");

  /* Prediction Form State */
  const [formData, setFormData] = useState({ ...DEFAULT_BASELINE });
  const [prediction, setPrediction] = useState(null);
  const [predictionInputs, setPredictionInputs] = useState(null);
  const [predictionLoading, setPredictionLoading] = useState(false);
  const [predictionError, setPredictionError] = useState("");

  /* What-If Simulation State */
  const [simBaseline, setSimBaseline] = useState({ ...DEFAULT_BASELINE });
  const [simPresetId, setSimPresetId] = useState("increase_delay");
  const [simResult, setSimResult] = useState(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState("");

  /* ---------------------------------------------------------
     API LOADERS
     --------------------------------------------------------- */
  const loadHealth = async () => {
    try {
      setHealthLoading(true);
      setHealthError("");
      const result = await getHealth();
      setHealthData(result);
    } catch (err) {
      setHealthError(err?.message || "Unable to verify backend API status.");
    } finally {
      setHealthLoading(false);
    }
  };

  const loadRiskSummary = async () => {
    try {
      setRiskLoading(true);
      setRiskError("");
      const result = await getRiskSummary();
      setRiskSummary(result);
    } catch (error) {
      setRiskError(error?.message || "Unable to load ML risk data. Is the backend running?");
    } finally {
      setRiskLoading(false);
    }
  };

  const loadImportance = async () => {
    try {
      setImportanceLoading(true);
      setImportanceError("");
      const result = await getFeatureImportance();
      setImportanceData(result?.features || []);
    } catch (err) {
      setImportanceError(err?.message || "Unable to load model explainability data.");
    } finally {
      setImportanceLoading(false);
    }
  };

  const loadManagement = async () => {
    try {
      setManagementLoading(true);
      setManagementError("");
      const result = await getManagementSummary();
      setManagementData(result);
    } catch (err) {
      setManagementError(err?.message || "Unable to load management decision summary.");
    } finally {
      setManagementLoading(false);
    }
  };

  const loadHighAlertsFeed = async () => {
    try {
      setHighAlertsLoading(true);
      const result = await getAlerts({ risk_level: "High", limit: 8 });
      setHighAlerts(result?.alerts || []);
      setHighAlertsMeta({
        total_alerts: result?.total_alerts ?? 0,
        threshold: result?.threshold ?? 0.3
      });
    } catch {
      /* Preserve clean fallback if backend offline */
    } finally {
      setHighAlertsLoading(false);
    }
  };

  const loadAlerts = async (
    filter = alertsFilter,
    limit = alertsLimit,
    country = alertsCountry
  ) => {
    try {
      setAlertsLoading(true);
      setAlertsError("");
      const result = await getAlerts({
        risk_level: filter,
        limit,
        country: country || null
      });
      setAlerts(result?.alerts || []);
      setAlertsMeta({
        total_alerts: result?.total_alerts ?? 0,
        threshold: result?.threshold ?? 0.3,
        high_risk_threshold: result?.high_risk_threshold ?? 0.7
      });
    } catch (err) {
      setAlertsError(err?.message || "Unable to load early warning alerts.");
    } finally {
      setAlertsLoading(false);
    }
  };

  const loadSuppliers = async () => {
    try {
      setSupplierLoading(true);
      setSupplierError("");
      const res = await getSupplierRisk();
      setSupplierData(res);
    } catch (err) {
      setSupplierError(err?.message || "Unable to check supplier integration status.");
    } finally {
      setSupplierLoading(false);
    }
  };

  const loadInventory = async () => {
    try {
      setInventoryLoading(true);
      setInventoryError("");
      const res = await getInventoryRisk();
      setInventoryData(res);
    } catch (err) {
      setInventoryError(err?.message || "Unable to check inventory integration status.");
    } finally {
      setInventoryLoading(false);
    }
  };

  const refreshAllWorkspaceData = () => {
    loadHealth();
    loadRiskSummary();
    loadImportance();
    loadManagement();
    loadHighAlertsFeed();
    loadSuppliers();
    loadInventory();
  };

  useEffect(() => {
    refreshAllWorkspaceData();
  }, []);

  useEffect(() => {
    loadAlerts(alertsFilter, alertsLimit, alertsCountry);
  }, [alertsFilter, alertsLimit, alertsCountry]);

  /* ---------------------------------------------------------
     ENTITY ACTIONS (SHIPMENTS, SUPPLIERS, INVENTORY, MAP)
     --------------------------------------------------------- */
  const handleSearch = async (e, overrideId = null) => {
    if (e && e.preventDefault) e.preventDefault();
    const targetId =
      overrideId !== null ? String(overrideId).trim() : String(searchOrderId).trim();

    if (!targetId) {
      setSearchError("Please enter a valid numeric Order ID.");
      setSearchedShipment(null);
      return;
    }

    try {
      setSearchLoading(true);
      setSearchError("");
      setSearchedShipment(null);
      const result = await getShipment(targetId);
      setSearchedShipment(result);
      setSearchOrderId(targetId);
    } catch (err) {
      setSearchError(err?.message || "Shipment not found.");
    } finally {
      setSearchLoading(false);
    }
  };

  const openShipmentById = (orderId) => {
    handleTabSelect("shipments");
    setSearchDropdownOpen(false);
    handleSearch(null, orderId);
  };

  const handleInspectSupplier = async (supplierId) => {
    try {
      setSupplierDetailLoading(true);
      setSupplierDetailError("");
      const res = await getSupplier(supplierId);
      setSelectedSupplier(res);
    } catch (err) {
      setSupplierDetailError(err?.message || "Unable to load supplier details.");
    } finally {
      setSupplierDetailLoading(false);
    }
  };

  const handleInspectInventory = async (productId) => {
    try {
      setInventoryDetailLoading(true);
      setInventoryDetailError("");
      const res = await getInventory(productId);
      setSelectedInventory(res);
    } catch (err) {
      setInventoryDetailError(err?.message || "Unable to load inventory details.");
    } finally {
      setInventoryDetailLoading(false);
    }
  };

  const focusCountryOnMap = (countryObj) => {
    const cname = countryObj?.country;
    const mappedRegions = cname ? countryRegions[cname] : null;
    const focusReg =
      mappedRegions && mappedRegions.length > 0
        ? String(mappedRegions[0]).replace(/\s+/g, " ").trim()
        : null;
    setMapSelectedCountry(countryObj || null);
    setMapSelectedRegion(focusReg);
    setMapRiskFilter("All");
    handleTabSelect("map");
    setSearchDropdownOpen(false);
  };

  const focusRegionOnMap = (regionName) => {
    setMapSelectedRegion(String(regionName).replace(/\s+/g, " ").trim());
    setMapSelectedCountry(null);
    setMapRiskFilter("All");
    handleTabSelect("map");
    setSearchDropdownOpen(false);
  };

  /* ---------------------------------------------------------
     GLOBAL SEARCH MATCHING (BACKEND-BACKED ONLY)
     --------------------------------------------------------- */
  const globalSearchResults = useMemo(() => {
    const q = globalQuery.trim();
    if (!q) return null;
    const qLower = q.toLowerCase();
    const isNumeric = /^\d+$/.test(q);

    const items = [];

    if (isNumeric) {
      items.push({
        type: "shipment",
        title: `Lookup Shipment Order #${q}`,
        subtitle: "Open Shipment Intelligence via GET /shipments/{order_id}",
        payload: q
      });
    }

    (highAlerts || [])
      .filter((a) => a.order_id && String(a.order_id).includes(q))
      .slice(0, 3)
      .forEach((a) => {
        if (String(a.order_id) !== q) {
          items.push({
            type: "alert-order",
            title: `Order #${a.order_id} (${Number(a.risk_percentage).toFixed(1)}% Risk)`,
            subtitle: `${a.country} · ${a.region} · ${a.shipping_mode}`,
            payload: a.order_id
          });
        }
      });

    (riskSummary?.regions || [])
      .filter((r) => String(r.region || "").toLowerCase().includes(qLower))
      .slice(0, 4)
      .forEach((r) => {
        items.push({
          type: "region",
          title: String(r.region).trim(),
          subtitle: `Region · Avg Risk ${Number(r.average_risk).toFixed(1)}% · ${Number(r.shipments).toLocaleString()} shipments`,
          payload: r.region
        });
      });

    (riskSummary?.countries || [])
      .filter((c) => String(c.country || "").toLowerCase().includes(qLower))
      .sort((a, b) => Number(b.shipments) - Number(a.shipments))
      .slice(0, 4)
      .forEach((c) => {
        items.push({
          type: "country",
          title: c.country,
          subtitle: `Country · Avg Risk ${Number(c.average_risk).toFixed(1)}% · ${Number(c.shipments).toLocaleString()} shipments`,
          payload: c
        });
      });

    if (supplierData?.available === true) {
      (supplierData.records || [])
        .filter(
          (s) =>
            String(s.supplier_id || "").toLowerCase().includes(qLower) ||
            String(s.supplier_name || "").toLowerCase().includes(qLower)
        )
        .slice(0, 3)
        .forEach((s) => {
          items.push({
            type: "supplier",
            title: `${s.supplier_name || s.supplier_id}`,
            subtitle: `Supplier #${s.supplier_id} · ${s.risk_percentage}% (${s.risk_level})`,
            payload: s.supplier_id
          });
        });
    }

    if (inventoryData?.available === true) {
      (inventoryData.records || [])
        .filter(
          (inv) =>
            String(inv.product_id || "").toLowerCase().includes(qLower) ||
            String(inv.category || "").toLowerCase().includes(qLower)
        )
        .slice(0, 3)
        .forEach((inv) => {
          items.push({
            type: "inventory",
            title: `${inv.product_id} (${inv.category || "SKU"})`,
            subtitle: `Inventory · ${inv.risk_percentage}% (${inv.risk_level})`,
            payload: inv.product_id
          });
        });
    }

    return items;
  }, [globalQuery, riskSummary, highAlerts, supplierData, inventoryData]);

  const handleGlobalSearchResultClick = (res) => {
    if (!res) return;
    if (res.type === "shipment" || res.type === "alert-order") {
      openShipmentById(res.payload);
    } else if (res.type === "region") {
      focusRegionOnMap(res.payload);
    } else if (res.type === "country") {
      focusCountryOnMap(res.payload);
    } else if (res.type === "supplier") {
      handleTabSelect("suppliers");
      handleInspectSupplier(res.payload);
      setSearchDropdownOpen(false);
    } else if (res.type === "inventory") {
      handleTabSelect("inventory");
      handleInspectInventory(res.payload);
      setSearchDropdownOpen(false);
    }
  };

  const handleGlobalSearchSubmit = (e) => {
    e.preventDefault();
    if (!globalQuery.trim()) return;
    if (globalSearchResults && globalSearchResults.length > 0) {
      handleGlobalSearchResultClick(globalSearchResults[0]);
    } else {
      setSearchDropdownOpen(true);
    }
  };

  /* ---------------------------------------------------------
     PREDICTION & SIMULATION HANDLERS
     --------------------------------------------------------- */
  const handlePredictionChange = (event) => {
    const { name, value } = event.target;
    if (name === "Order Country") {
      const validRegions = countryRegions[value] || [];
      setFormData((prev) => ({
        ...prev,
        "Order Country": value,
        "Order Region": validRegions.length > 0 ? validRegions[0] : ""
      }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handlePredictionSubmit = async (event) => {
    event.preventDefault();
    const validationError = validatePredictionInputs(formData);
    if (validationError) {
      setPredictionError(validationError);
      setPrediction(null);
      setPredictionInputs(null);
      return;
    }

    try {
      setPredictionLoading(true);
      setPredictionError("");
      setPrediction(null);

      const features = {
        ...formData,
        "Days for shipment (scheduled)": Number(formData["Days for shipment (scheduled)"]),
        "Order Item Quantity": Number(formData["Order Item Quantity"]),
        "Order Item Product Price": Number(formData["Order Item Product Price"]),
        "Order Item Discount Rate": Number(formData["Order Item Discount Rate"]),
        order_month: Number(formData.order_month),
        order_dayofweek: Number(formData.order_dayofweek)
      };

      const result = await predictShipment(features);
      setPrediction(result);
      setPredictionInputs(features);
    } catch (error) {
      setPredictionError(error?.message || "Prediction failed. Please check inputs and try again.");
    } finally {
      setPredictionLoading(false);
    }
  };

  const handleResetPrediction = () => {
    setFormData({ ...DEFAULT_BASELINE });
    setPrediction(null);
    setPredictionInputs(null);
    setPredictionError("");
  };

  const handleSimBaselineChange = (event) => {
    const { name, value } = event.target;
    if (name === "Order Country") {
      const validRegions = countryRegions[value] || [];
      setSimBaseline((prev) => ({
        ...prev,
        "Order Country": value,
        "Order Region": validRegions.length > 0 ? validRegions[0] : ""
      }));
      setSimResult(null);
      return;
    }
    setSimBaseline((prev) => ({ ...prev, [name]: value }));
    setSimResult(null);
  };

  const handleSimulation = async () => {
    setSimLoading(true);
    setSimError("");
    setSimResult(null);

    try {
      const simErr = validatePredictionInputs(simBaseline);
      if (simErr) throw new Error(simErr);

      const baselineFeatures = {
        ...simBaseline,
        "Days for shipment (scheduled)": Number(simBaseline["Days for shipment (scheduled)"]),
        "Order Item Quantity": Number(simBaseline["Order Item Quantity"]),
        "Order Item Product Price": Number(simBaseline["Order Item Product Price"]),
        "Order Item Discount Rate": Number(simBaseline["Order Item Discount Rate"]),
        order_month: Number(simBaseline.order_month),
        order_dayofweek: Number(simBaseline.order_dayofweek)
      };

      const preset = SCENARIO_PRESETS.find((p) => p.id === simPresetId);
      if (!preset) throw new Error("Invalid scenario preset selected.");

      const scenarioFeatures = preset.apply(baselineFeatures);
      const result = await simulateScenario(baselineFeatures, scenarioFeatures);

      setSimResult({
        ...result,
        preset,
        baselineFeatures,
        scenarioFeatures
      });
    } catch (error) {
      setSimError(error?.message || "Simulation failed. Please check inputs and try again.");
    } finally {
      setSimLoading(false);
    }
  };

  const handleResetScenario = () => {
    setSimBaseline({ ...DEFAULT_BASELINE });
    setSimPresetId("increase_delay");
    setSimResult(null);
    setSimError("");
  };

  /* ---------------------------------------------------------
     DERIVED DASHBOARD METRICS
     --------------------------------------------------------- */
  const overallRisk = riskSummary?.overall_risk ?? null;
  const overallRiskLevel = overallRisk !== null ? getRiskLevel(overallRisk).toUpperCase() : "—";
  const highRiskCount = riskSummary?.risk_distribution?.high ?? null;
  const mediumRiskCount = riskSummary?.risk_distribution?.medium ?? null;
  const lowRiskCount = riskSummary?.risk_distribution?.low ?? null;
  const totalShipments = riskSummary?.shipments ?? null;
  const uniqueOrdersCount = managementData?.kpis?.total_unique_orders ?? null;

  const sortedRegions = useMemo(() => {
    if (!riskSummary?.regions) return [];
    return riskSummary.regions
      .slice()
      .sort((a, b) => Number(b.average_risk) - Number(a.average_risk))
      .map((r) => ({
        ...r,
        cleanName: String(r.region || "").replace(/\s+/g, " ").trim(),
        color: getRiskColor(r.average_risk),
        level: getRiskLevel(r.average_risk)
      }));
  }, [riskSummary]);

  const dashboardRegions = showAllDashboardRegions ? sortedRegions : sortedRegions.slice(0, 7);

  const selectedDashboardRegionObj = dashboardSelectedRegion
    ? sortedRegions.find((r) => r.cleanName === dashboardSelectedRegion)
    : null;

  const selectedMapRegionObj = mapSelectedRegion
    ? sortedRegions.find((r) => r.cleanName === mapSelectedRegion)
    : null;

  const filteredMapCountries = useMemo(() => {
    if (!riskSummary?.countries) return [];
    const q = mapCountryQuery.trim().toLowerCase();
    return riskSummary.countries
      .filter((c) => {
        if (mapRiskFilter !== "All" && getRiskLevel(c.average_risk).toLowerCase() !== mapRiskFilter.toLowerCase()) {
          return false;
        }
        if (q && !String(c.country || "").toLowerCase().includes(q)) return false;
        return true;
      })
      .slice()
      .sort((a, b) => Number(b.high_risk_shipments) - Number(a.high_risk_shipments));
  }, [riskSummary, mapRiskFilter, mapCountryQuery]);

  const notificationCount = highAlertsMeta?.total_alerts ?? highRiskCount ?? 0;
  const currentHeading = PAGE_TITLES[activeTab] || PAGE_TITLES.dashboard;

  return (
    <div className={`dashboard ${theme === "dark" ? "theme-dark" : ""}`}>
      {mobileMenuOpen && (
        <div
          className="mobile-sidebar-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* =====================================================
          DARK NAVY SIDEBAR
          ===================================================== */}
      <aside
        className={`sidebar ${sidebarOpen ? "" : "sidebar-collapsed"} ${
          mobileMenuOpen ? "mobile-open" : ""
        }`}
      >
        <div className="brand">
          <div className="brand-icon">
            <Box size={22} />
          </div>
          <span className="nav-item-text">
            SupplyChain <b>AI</b>
          </span>
        </div>

        <nav aria-label="Workspace navigation">
          {["CORE", "OPERATIONS", "INTELLIGENCE", "SYSTEM"].map((group) => (
            <div className="nav-group" key={group}>
              <p className="nav-label">{group}</p>
              {NAV_ITEMS.filter((item) => item.section === group).map((item) => {
                const Icon = item.icon;
                const isSelected = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`nav-link-btn ${isSelected ? "selected" : ""}`}
                    onClick={() => handleTabSelect(item.id)}
                    aria-label={item.label}
                    aria-current={isSelected ? "page" : undefined}
                    title={item.label}
                  >
                    <Icon size={18} />
                    <span className="nav-item-text">{item.label}</span>
                    {item.hasBadge && (
                      <span className="nav-count">
                        {formatCompactCount(notificationCount)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="avatar">AI</div>
          <div>
            <strong>Supply Chain AI</strong>
            <small>
              {healthData?.model_loaded
                ? `${healthData.model} Ready`
                : healthLoading
                ? "Checking API..."
                : "API Degraded"}
            </small>
          </div>
        </div>
      </aside>

      {/* =====================================================
          MAIN WORKSPACE
          ===================================================== */}
      <main className="main-area">
        {/* TOP HEADER */}
        <header className="topbar">
          <button
            className="menu-button"
            type="button"
            aria-label="Toggle sidebar"
            title="Toggle sidebar"
            onClick={handleToggleSidebar}
          >
            <Menu size={20} />
          </button>

          {/* GLOBAL SEARCH */}
          <div className="global-search-wrapper" ref={searchBoxRef}>
            <form className="search-box" onSubmit={handleGlobalSearchSubmit}>
              <Search size={16} />
              <input
                name="topSearch"
                value={globalQuery}
                onFocus={() => setSearchDropdownOpen(true)}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  setSearchDropdownOpen(true);
                }}
                placeholder="Search supplier, shipment, region..."
                aria-label="Global supply chain search"
                autoComplete="off"
              />
              {globalQuery && (
                <button
                  type="button"
                  className="search-clear-btn"
                  aria-label="Clear search"
                  onClick={() => {
                    setGlobalQuery("");
                    setSearchDropdownOpen(false);
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </form>

            {searchDropdownOpen && globalQuery.trim() !== "" && (
              <div className="search-results-dropdown" role="listbox">
                {globalSearchResults && globalSearchResults.length > 0 ? (
                  globalSearchResults.map((res, idx) => (
                    <button
                      key={`${res.type}-${idx}`}
                      type="button"
                      className="search-result-item"
                      onClick={() => handleGlobalSearchResultClick(res)}
                    >
                      <span className={`search-type-tag tag-${res.type}`}>
                        {res.type === "alert-order" ? "shipment" : res.type}
                      </span>
                      <div>
                        <strong>{res.title}</strong>
                        <small>{res.subtitle}</small>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="search-empty-dropdown">
                    <strong>No results found</strong>
                    <small>
                      Enter a numeric Order ID (e.g. 77202, 45461), country, or region.
                      {supplierData?.available !== true || inventoryData?.available !== true
                        ? " Supplier and inventory search remain inactive until real datasets are connected."
                        : ""}
                    </small>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* RIGHT HEADER CONTROLS: NOTIFICATIONS + PROFILE */}
          <div className="topbar-right" ref={headerControlsRef}>
            <div className="popover-anchor">
              <button
                className="notification-btn"
                type="button"
                aria-label="Open high-risk alerts notifications"
                title="High-risk alert notifications"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
              >
                <Bell size={19} />
                <span className="notif-badge">
                  {formatCompactCount(notificationCount)}
                </span>
              </button>

              {notifOpen && (
                <div className="header-popover notif-popover">
                  <div className="popover-header">
                    <div>
                      <strong>Early Warning Alerts</strong>
                      <small>
                        {Number(notificationCount).toLocaleString()} high-risk alerts (≥70%)
                      </small>
                    </div>
                    <button
                      type="button"
                      className="icon-refresh-btn"
                      onClick={loadHighAlertsFeed}
                      title="Refresh notifications"
                    >
                      <RefreshCw size={14} className={highAlertsLoading ? "spinning" : ""} />
                    </button>
                  </div>

                  <div className="popover-list">
                    {highAlertsLoading && highAlerts.length === 0 ? (
                      <div className="popover-empty">Loading alerts...</div>
                    ) : highAlerts.length === 0 ? (
                      <div className="popover-empty">No high-risk alerts returned.</div>
                    ) : (
                      highAlerts.slice(0, 6).map((al, i) => (
                        <button
                          key={`${al.order_id}-${i}`}
                          type="button"
                          className="notif-item-btn"
                          onClick={() => openShipmentById(al.order_id)}
                        >
                          <div className="notif-item-top">
                            <strong>Order #{al.order_id}</strong>
                            <span className="risk-pill high">
                              {Number(al.risk_percentage).toFixed(1)}%
                            </span>
                          </div>
                          <small>
                            {al.country} ({al.region}) &middot; {al.shipping_mode} &middot; {al.scheduled_days}d
                          </small>
                        </button>
                      ))
                    )}
                  </div>

                  <div className="popover-footer">
                    <button
                      type="button"
                      className="popover-footer-btn"
                      onClick={() => handleTabSelect("alerts")}
                    >
                      View All Early Warnings
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="popover-anchor">
              <button
                type="button"
                className="profile-btn"
                aria-label="Open workspace profile menu"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
              >
                <div className="avatar">AD</div>
                <div className="profile-meta">
                  <strong>Project Admin</strong>
                  <small>Operations View</small>
                </div>
                <ChevronDown size={15} />
              </button>

              {profileOpen && (
                <div className="header-popover profile-popover">
                  <div className="popover-header">
                    <div>
                      <strong>Supply Chain Risk UI</strong>
                      <small>
                        {healthData?.model || "Random Forest"} &middot; Threshold{" "}
                        {healthData?.threshold ? `${(healthData.threshold * 100).toFixed(0)}%` : "30%"}
                      </small>
                    </div>
                  </div>
                  <div className="profile-menu-items">
                    <button type="button" onClick={() => handleTabSelect("analytics")}>
                      <Briefcase size={15} /> Management Prioritization
                    </button>
                    <button type="button" onClick={() => handleTabSelect("reports")}>
                      <FileText size={15} /> Risk Reports &amp; CSV Export
                    </button>
                    <button type="button" onClick={() => handleTabSelect("settings")}>
                      <SettingsIcon size={15} /> System Settings &amp; API Health
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        toggleTheme();
                        setProfileOpen(false);
                      }}
                    >
                      {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
                      {theme === "light" ? "Switch to Dark Workspace" : "Switch to Light Workspace"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* ===================================================
            PAGE BODY
            =================================================== */}
        <div className="page-content">
          <div className="page-heading">
            <div>
              <h1>{currentHeading.title}</h1>
              <p>{currentHeading.subtitle}</p>
            </div>

            <div className="page-header-controls">
              <div className="date-picker-wrapper" title="Current review date (historical dataset spans 2015–2018)">
                <CalendarDays size={17} />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="date-input"
                  aria-label="Session review date"
                />
              </div>

              {activeTab === "dashboard" && (
                <button
                  type="button"
                  className="action-btn"
                  onClick={refreshAllWorkspaceData}
                  disabled={riskLoading}
                >
                  <RefreshCw size={14} className={riskLoading ? "spinning" : ""} /> Refresh
                </button>
              )}
            </div>
          </div>

          {/* =================================================
              VIEW 1: DASHBOARD OVERVIEW
              ================================================= */}
          {activeTab === "dashboard" && (
            <div className="dashboard-view-stack">
              {/* 4 KPI CARDS — STRICTLY REAL BACKEND VALUES */}
              <section className="stat-grid">
                <div className="stat-card">
                  <div
                    className={`stat-icon ${
                      overallRisk !== null && overallRisk >= 70
                        ? "red"
                        : overallRisk !== null && overallRisk >= 30
                        ? "orange-icon"
                        : "green-icon"
                    }`}
                  >
                    <ShieldAlert />
                  </div>
                  <div className="stat-body">
                    <p>Overall Risk</p>
                    <div className="stat-headline-row">
                      <h2>
                        {riskLoading ? "..." : riskError ? "Error" : overallRisk !== null ? `${overallRisk.toFixed(1)}%` : "—"}
                      </h2>
                      {!riskLoading && !riskError && overallRisk !== null && (
                        <span className={`risk-pill ${overallRiskLevel.toLowerCase()}`}>
                          {overallRiskLevel}
                        </span>
                      )}
                    </div>
                    <small>
                      {riskError
                        ? riskError
                        : "Mean ML late-delivery score across dataset"}
                    </small>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon blue">
                    <Truck />
                  </div>
                  <div className="stat-body">
                    <p>Shipments Scored</p>
                    <h2>
                      {riskLoading
                        ? "..."
                        : totalShipments !== null
                        ? Number(totalShipments).toLocaleString()
                        : "—"}
                    </h2>
                    <small>
                      {uniqueOrdersCount
                        ? `Across ${Number(uniqueOrdersCount).toLocaleString()} unique orders`
                        : "Real DataCo scored line records"}
                    </small>
                  </div>
                </div>

                <button
                  type="button"
                  className="stat-card stat-card-interactive"
                  onClick={() => handleTabSelect("suppliers")}
                >
                  <div className={`stat-icon ${supplierData?.available ? "blue" : "muted"}`}>
                    <Building2 />
                  </div>
                  <div className="stat-body">
                    <p>Suppliers Monitored</p>
                    <h2 className={!supplierData?.available ? "status-text-sm" : ""}>
                      {supplierLoading
                        ? "..."
                        : supplierData?.available
                        ? Number(supplierData.total_records || 0).toLocaleString()
                        : "Not Integrated"}
                    </h2>
                    <small>
                      {supplierData?.available
                        ? `Model: ${supplierData.model}`
                        : "Supplier Data Not Integrated"}
                    </small>
                  </div>
                </button>

                <button
                  type="button"
                  className="stat-card stat-card-interactive"
                  onClick={() => handleTabSelect("alerts")}
                >
                  <div className="stat-icon red">
                    <AlertTriangle />
                  </div>
                  <div className="stat-body">
                    <p>Disruption Alerts</p>
                    <h2 className="red-text">
                      {highAlertsLoading && highRiskCount === null
                        ? "..."
                        : Number(highAlertsMeta?.total_alerts ?? highRiskCount ?? 0).toLocaleString()}
                    </h2>
                    <small>
                      High-risk shipment alerts (≥70% threshold)
                    </small>
                  </div>
                </button>
              </section>

              {/* ROW 2: GLOBAL RISK MAP + RISK BY REGION */}
              <section className="middle-grid">
                <div className="panel map-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Global Risk Map</h3>
                      <p className="subtext">
                        Click a region marker or region bar to inspect geographic exposure
                      </p>
                    </div>
                    <button
                      type="button"
                      className="action-btn"
                      onClick={() => handleTabSelect("map")}
                    >
                      Full Risk Map
                    </button>
                  </div>

                  <RiskMapWidget
                    regions={riskSummary?.regions || []}
                    countries={riskSummary?.countries || []}
                    loading={riskLoading}
                    error={riskError}
                    onRetry={loadRiskSummary}
                    selectedRegion={dashboardSelectedRegion}
                    onSelectRegion={setDashboardSelectedRegion}
                    height={340}
                  />

                  {selectedDashboardRegionObj && (
                    <div className="selected-region-strip">
                      <div>
                        <strong>{selectedDashboardRegionObj.cleanName}</strong>
                        <span>
                          Avg Risk: <b>{Number(selectedDashboardRegionObj.average_risk).toFixed(2)}%</b> ({selectedDashboardRegionObj.level}) &middot; Shipments:{" "}
                          <b>{Number(selectedDashboardRegionObj.shipments).toLocaleString()}</b> &middot; High Risk:{" "}
                          <b>{Number(selectedDashboardRegionObj.high_risk_shipments).toLocaleString()}</b>
                        </span>
                      </div>
                      <button
                        type="button"
                        className="inline-link-btn"
                        onClick={() => focusRegionOnMap(selectedDashboardRegionObj.cleanName)}
                      >
                        Inspect in Risk Map
                      </button>
                    </div>
                  )}
                </div>

                {/* RISK BY REGION */}
                <div className="panel region-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Risk by Region</h3>
                      <p className="subtext">
                        Click any region to focus the map ({sortedRegions.length} total)
                      </p>
                    </div>
                    {sortedRegions.length > 7 && (
                      <button
                        type="button"
                        className="inline-link-btn"
                        onClick={() => setShowAllDashboardRegions((p) => !p)}
                      >
                        {showAllDashboardRegions ? "Show Top 7" : "View All"}
                      </button>
                    )}
                  </div>

                  {riskLoading ? (
                    <StateNotice type="loading" message="Loading region risk scores..." />
                  ) : riskError ? (
                    <StateNotice type="error" message={riskError} onRetry={loadRiskSummary} />
                  ) : dashboardRegions.length === 0 ? (
                    <StateNotice type="empty" message="No regional risk data available." />
                  ) : (
                    <div className="region-list-scroll">
                      {dashboardRegions.map((r) => {
                        const isActive = dashboardSelectedRegion === r.cleanName;
                        return (
                          <button
                            type="button"
                            key={r.region}
                            className={`region-row-btn ${isActive ? "active" : ""}`}
                            onClick={() =>
                              setDashboardSelectedRegion((prev) =>
                                prev === r.cleanName ? null : r.cleanName
                              )
                            }
                            title={`Focus map on ${r.cleanName}`}
                          >
                            <span className="region-name-label">{r.cleanName}</span>
                            <div className="region-track">
                              <div
                                style={{
                                  width: `${Math.min(100, Number(r.average_risk))}%`,
                                  background: r.color
                                }}
                              />
                            </div>
                            <strong style={{ color: r.color }}>
                              {Number(r.average_risk).toFixed(1)}%
                            </strong>
                            <span className={`risk-pill compact ${r.level.toLowerCase()}`}>
                              {r.level}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* ROW 3: RISK DISTRIBUTION + GLOBAL MODEL EXPLAINABILITY */}
              <section className="dashboard-bottom-grid">
                <div className="panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Risk Distribution</h3>
                      <p className="subtext">
                        Classification across {Number(totalShipments || 0).toLocaleString()} scored records
                      </p>
                    </div>
                    <button
                      type="button"
                      className="action-btn"
                      onClick={() => handleTabSelect("analytics")}
                    >
                      Management View
                    </button>
                  </div>

                  {riskLoading ? (
                    <StateNotice type="loading" message="Loading risk distribution..." />
                  ) : riskError ? (
                    <StateNotice type="error" message={riskError} onRetry={loadRiskSummary} />
                  ) : riskSummary ? (
                    <div className="distribution-bars-stack">
                      {[
                        {
                          label: "High Risk (≥ 70%)",
                          count: highRiskCount,
                          cls: "high",
                          color: "#ef4444"
                        },
                        {
                          label: "Medium Risk (30–69.99%)",
                          count: mediumRiskCount,
                          cls: "medium",
                          color: "#f59e0b"
                        },
                        {
                          label: "Low Risk (< 30%)",
                          count: lowRiskCount,
                          cls: "low",
                          color: "#10b981"
                        }
                      ].map((row) => {
                        const share =
                          totalShipments > 0 && row.count !== null
                            ? ((row.count / totalShipments) * 100).toFixed(1)
                            : "0.0";
                        return (
                          <div className="dist-row" key={row.label}>
                            <div className="dist-row-head">
                              <span>{row.label}</span>
                              <strong>
                                {Number(row.count || 0).toLocaleString()} ({share}%)
                              </strong>
                            </div>
                            <div className="region-track">
                              <div style={{ width: `${share}%`, background: row.color }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                {/* GLOBAL MODEL EXPLAINABILITY */}
                <div className="panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Global Model Explainability</h3>
                      <p className="subtext">
                        Feature weights from /model/feature-importance
                      </p>
                    </div>
                    <button
                      type="button"
                      className="alerts-refresh-btn"
                      title="Refresh feature importance"
                      onClick={loadImportance}
                      disabled={importanceLoading}
                    >
                      <RefreshCw size={14} className={importanceLoading ? "spinning" : ""} />
                    </button>
                  </div>

                  <div className="explainability-callout compact-callout">
                    <Info size={15} className="callout-icon" />
                    <p>
                      These are global model feature importance values. They indicate which features influence the model across the dataset and do not prove causality for an individual shipment.
                    </p>
                  </div>

                  {importanceLoading ? (
                    <StateNotice type="loading" message="Loading model feature importance..." />
                  ) : importanceError ? (
                    <StateNotice type="error" message={importanceError} onRetry={loadImportance} />
                  ) : !importanceData || importanceData.length === 0 ? (
                    <StateNotice type="empty" message="No feature importance data available." />
                  ) : (
                    <div className="importance-list compact-importance">
                      {importanceData.slice(0, 7).map((item, idx) => {
                        const maxImp = importanceData[0]?.importance || 1;
                        const relPct = Math.min(100, Math.round((item.importance / maxImp) * 100));
                        return (
                          <div className="importance-row" key={item.feature || idx}>
                            <div className="importance-label-col">
                              <span className="importance-feature-name" title={item.feature}>
                                {formatFeatureName(item.feature)}
                              </span>
                            </div>
                            <div className="importance-bar-col">
                              <div className="importance-track">
                                <div className="importance-fill" style={{ width: `${relPct}%` }} />
                              </div>
                            </div>
                            <div className="importance-val-col">
                              <strong>{(item.importance * 100).toFixed(2)}%</strong>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* =================================================
              VIEW 2: SUPPLIERS (PHASE 2A TWO-STATE)
              ================================================= */}
          {activeTab === "suppliers" && (
            <DomainRiskView
              domainTitle="Supplier Risk Intelligence"
              unavailableHeading="Supplier Risk Intelligence"
              unavailableMessage="Supplier risk data and model are not yet integrated."
              unavailableSubtext="The supplier intelligence module will become available when the trained supplier model and real supplier dataset are connected."
              iconType="supplier"
              data={supplierData}
              loading={supplierLoading}
              error={supplierError}
              onRefresh={loadSuppliers}
              selectedDetail={selectedSupplier}
              detailLoading={supplierDetailLoading}
              detailError={supplierDetailError}
              onInspectRecord={handleInspectSupplier}
              onCloseDetail={() => setSelectedSupplier(null)}
            />
          )}

          {/* =================================================
              VIEW 3: INVENTORY (PHASE 2A TWO-STATE)
              ================================================= */}
          {activeTab === "inventory" && (
            <DomainRiskView
              domainTitle="Inventory Risk Intelligence"
              unavailableHeading="Inventory Risk Intelligence"
              unavailableMessage="Inventory risk data and model are not yet integrated."
              unavailableSubtext="The inventory intelligence module will become available when the trained inventory model and real SKU inventory dataset are connected."
              iconType="inventory"
              data={inventoryData}
              loading={inventoryLoading}
              error={inventoryError}
              onRefresh={loadInventory}
              selectedDetail={selectedInventory}
              detailLoading={inventoryDetailLoading}
              detailError={inventoryDetailError}
              onInspectRecord={handleInspectInventory}
              onCloseDetail={() => setSelectedInventory(null)}
            />
          )}

          {/* =================================================
              VIEW 4: SHIPMENTS (SHIPMENT INTELLIGENCE)
              ================================================= */}
          {activeTab === "shipments" && (
            <section className="panel shipment-search-panel" id="shipment-search-section">
              <form className="shipment-search-bar" onSubmit={(e) => handleSearch(e)}>
                <div className="search-input-wrap">
                  <Search size={18} className="search-icon-inside" />
                  <input
                    type="number"
                    min="1"
                    placeholder="Enter Order ID (e.g. 77202, 45461, 5630, 48282)..."
                    value={searchOrderId}
                    onChange={(e) => setSearchOrderId(e.target.value)}
                    className="order-id-input"
                  />
                </div>

                <button
                  type="submit"
                  className="search-submit-btn"
                  disabled={searchLoading}
                >
                  {searchLoading ? (
                    <>
                      <RefreshCw size={15} className="spinning" /> Searching shipment...
                    </>
                  ) : (
                    <>
                      <Search size={15} /> Search Shipment
                    </>
                  )}
                </button>
              </form>

              <div className="quick-sample-row">
                <span>Quick Order Lookup:</span>
                {["77202", "45461", "5630", "48282"].map((sampleId) => (
                  <button
                    key={sampleId}
                    type="button"
                    className="sample-id-chip"
                    onClick={() => openShipmentById(sampleId)}
                  >
                    #{sampleId}
                  </button>
                ))}
              </div>

              {searchLoading ? (
                <StateNotice type="loading" message="Searching shipment..." />
              ) : searchError ? (
                <div className="shipment-search-error">
                  <AlertCircle size={20} className="red" />
                  <div>
                    <strong>{searchError}</strong>
                    <p>Please verify the Order ID exists in the dataset and try again.</p>
                  </div>
                  <button type="button" className="retry-btn" onClick={(e) => handleSearch(e)}>
                    Retry
                  </button>
                </div>
              ) : !searchedShipment ? (
                <div className="shipment-search-empty">
                  <Package size={28} />
                  <p>Enter an Order ID to view shipment intelligence.</p>
                  <small className="empty-subtext">
                    Real dataset samples: <strong>77202</strong> (Single item),{" "}
                    <strong>45461</strong> (Multi-item), <strong>5630</strong> (High risk),{" "}
                    <strong>48282</strong> (Low risk)
                  </small>
                </div>
              ) : (
                <div className="shipment-detail-result">
                  {searchedShipment.risk.level === "High" && (
                    <div className="shipment-high-risk-alert">
                      <AlertTriangle size={20} className="red" />
                      <div>
                        <strong>
                          Early Warning: This shipment is currently classified as High Risk.
                        </strong>
                        <p>
                          Predicted late-delivery probability is {searchedShipment.risk.percentage}%. Prioritize operational review for this order.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="shipment-summary-header">
                    <div className="shipment-id-badge">
                      <span>ORDER ID</span>
                      <strong>#{searchedShipment.order_id}</strong>
                    </div>
                    <div className="shipment-header-stat">
                      <span>TOTAL ITEMS</span>
                      <strong>
                        {searchedShipment.item_count}{" "}
                        {searchedShipment.item_count > 1 ? "Items" : "Item"}
                      </strong>
                    </div>
                    <div className="shipment-header-stat">
                      <span>DESTINATION</span>
                      <strong>{searchedShipment.shipment.country}</strong>
                      <small>{searchedShipment.shipment.region}</small>
                    </div>
                    <div className="shipment-header-stat">
                      <span>SHIPPING MODE</span>
                      <strong>{searchedShipment.shipment.shipping_mode}</strong>
                    </div>
                    <div
                      className={`shipment-risk-badge-box risk-${searchedShipment.risk.level.toLowerCase()}`}
                    >
                      <span>ML RISK ASSESSMENT</span>
                      <h2>{searchedShipment.risk.percentage}%</h2>
                      <span className={`risk-pill ${searchedShipment.risk.level.toLowerCase()}`}>
                        {searchedShipment.risk.level.toUpperCase()} RISK
                      </span>
                    </div>
                  </div>

                  <div className="shipment-detail-columns">
                    <div className="shipment-info-card">
                      <h3>Shipment Information</h3>
                      <div className="shipment-info-grid">
                        <div className="info-item"><small>Order ID</small><strong>#{searchedShipment.order_id}</strong></div>
                        <div className="info-item"><small>Shipping Mode</small><strong>{searchedShipment.shipment.shipping_mode}</strong></div>
                        <div className="info-item"><small>Scheduled Shipment Days</small><strong>{searchedShipment.shipment.scheduled_days} days</strong></div>
                        <div className="info-item"><small>Country</small><strong>{searchedShipment.shipment.country}</strong></div>
                        <div className="info-item"><small>Region</small><strong>{searchedShipment.shipment.region}</strong></div>
                        <div className="info-item"><small>Market</small><strong>{searchedShipment.shipment.market}</strong></div>
                        <div className="info-item"><small>Customer Segment</small><strong>{searchedShipment.shipment.customer_segment}</strong></div>
                        <div className="info-item"><small>Primary Department</small><strong>{searchedShipment.shipment.department}</strong></div>
                        <div className="info-item"><small>Primary Category</small><strong>{searchedShipment.shipment.category}</strong></div>
                        <div className="info-item"><small>Order Item Quantity</small><strong>{searchedShipment.shipment.quantity}</strong></div>
                        <div className="info-item"><small>Product Price</small><strong>${Number(searchedShipment.shipment.product_price).toFixed(2)}</strong></div>
                        <div className="info-item"><small>Discount Rate</small><strong>{(Number(searchedShipment.shipment.discount_rate) * 100).toFixed(1)}%</strong></div>
                        <div className="info-item"><small>Order Month</small><strong>Month {searchedShipment.shipment.order_month}</strong></div>
                        <div className="info-item"><small>Day of Week</small><strong>Day {searchedShipment.shipment.order_dayofweek}</strong></div>
                      </div>
                    </div>

                    <div className="shipment-risk-card">
                      <h3>ML Risk Assessment</h3>
                      <div className="shipment-risk-summary-box">
                        <div className="risk-gauge-row">
                          <div className="risk-metric">
                            <small>Risk Level</small>
                            <h2 className={`risk-text-${searchedShipment.risk.level.toLowerCase()}`}>
                              {searchedShipment.risk.level.toUpperCase()}
                            </h2>
                          </div>
                          <div className="risk-metric">
                            <small>Risk Probability</small>
                            <h2>{(searchedShipment.risk.probability * 100).toFixed(2)}%</h2>
                          </div>
                          <div className="risk-metric">
                            <small>Decision Status</small>
                            <h2 className={searchedShipment.risk.prediction === 1 ? "red-text" : "green-text"}>
                              {searchedShipment.risk.status}
                            </h2>
                          </div>
                        </div>

                        <div className="shipment-risk-bar-container">
                          <div className="risk-bar-labels">
                            <span>0% Low</span>
                            <span>30% Threshold</span>
                            <span>70% High</span>
                            <span>100%</span>
                          </div>
                          <div className="risk-progress-track">
                            <div
                              className={`risk-progress-fill ${searchedShipment.risk.level.toLowerCase()}`}
                              style={{ width: `${Math.min(100, searchedShipment.risk.percentage)}%` }}
                            />
                          </div>
                        </div>

                        <div className="risk-threshold-note">
                          <Info size={13} />
                          <span>
                            Model decision threshold is 30.0%. Predictions ≥ 30% are classified as Late Delivery Risk. Scores ≥ 70% indicate High Risk.
                          </span>
                        </div>
                      </div>

                      {searchedShipment.items && searchedShipment.items.length > 0 && (
                        <div className="shipment-items-breakdown">
                          <h4>Order Line Items ({searchedShipment.items.length})</h4>
                          <div className="items-table-wrap">
                            <table className="items-table">
                              <thead>
                                <tr>
                                  <th>#</th>
                                  <th>Department / Category</th>
                                  <th>Qty</th>
                                  <th>Price</th>
                                  <th>Risk Score</th>
                                  <th>Level</th>
                                </tr>
                              </thead>
                              <tbody>
                                {searchedShipment.items.map((it) => (
                                  <tr key={it.item_index}>
                                    <td>{it.item_index}</td>
                                    <td>
                                      <strong>{it.department}</strong>
                                      <small>{it.category}</small>
                                    </td>
                                    <td>{it.quantity}</td>
                                    <td>${Number(it.product_price).toFixed(2)}</td>
                                    <td><strong>{it.risk_percentage}%</strong></td>
                                    <td>
                                      <span className={`risk-pill ${it.risk_level.toLowerCase()}`}>
                                        {it.risk_level}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {searchedShipment.recommendations && (
                    <div className="actionable-intelligence-card">
                      <div className="actionable-header">
                        <div className="actionable-title-row">
                          <h3>Actionable Risk Intelligence &amp; Guidance</h3>
                          <span
                            className={`priority-pill priority-${(searchedShipment.priority || "Low").toLowerCase()}`}
                          >
                            {searchedShipment.priority || "LOW"} PRIORITY
                          </span>
                        </div>
                      </div>

                      {searchedShipment.operational_signals && (
                        <div className="operational-signals-grid">
                          <div className="signal-tile">
                            <small>Predicted Risk</small>
                            <strong className={`risk-text-${searchedShipment.risk.level.toLowerCase()}`}>
                              {searchedShipment.operational_signals.risk_score} ({searchedShipment.risk.level})
                            </strong>
                          </div>
                          <div className="signal-tile">
                            <small>Shipping Mode &amp; Window</small>
                            <strong>{searchedShipment.operational_signals.shipping_mode}</strong>
                            <span className="signal-subtext">
                              {searchedShipment.operational_signals.scheduled_days} scheduled days
                            </span>
                          </div>
                          <div className="signal-tile">
                            <small>Destination Corridor</small>
                            <strong>{searchedShipment.operational_signals.destination_country}</strong>
                            <span className="signal-subtext">
                              {searchedShipment.operational_signals.destination_region}
                            </span>
                          </div>
                          <div className="signal-tile">
                            <small>Order Composition</small>
                            <strong>
                              {searchedShipment.operational_signals.item_count}{" "}
                              {searchedShipment.operational_signals.item_count > 1 ? "Items" : "Item"}
                            </strong>
                            <span className="signal-subtext">
                              {searchedShipment.operational_signals.customer_segment}
                            </span>
                          </div>
                        </div>
                      )}

                      <div className="recommendations-container">
                        <h4>Recommended Operational Actions</h4>
                        <div className="recommendations-list">
                          {searchedShipment.recommendations.map((rec, rIdx) => (
                            <div className="recommendation-item" key={rIdx}>
                              <div className="rec-check-icon">
                                <CheckCircle2 size={18} className="rec-icon" />
                              </div>
                              <div className="rec-content">
                                <div className="rec-title-row">
                                  <strong>{rec.action}</strong>
                                  <span
                                    className={`rec-badge rec-cat-${(rec.category || "routine").toLowerCase()}`}
                                  >
                                    {rec.category}
                                  </span>
                                  {rec.urgency && (
                                    <span className={`rec-urgency urgency-${rec.urgency.toLowerCase()}`}>
                                      {rec.urgency}
                                    </span>
                                  )}
                                </div>
                                <p className="rec-detail">{rec.detail}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="intelligence-disclaimer">
                        <Info size={14} className="info-icon" />
                        <span>
                          {searchedShipment.intelligence_note ||
                            "Operational guidance derived from predicted risk and available dataset attributes; does not imply deterministic causality."}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* =================================================
              VIEW 5: DEDICATED RISK MAP
              ================================================= */}
          {activeTab === "map" && (
            <section className="single-view-section map-dedicated-grid">
              <div className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Interactive Global Risk Map</h3>
                    <p className="subtext">
                      Regional risk distribution from /risk-summary ({sortedRegions.length} mapped regions)
                    </p>
                  </div>

                  <div className="alerts-controls">
                    <div className="alerts-tabs">
                      {["All", "High", "Medium", "Low"].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          className={`tab-btn ${mapRiskFilter === lvl ? "active" : ""}`}
                          onClick={() => setMapRiskFilter(lvl)}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="action-btn"
                      onClick={loadRiskSummary}
                      disabled={riskLoading}
                    >
                      <RefreshCw size={14} className={riskLoading ? "spinning" : ""} /> Refresh
                    </button>
                  </div>
                </div>

                <RiskMapWidget
                  regions={riskSummary?.regions || []}
                  countries={riskSummary?.countries || []}
                  loading={riskLoading}
                  error={riskError}
                  onRetry={loadRiskSummary}
                  selectedRegion={mapSelectedRegion}
                  onSelectRegion={(reg) => {
                    setMapSelectedRegion(reg);
                    if (!reg) setMapSelectedCountry(null);
                  }}
                  riskFilter={mapRiskFilter}
                  height={480}
                />

                {(selectedMapRegionObj || mapSelectedCountry) && (
                  <div className="selected-region-strip">
                    {selectedMapRegionObj && (
                      <div>
                        <strong>Region: {selectedMapRegionObj.cleanName}</strong>
                        <span>
                          Avg Risk: <b>{Number(selectedMapRegionObj.average_risk).toFixed(2)}%</b> ({selectedMapRegionObj.level}) &middot;{" "}
                          {Number(selectedMapRegionObj.shipments).toLocaleString()} shipments &middot;{" "}
                          {Number(selectedMapRegionObj.high_risk_shipments).toLocaleString()} high-risk
                        </span>
                      </div>
                    )}
                    {mapSelectedCountry && (
                      <div>
                        <strong>Country: {mapSelectedCountry.country}</strong>
                        <span>
                          Avg Risk: <b>{Number(mapSelectedCountry.average_risk).toFixed(2)}%</b> &middot;{" "}
                          {Number(mapSelectedCountry.shipments).toLocaleString()} shipments &middot;{" "}
                          {Number(mapSelectedCountry.high_risk_shipments).toLocaleString()} high-risk
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="panel map-side-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Country &amp; Region Explorer</h3>
                    <p className="subtext">Click any country to locate its region on the map</p>
                  </div>
                </div>

                <div className="search-input-wrap compact" style={{ marginBottom: "12px" }}>
                  <Search size={15} className="search-icon-inside" />
                  <input
                    type="text"
                    placeholder="Filter 164 countries..."
                    value={mapCountryQuery}
                    onChange={(e) => setMapCountryQuery(e.target.value)}
                    className="order-id-input"
                  />
                </div>

                {riskLoading ? (
                  <StateNotice type="loading" message="Loading country exposure..." />
                ) : filteredMapCountries.length === 0 ? (
                  <StateNotice type="empty" message="No countries match your filter." />
                ) : (
                  <div className="map-country-list">
                    {filteredMapCountries.slice(0, 40).map((c) => {
                      const lvl = getRiskLevel(c.average_risk);
                      const isSel = mapSelectedCountry?.country === c.country;
                      return (
                        <button
                          type="button"
                          key={c.country}
                          className={`map-country-row ${isSel ? "active" : ""}`}
                          onClick={() => focusCountryOnMap(c)}
                        >
                          <div>
                            <strong>{c.country}</strong>
                            <small>
                              {Number(c.shipments).toLocaleString()} shipments &middot;{" "}
                              {Number(c.high_risk_shipments).toLocaleString()} high-risk
                            </small>
                          </div>
                          <span className={`risk-pill compact ${lvl.toLowerCase()}`}>
                            {Number(c.average_risk).toFixed(1)}%
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* =================================================
              VIEW 6: PREDICTIONS (13-FEATURE FORM)
              ================================================= */}
          {activeTab === "prediction" && (
            <section className="panel prediction-panel">
              <div className="panel-heading">
                <div>
                  <h2>13-Feature Shipment Risk Model</h2>
                  <p className="subtext">
                    All features match the trained Random Forest pipeline on POST /predict
                  </p>
                </div>
                <button type="button" className="action-btn" onClick={handleResetPrediction}>
                  <RotateCcw size={14} /> Reset Form
                </button>
              </div>

              <form className="prediction-form" onSubmit={handlePredictionSubmit} noValidate>
                <div className="form-group">
                  <label>Shipping Mode</label>
                  <select name="Shipping Mode" value={formData["Shipping Mode"]} onChange={handlePredictionChange}>
                    {shippingModes.map((mode) => (
                      <option key={mode} value={mode}>{mode}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Scheduled Shipment Days (0–4)</label>
                  <input
                    type="number"
                    min="0"
                    max="4"
                    name="Days for shipment (scheduled)"
                    value={formData["Days for shipment (scheduled)"]}
                    onChange={handlePredictionChange}
                  />
                </div>

                <div className="form-group">
                  <label>Order Country</label>
                  <select name="Order Country" value={formData["Order Country"]} onChange={handlePredictionChange}>
                    {countries.map((country) => (
                      <option key={country} value={country}>{country}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Order Region</label>
                  <select
                    name="Order Region"
                    value={formData["Order Region"]}
                    onChange={handlePredictionChange}
                    disabled={(countryRegions[formData["Order Country"]] || []).length <= 1}
                  >
                    {(countryRegions[formData["Order Country"]] || []).map((region) => (
                      <option key={region} value={region}>{region.trim()}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Market</label>
                  <select name="Market" value={formData.Market} onChange={handlePredictionChange}>
                    {markets.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Customer Segment</label>
                  <select name="Customer Segment" value={formData["Customer Segment"]} onChange={handlePredictionChange}>
                    {customerSegments.map((seg) => (
                      <option key={seg} value={seg}>{seg}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Department</label>
                  <select name="Department Name" value={formData["Department Name"]} onChange={handlePredictionChange}>
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Category</label>
                  <select name="Category Name" value={formData["Category Name"]} onChange={handlePredictionChange}>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Item Quantity (1–5)</label>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    name="Order Item Quantity"
                    value={formData["Order Item Quantity"]}
                    onChange={handlePredictionChange}
                  />
                </div>

                <div className="form-group">
                  <label>Product Price ($)</label>
                  <input
                    type="number"
                    min="0.01"
                    max="10000"
                    step="0.01"
                    name="Order Item Product Price"
                    value={formData["Order Item Product Price"]}
                    onChange={handlePredictionChange}
                  />
                </div>

                <div className="form-group">
                  <label>Discount Rate (0–0.25)</label>
                  <input
                    type="number"
                    min="0"
                    max="0.25"
                    step="0.01"
                    name="Order Item Discount Rate"
                    value={formData["Order Item Discount Rate"]}
                    onChange={handlePredictionChange}
                  />
                </div>

                <div className="form-group">
                  <label>Order Month (1–12)</label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    name="order_month"
                    value={formData.order_month}
                    onChange={handlePredictionChange}
                  />
                </div>

                <div className="form-group">
                  <label>Day of Week (0=Mon, 6=Sun)</label>
                  <input
                    type="number"
                    min="0"
                    max="6"
                    name="order_dayofweek"
                    value={formData.order_dayofweek}
                    onChange={handlePredictionChange}
                  />
                </div>

                <button type="submit" className="simulate-button" disabled={predictionLoading}>
                  {predictionLoading ? (
                    <>
                      <RefreshCw size={15} className="spinning" /> Predicting...
                    </>
                  ) : (
                    "Predict Shipment Risk"
                  )}
                </button>
              </form>

              {predictionLoading && (
                <StateNotice type="loading" message="Running Random Forest inference on POST /predict..." />
              )}

              {predictionError && (
                <div className="prediction-error" role="alert">
                  <AlertCircle size={16} /> {predictionError}
                </div>
              )}

              {prediction && (() => {
                const predGuidance = buildPredictionGuidance(prediction, predictionInputs || formData);
                const thresholdPct = Number((Number(prediction.threshold) * 100).toFixed(1));
                return (
                  <div className="prediction-result">
                    <h3>ML Prediction Result</h3>
                    <div className="prediction-result-grid">
                      <div className={`prediction-result-item risk-${prediction.risk_level.toLowerCase()}`}>
                        <small>Risk Level</small>
                        <h2>{prediction.risk_level.toUpperCase()}</h2>
                      </div>
                      <div className="prediction-result-item">
                        <small>Risk Probability</small>
                        <h2>{prediction.risk_percentage}%</h2>
                      </div>
                      <div className="prediction-result-item">
                        <small>Prediction Status (Class {prediction.prediction})</small>
                        <h2 className={prediction.prediction === 1 ? "red-text" : "green-text"}>
                          {prediction.status || (prediction.prediction === 1 ? "Late Delivery Risk" : "Low Late Delivery Risk")}
                        </h2>
                      </div>
                      <div className="prediction-result-item">
                        <small>Decision Threshold</small>
                        <h2>{thresholdPct}%</h2>
                      </div>
                    </div>

                    {predGuidance && (
                      <div className="actionable-intelligence-card">
                        <div className="actionable-title-row">
                          <h3>Actionable Risk Intelligence &amp; Guidance</h3>
                          <span className={`priority-pill priority-${predGuidance.priority.toLowerCase()}`}>
                            {predGuidance.priority} PRIORITY
                          </span>
                        </div>
                        <div className="recommendations-list" style={{ marginTop: "12px" }}>
                          {predGuidance.recommendations.map((rec, rIdx) => (
                            <div className="recommendation-item" key={rIdx}>
                              <div className="rec-check-icon">
                                <CheckCircle2 size={18} className="rec-icon" />
                              </div>
                              <div className="rec-content">
                                <div className="rec-title-row">
                                  <strong>{rec.action}</strong>
                                  <span className={`rec-badge rec-cat-${rec.category.toLowerCase()}`}>{rec.category}</span>
                                  <span className={`rec-urgency urgency-${rec.urgency.toLowerCase()}`}>{rec.urgency}</span>
                                </div>
                                <p className="rec-detail">{rec.detail}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </section>
          )}

          {/* =================================================
              VIEW 7: EARLY WARNING ALERTS
              ================================================= */}
          {activeTab === "alerts" && (
            <section className="single-view-section">
              <div className="panel alerts-panel" id="alerts-section">
                <div className="panel-heading">
                  <div>
                    <div className="panel-title-with-badge">
                      <h3>Early Warning Alerts</h3>
                      {alertsMeta && (
                        <span className="alerts-count-badge">
                          {Number(alertsMeta.total_alerts).toLocaleString()} Matching
                        </span>
                      )}
                    </div>
                    <p className="subtext">
                      {alertsFilter === "High" && "Prioritizing high-risk shipments (Predicted Late Delivery Risk ≥ 70%)"}
                      {alertsFilter === "Medium" && "Monitoring medium-risk shipments (Predicted Late Delivery Risk 30%–69.99%)"}
                      {alertsFilter === "All" && "Showing all scored shipment records sorted by predicted late-delivery risk"}
                    </p>
                  </div>

                  <div className="alerts-controls">
                    <div className="alerts-tabs">
                      <button
                        type="button"
                        className={`tab-btn ${alertsFilter === "High" ? "active" : ""}`}
                        onClick={() => setAlertsFilter("High")}
                      >
                        High
                      </button>
                      <button
                        type="button"
                        className={`tab-btn ${alertsFilter === "Medium" ? "active" : ""}`}
                        onClick={() => setAlertsFilter("Medium")}
                      >
                        Medium
                      </button>
                      <button
                        type="button"
                        className={`tab-btn ${alertsFilter === "All" ? "active" : ""}`}
                        onClick={() => setAlertsFilter("All")}
                      >
                        All
                      </button>
                    </div>

                    <select
                      className="alerts-limit-select"
                      value={alertsCountry}
                      onChange={(e) => setAlertsCountry(e.target.value)}
                      aria-label="Filter alerts by country"
                    >
                      <option value="">All Countries</option>
                      {countries.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>

                    <select
                      className="alerts-limit-select"
                      value={alertsLimit}
                      onChange={(e) => setAlertsLimit(Number(e.target.value))}
                      aria-label="Alert row limit"
                    >
                      <option value={10}>Top 10</option>
                      <option value={20}>Top 20</option>
                      <option value={50}>Top 50</option>
                    </select>

                    <button
                      type="button"
                      className="alerts-refresh-btn"
                      title="Refresh alerts"
                      onClick={() => loadAlerts(alertsFilter, alertsLimit, alertsCountry)}
                      disabled={alertsLoading}
                    >
                      <RefreshCw size={14} className={alertsLoading ? "spinning" : ""} />
                    </button>
                  </div>
                </div>

                {alertsLoading ? (
                  <StateNotice type="loading" message="Loading early warnings..." />
                ) : alertsError ? (
                  <StateNotice
                    type="error"
                    message={alertsError}
                    onRetry={() => loadAlerts(alertsFilter, alertsLimit, alertsCountry)}
                  />
                ) : !alerts || alerts.length === 0 ? (
                  <StateNotice type="empty" message="No alerts matching the selected risk filter." />
                ) : (
                  <>
                    <div className="alerts-table-wrap">
                      <table className="alerts-table">
                        <thead>
                          <tr>
                            <th>Risk Level</th>
                            <th>Order ID</th>
                            <th>Risk Score</th>
                            <th>Destination</th>
                            <th>Shipping Mode</th>
                            <th>Sched. Days</th>
                            <th>Alert Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {alerts.map((alert, idx) => {
                            const level = alert.risk_level || "High";
                            const riskPct = Number(alert.risk_percentage);
                            return (
                              <tr key={alert.order_id ? `${alert.order_id}-${idx}` : idx}>
                                <td>
                                  <span className={`risk-pill ${level.toLowerCase()}`}>
                                    {level.toUpperCase()}
                                  </span>
                                </td>
                                <td>
                                  {alert.order_id ? (
                                    <button
                                      type="button"
                                      className="order-id-link-btn"
                                      title="Open Shipment Intelligence"
                                      onClick={() => openShipmentById(alert.order_id)}
                                    >
                                      #{alert.order_id}
                                    </button>
                                  ) : "—"}
                                </td>
                                <td>
                                  <div className="risk-score-cell">
                                    <div className="risk-score-bar-track">
                                      <div
                                        className={`risk-score-bar-fill ${level.toLowerCase()}`}
                                        style={{ width: `${Math.min(100, riskPct)}%` }}
                                      />
                                    </div>
                                    <span className={`risk-pct-label ${level.toLowerCase()}`}>
                                      {riskPct.toFixed(2)}%
                                    </span>
                                  </div>
                                </td>
                                <td>
                                  <div className="location-cell">
                                    <span>{alert.country}</span>
                                    <small>{alert.region}</small>
                                  </div>
                                </td>
                                <td><span className="shipping-mode-tag">{alert.shipping_mode}</span></td>
                                <td><span className="days-badge">{alert.scheduled_days}d</span></td>
                                <td>
                                  <span className={alert.status === "Late Delivery Risk" ? "red-text" : "green-text"}>
                                    {alert.status}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="alerts-disclaimer-note">
                      <Info size={13} />
                      <span>
                        Shipment-level alerts derived from historical model inference. No causal factors or supplier claims are inferred.
                      </span>
                    </div>
                  </>
                )}
              </div>
            </section>
          )}

          {/* =================================================
              VIEW 8: WHAT-IF SIMULATION
              ================================================= */}
          {activeTab === "simulation" && (
            <section className="single-view-section">
              <div className="panel simulation-panel">
                <div className="panel-heading">
                  <div>
                    <h3>What-If Scenario Simulation</h3>
                    <p className="subtext">
                      Evaluates baseline vs. modified scenario parameters directly on POST /simulate
                    </p>
                  </div>
                  <button type="button" className="action-btn" onClick={handleResetScenario}>
                    <RotateCcw size={14} /> Reset Scenario
                  </button>
                </div>

                <div className="sim-form-grid">
                  <div className="sim-field">
                    <label className="sim-label">Scenario Transformation</label>
                    <select
                      value={simPresetId}
                      onChange={(e) => {
                        setSimPresetId(e.target.value);
                        setSimResult(null);
                        setSimError("");
                      }}
                    >
                      {SCENARIO_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>{p.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="sim-field">
                    <label className="sim-label">Baseline Shipping Mode</label>
                    <select name="Shipping Mode" value={simBaseline["Shipping Mode"]} onChange={handleSimBaselineChange}>
                      {shippingModes.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>

                  <div className="sim-field">
                    <label className="sim-label">Baseline Scheduled Days (0–4)</label>
                    <input
                      type="number"
                      min="0"
                      max="4"
                      name="Days for shipment (scheduled)"
                      value={simBaseline["Days for shipment (scheduled)"]}
                      onChange={handleSimBaselineChange}
                    />
                  </div>

                  <div className="sim-field">
                    <label className="sim-label">Baseline Order Country</label>
                    <select name="Order Country" value={simBaseline["Order Country"]} onChange={handleSimBaselineChange}>
                      {countries.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div className="sim-field">
                    <label className="sim-label">Baseline Quantity (1–5)</label>
                    <input
                      type="number"
                      min="1"
                      max="5"
                      name="Order Item Quantity"
                      value={simBaseline["Order Item Quantity"]}
                      onChange={handleSimBaselineChange}
                    />
                  </div>

                  <div className="sim-field">
                    <label className="sim-label">Baseline Discount (0–0.25)</label>
                    <input
                      type="number"
                      min="0"
                      max="0.25"
                      step="0.01"
                      name="Order Item Discount Rate"
                      value={simBaseline["Order Item Discount Rate"]}
                      onChange={handleSimBaselineChange}
                    />
                  </div>
                </div>

                <div className="sim-action-row">
                  <button
                    type="button"
                    className="simulate-button"
                    onClick={handleSimulation}
                    disabled={simLoading}
                  >
                    {simLoading ? (
                      <>
                        <RefreshCw size={15} className="spinning" /> Running Simulation...
                      </>
                    ) : (
                      "Run Simulation"
                    )}
                  </button>
                </div>

                {simError && (
                  <div className="sim-error" role="alert">
                    <AlertCircle size={15} /> {simError}
                  </div>
                )}

                {simResult && (
                  <div className="sim-result-box">
                    <div className="sim-result-header">
                      <strong>ML Simulation Result</strong>
                      <span className="sim-preset-label">{simResult.preset.label}</span>
                    </div>

                    <div className="sim-comparison">
                      <div className="sim-col">
                        <p className="sim-col-label">Baseline Risk</p>
                        <div className={`sim-risk-value risk-${simResult.baseline.risk_level.toLowerCase()}`}>
                          {simResult.baseline.risk_percentage}%
                        </div>
                        <span className={`risk-pill ${simResult.baseline.risk_level.toLowerCase()}`}>
                          {simResult.baseline.risk_level}
                        </span>
                      </div>

                      <div className="sim-delta-col">
                        {simResult.risk_change_pp > 0 ? (
                          <TrendingUp size={22} className="red" />
                        ) : simResult.risk_change_pp < 0 ? (
                          <TrendingDown size={22} className="green-icon" />
                        ) : (
                          <Minus size={22} />
                        )}
                        <strong
                          className={
                            simResult.risk_change_pp > 0
                              ? "red-text"
                              : simResult.risk_change_pp < 0
                              ? "green-text"
                              : ""
                          }
                        >
                          {simResult.risk_change_pp > 0 ? "+" : ""}
                          {simResult.risk_change_pp} pp
                        </strong>
                        <small>{simResult.risk_change_direction || "percentage points"}</small>
                      </div>

                      <div className="sim-col">
                        <p className="sim-col-label">Scenario Risk</p>
                        <div className={`sim-risk-value risk-${simResult.scenario.risk_level.toLowerCase()}`}>
                          {simResult.scenario.risk_percentage}%
                        </div>
                        <span className={`risk-pill ${simResult.scenario.risk_level.toLowerCase()}`}>
                          {simResult.scenario.risk_level}
                        </span>
                      </div>
                    </div>

                    <p className="sim-status">
                      Scenario Status: <strong>{simResult.scenario.status}</strong>
                    </p>

                    <div className="sim-operational-interpretation">
                      {simResult.risk_change_pp < 0 ? (
                        <p className="green-text">
                          <CheckCircle2 size={14} /> Scenario reduces predicted late-delivery risk by{" "}
                          {Math.abs(simResult.risk_change_pp)} percentage points under model parameters.
                        </p>
                      ) : simResult.risk_change_pp > 0 ? (
                        <p className="red-text">
                          <AlertTriangle size={14} /> Scenario increases predicted late-delivery risk by{" "}
                          {simResult.risk_change_pp} percentage points under model parameters.
                        </p>
                      ) : (
                        <p>
                          <Minus size={14} /> Scenario produces no change in predicted risk under current model parameters.
                        </p>
                      )}
                      <small>
                        {simResult.note || "Operational interpretation based on model prediction; does not guarantee delivery outcome."}
                      </small>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* =================================================
              VIEW 9: MANAGEMENT DECISION DASHBOARD
              ================================================= */}
          {activeTab === "analytics" && (
            <div className="single-view-section dashboard-view-stack">
              <section className="panel management-panel">
                <div className="panel-heading">
                  <div>
                    <div className="panel-title-with-badge">
                      <Briefcase size={20} className="title-icon blue" />
                      <h2>Management Decision Dashboard &amp; Risk Prioritization</h2>
                    </div>
                    <p className="subtext">
                      Aggregates{" "}
                      <strong>
                        {managementData?.kpis?.total_unique_orders
                          ? managementData.kpis.total_unique_orders.toLocaleString()
                          : "—"} unique orders
                      </strong>{" "}
                      across{" "}
                      <strong>
                        {managementData?.kpis?.total_line_records
                          ? managementData.kpis.total_line_records.toLocaleString()
                          : "—"} order-line records
                      </strong>
                      . Rule-based risk prioritization.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="action-btn"
                    onClick={loadManagement}
                    disabled={managementLoading}
                  >
                    <RefreshCw size={14} className={managementLoading ? "spinning" : ""} /> Refresh
                  </button>
                </div>

                {managementLoading ? (
                  <StateNotice type="loading" message="Computing executive management metrics..." />
                ) : managementError ? (
                  <StateNotice type="error" message={managementError} onRetry={loadManagement} />
                ) : managementData ? (
                  <div className="management-content">
                    <div className="management-kpi-grid">
                      <div className="management-kpi-card highlight-card">
                        <div className="m-kpi-header">
                          <span className="m-kpi-title">Unique Orders Scored</span>
                          <Layers size={18} className="blue" />
                        </div>
                        <div className="m-kpi-value">
                          {managementData.kpis.total_unique_orders.toLocaleString()}
                        </div>
                        <div className="m-kpi-sub">
                          From {managementData.kpis.total_line_records.toLocaleString()} item records
                        </div>
                      </div>

                      <div className="management-kpi-card critical-card">
                        <div className="m-kpi-header">
                          <span className="m-kpi-title">High-Risk Orders (≥70%)</span>
                          <ShieldAlert size={18} className="red" />
                        </div>
                        <div className="m-kpi-value red-text">
                          {managementData.kpis.high_risk_orders.toLocaleString()}
                        </div>
                        <div className="m-kpi-sub">
                          <strong>{managementData.kpis.high_risk_orders_pct}%</strong> of unique orders
                        </div>
                      </div>

                      <div className="management-kpi-card warning-card">
                        <div className="m-kpi-header">
                          <span className="m-kpi-title">Medium-Risk Orders (30–69%)</span>
                          <AlertTriangle size={18} className="orange" />
                        </div>
                        <div className="m-kpi-value orange-text">
                          {managementData.kpis.medium_risk_orders.toLocaleString()}
                        </div>
                        <div className="m-kpi-sub">
                          <strong>{managementData.kpis.medium_risk_orders_pct}%</strong> of unique orders
                        </div>
                      </div>

                      <div className="management-kpi-card neutral-card">
                        <div className="m-kpi-header">
                          <span className="m-kpi-title">Avg Order Risk</span>
                          <Target size={18} className="purple" />
                        </div>
                        <div className="m-kpi-value">
                          {managementData.kpis.avg_order_risk.toFixed(1)}%
                        </div>
                        <div className="m-kpi-sub">
                          Low risk orders: {managementData.kpis.low_risk_orders.toLocaleString()} (
                          {managementData.kpis.low_risk_orders_pct}%)
                        </div>
                      </div>
                    </div>

                    <div className="management-split-row">
                      <div className="management-card-panel">
                        <div className="m-panel-heading">
                          <h3>Regional Risk Concentration</h3>
                          <p className="subtext">High-risk orders (≥70%) by destination region</p>
                        </div>

                        <div className="chart-wrapper" style={{ height: "260px" }}>
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={managementData.regional_prioritization.slice(0, 8)}
                              margin={{ top: 10, right: 10, left: -15, bottom: 40 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8edf3" />
                              <XAxis
                                dataKey="region"
                                interval={0}
                                angle={-30}
                                textAnchor="end"
                                tick={{ fontSize: 10, fill: "#64748b" }}
                              />
                              <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                              <Tooltip
                                formatter={(value) => [`${Number(value).toLocaleString()} orders`, "High-Risk Orders"]}
                              />
                              <Bar dataKey="high_risk_orders" radius={[4, 4, 0, 0]}>
                                {managementData.regional_prioritization.slice(0, 8).map((entry, idx) => (
                                  <Cell
                                    key={`cell-${idx}`}
                                    fill={
                                      entry.priority === "Critical"
                                        ? "#ef4444"
                                        : entry.priority === "High"
                                        ? "#f97316"
                                        : "#eab308"
                                    }
                                  />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      <div className="management-card-panel">
                        <div className="m-panel-heading">
                          <h3>Executive Priority Queue</h3>
                          <p className="subtext">Rule-based actions ranked by exposure (non-causal)</p>
                        </div>

                        <div className="priority-queue-list">
                          {managementData.priority_queue.map((item, idx) => (
                            <div className="priority-queue-item" key={idx}>
                              <div className="pq-badge-col">
                                <span className={`priority-tag priority-${item.priority.toLowerCase()}`}>
                                  {item.priority}
                                </span>
                                <span className="pq-type-tag">{item.type}</span>
                              </div>
                              <div className="pq-info-col">
                                <div className="pq-name-row">
                                  <strong>{item.name}</strong>
                                  <span className="pq-stats">
                                    {item.high_risk_orders.toLocaleString()} high-risk ({item.high_risk_pct}%)
                                  </span>
                                </div>
                                <p className="pq-action-text">{item.action}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="management-methodology-note">
                      <Info size={14} className="info-icon" />
                      <span>
                        <strong>Prioritization Methodology:</strong> {managementData.methodology.prioritization_rule}{" "}
                        {managementData.methodology.thresholds}
                      </span>
                    </div>
                  </div>
                ) : null}
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h3>Country Risk Prioritization</h3>
                    <p className="subtext">Ranked by high-risk unique order volume and risk share</p>
                  </div>
                  {managementData?.country_prioritization?.length > 10 && (
                    <button
                      type="button"
                      className="action-btn"
                      onClick={() => setShowAllMgmtCountries((prev) => !prev)}
                    >
                      {showAllMgmtCountries ? "Show Top 10" : `Show All (${managementData.country_prioritization.length})`}
                    </button>
                  )}
                </div>

                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Country</th>
                        <th>Priority</th>
                        <th>Unique Orders</th>
                        <th>High-Risk Orders</th>
                        <th>High-Risk %</th>
                        <th>Avg Risk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {managementLoading ? (
                        <tr><td colSpan="6">Loading country prioritization data...</td></tr>
                      ) : managementError ? (
                        <tr><td colSpan="6" className="error-text">{managementError}</td></tr>
                      ) : !managementData?.country_prioritization?.length ? (
                        <tr><td colSpan="6">No country risk data available</td></tr>
                      ) : (
                        (showAllMgmtCountries
                          ? managementData.country_prioritization
                          : managementData.country_prioritization.slice(0, 10)
                        ).map((country) => {
                          const risk = Number(country.avg_risk);
                          return (
                            <tr key={country.country}>
                              <td><strong>{country.country}</strong></td>
                              <td>
                                <span className={`priority-tag priority-${country.priority.toLowerCase()}`}>
                                  {country.priority}
                                </span>
                              </td>
                              <td>{Number(country.total_orders).toLocaleString()}</td>
                              <td className="red-text font-bold">{Number(country.high_risk_orders).toLocaleString()}</td>
                              <td>{country.high_risk_pct}%</td>
                              <td>
                                <span className={`risk-pill ${getRiskLevel(risk).toLowerCase()}`}>
                                  {risk.toFixed(1)}%
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* =================================================
              VIEW 10: REPORTS
              ================================================= */}
          {activeTab === "reports" && (
            <ReportsView
              riskSummary={riskSummary}
              riskLoading={riskLoading}
              riskError={riskError}
              onRetryRisk={loadRiskSummary}
              managementData={managementData}
              managementLoading={managementLoading}
              managementError={managementError}
              onRetryManagement={loadManagement}
              alerts={highAlerts}
              alertsMeta={highAlertsMeta}
              importanceData={importanceData}
              onRefreshAll={refreshAllWorkspaceData}
            />
          )}

          {/* =================================================
              VIEW 11: SETTINGS
              ================================================= */}
          {activeTab === "settings" && (
            <SettingsView
              healthData={healthData}
              healthLoading={healthLoading}
              healthError={healthError}
              onRefreshHealth={loadHealth}
              supplierData={supplierData}
              inventoryData={inventoryData}
              theme={theme}
              onToggleTheme={toggleTheme}
            />
          )}

          <footer>
            AI-Powered Supply Chain Risk Intelligence System &nbsp;&middot;&nbsp;
            Active Model: {healthData?.model || "Random Forest"} &nbsp;&middot;&nbsp;
            Decision Threshold: {healthData?.threshold ? `${(healthData.threshold * 100).toFixed(0)}%` : "30%"}
          </footer>
        </div>
      </main>
    </div>
  );
}

export default App;
