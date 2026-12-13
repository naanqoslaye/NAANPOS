/** NAANPOS Main Application Entrypoint, Router, Heartbeat & Global Shortcuts */

import { api } from "./api.js";
import { closeModal } from "./components/modal.js";
import { ICONS } from "./icons.js";
import { escapeHtml, showToast, state } from "./state.js";
import { renderAnalyticsView } from "./views/analytics.js";
import { renderCustomersView } from "./views/customers.js";
import { renderInventoryView } from "./views/inventory.js";
import { renderKdsView } from "./views/kds.js";
import { renderOrdersView } from "./views/orders.js";
import { renderPosView, triggerCheckoutShortcut } from "./views/pos.js";
import { renderSettingsView } from "./views/settings.js";
import { renderTablesView } from "./views/tables.js";

const ROUTES = [
  { id: "analytics", label: "Dashboard", subtitle: "Glassy V24 executive analytics & live sales telemetry", icon: ICONS.analytics },
  { id: "pos", label: "POS Register", subtitle: "Fast checkout & live table service", icon: ICONS.register },
  { id: "tables", label: "Floor & Tables", subtitle: "Dining room map & table occupancy", icon: ICONS.tables },
  { id: "kds", label: "Kitchen (KDS)", subtitle: "Live kitchen preparation queue", icon: ICONS.kds },
  { id: "orders", label: "Orders", subtitle: "Transaction ledger, receipts & refunds", icon: ICONS.orders },
  { id: "inventory", label: "Menu & Stock", subtitle: "Catalog items, categories & inventory", icon: ICONS.inventory },
  { id: "customers", label: "Customers", subtitle: "Guest CRM & loyalty points", icon: ICONS.customers },
  { id: "settings", label: "Settings", subtitle: "Store profile, tax, currency & staff", icon: ICONS.settings },
];

function applyTheme() {
  document.documentElement.setAttribute("data-theme", state.theme);
  const toggleBtn = document.getElementById("theme-switch");
  if (toggleBtn) {
    toggleBtn.setAttribute("aria-pressed", state.theme === "night" ? "true" : "false");
  }
}

function updateClock() {
  const now = new Date();
  const timeEl = document.getElementById("live-time");
  const dateEl = document.getElementById("live-date");
  if (timeEl) {
    timeEl.textContent = now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  }
  if (dateEl) {
    dateEl.textContent = now.toLocaleDateString([], {
      month: "short",
      day: "numeric",
    });
  }
}

function updateBrandingAndCashier() {
  const brandEl = document.getElementById("sidebar-store-name");
  const subEl = document.getElementById("sidebar-store-sub");
  if (brandEl) brandEl.textContent = state.settings.store_name || "NAANPOS";
  if (subEl) subEl.textContent = state.settings.tagline || "Point of Sale";

  const select = document.getElementById("cashier-select");
  const avatar = document.getElementById("cashier-avatar");
  if (select) {
    const staff = Array.isArray(state.settings.staff_list) && state.settings.staff_list.length
      ? state.settings.staff_list
      : ["Amina R.", "Manager"];
    const active = state.settings.active_cashier || staff[0];
    if (!staff.includes(active)) staff.unshift(active);
    select.innerHTML = staff
      .map((s) => `<option value="${escapeHtml(s)}" ${s === active ? "selected" : ""}>${escapeHtml(s)}</option>`)
      .join("");
    if (avatar) {
      const initials = active
        .split(/\s+/)
        .map((w) => w[0] || "")
        .join("")
        .slice(0, 2)
        .toUpperCase();
      avatar.textContent = initials || "NP";
    }
  }
}

function renderSidebar() {
  const nav = document.getElementById("nav-menu");
  if (!nav) return;

  const openOrdersCount = state.orders.filter((o) => o.status === "open").length;
  const kdsPendingCount = state.kdsTickets.filter((t) => t.kitchen_status !== "served").length;
  const lowStockCount = state.products.filter((p) => p.is_low_stock).length;

  nav.innerHTML = ROUTES.map((r) => {
    let badge = "";
    if (r.id === "tables" && openOrdersCount > 0) {
      badge = `<span class="nav-badge accent">${openOrdersCount}</span>`;
    } else if (r.id === "kds" && kdsPendingCount > 0) {
      badge = `<span class="nav-badge accent">${kdsPendingCount}</span>`;
    } else if (r.id === "inventory" && lowStockCount > 0) {
      badge = `<span class="nav-badge alert">${lowStockCount}</span>`;
    }
    return `
      <button class="nav-item ${state.route === r.id ? "active" : ""}" data-route="${r.id}">
        ${r.icon}
        <span>${r.label}</span>
        ${badge}
      </button>
    `;
  }).join("");

  nav.querySelectorAll("[data-route]").forEach((btn) => {
    btn.addEventListener("click", () => navigateTo(btn.dataset.route));
  });
}

function renderActiveView() {
  const routeObj = ROUTES.find((r) => r.id === state.route) || ROUTES[0];
  document.getElementById("page-title").textContent = routeObj.label;
  document.getElementById("page-subtitle").textContent = routeObj.subtitle;
  renderSidebar();

  const container = document.getElementById("view-container");
  switch (state.route) {
    case "pos":
      renderPosView(container, refreshAllData);
      break;
    case "tables":
      renderTablesView(container, refreshAllData, navigateTo);
      break;
    case "kds":
      renderKdsView(container, refreshAllData);
      break;
    case "orders":
      renderOrdersView(container, refreshAllData, navigateTo);
      break;
    case "inventory":
      renderInventoryView(container, refreshAllData);
      break;
    case "customers":
      renderCustomersView(container, refreshAllData);
      break;
    case "analytics":
      renderAnalyticsView(container, refreshAllData, navigateTo);
      break;
    case "settings":
      renderSettingsView(container, refreshAllData);
      break;
    default:
      renderPosView(container, refreshAllData);
  }
}

export function navigateTo(routeId) {
  state.route = routeId;
  renderActiveView();
}

function setApiStatus(online) {
  state.apiOnline = online;
  const pill = document.getElementById("api-status-pill");
  if (!pill) return;
  pill.className = `api-pill ${online ? "online" : "offline"}`;
  pill.querySelector(".api-label").textContent = online ? "Backend Online" : "Backend Offline";
}

export async function refreshAllData() {
  try {
    const [settings, categories, products, tables, customers, orders, kdsTickets, analytics] =
      await Promise.all([
        api.getSettings(),
        api.getCategories(),
        api.getProducts(),
        api.getTables(),
        api.getCustomers(),
        api.getOrders({ limit: 150 }),
        api.getKdsTickets(),
        api.getAnalyticsSummary(),
      ]);

    state.settings = { ...state.settings, ...settings };
    state.categories = categories;
    state.products = products;
    state.tables = tables;
    state.customers = customers;
    state.orders = orders;
    state.kdsTickets = kdsTickets;
    state.analytics = analytics;

    setApiStatus(true);
    updateBrandingAndCashier();
    renderActiveView();
  } catch (err) {
    setApiStatus(false);
    showToast(`API sync failed: ${err.message}`, "error");
  }
}

function bindGlobalEvents() {
  document.getElementById("theme-switch").addEventListener("click", () => {
    state.theme = state.theme === "night" ? "day" : "night";
    localStorage.setItem("glassy-theme", state.theme);
    applyTheme();
  });

  document.getElementById("cashier-select").addEventListener("change", async (e) => {
    const chosen = e.target.value;
    state.settings.active_cashier = chosen;
    updateBrandingAndCashier();
    try {
      await api.updateSettings({ active_cashier: chosen });
      showToast(`Active cashier switched to ${chosen}`, "info");
    } catch {
      // ignore non-fatal
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal();
    } else if (e.key === "F2") {
      e.preventDefault();
      if (state.route !== "pos") navigateTo("pos");
      const inp = document.getElementById("pos-search-input");
      if (inp) inp.focus();
    } else if (e.key === "F4") {
      e.preventDefault();
      triggerCheckoutShortcut();
    }
  });
}

async function bootstrap() {
  applyTheme();
  updateClock();
  setInterval(updateClock, 1000);
  bindGlobalEvents();
  await refreshAllData();

  // Periodic health check heartbeat
  setInterval(async () => {
    try {
      await api.health();
      setApiStatus(true);
    } catch {
      setApiStatus(false);
    }
  }, 15000);
}

bootstrap();
