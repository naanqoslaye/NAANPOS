/** Reactive global state & calculation utilities for NAANPOS */

export const state = {
  route: "analytics",
  theme: localStorage.getItem("glassy-theme") === "day" ? "day" : "night",
  apiOnline: false,

  // Data from Backend
  settings: {
    store_name: "NAANPOS",
    tagline: "Artisan Tandoor Kitchen & Bakery",
    address: "",
    phone: "",
    currency_symbol: "$",
    tax_rate: 8.5,
    service_charge_rate: 5.0,
    receipt_footer: "Thank you for dining with NAANPOS!",
    active_cashier: "Amina R.",
    staff_list: ["Amina R.", "Tariq K.", "Zara M.", "Manager"],
  },
  categories: [],
  products: [],
  tables: [],
  customers: [],
  orders: [],
  kdsTickets: [],
  analytics: null,

  // POS Register State
  selectedCategoryId: null,
  searchQuery: "",
  activeOrderId: null,
  activeOrderNumber: null,
  orderType: "dine_in", // dine_in | takeaway | delivery
  selectedTableId: null,
  selectedCustomerId: null,
  guestCount: 2,
  orderNotes: "",
  discountType: "none", // none | percent | fixed
  discountValue: 0,
  cart: [], // { uid, product_id, name, unit_price, quantity, modifiers: [], notes: "", available_modifiers: [] }
};

export function currency(amount) {
  const sym = state.settings.currency_symbol || "$";
  const num = Number(amount || 0);
  return `${sym}${num.toFixed(2)}`;
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function computeCartTotals() {
  const subtotal = round2(
    state.cart.reduce((sum, item) => sum + item.unit_price * item.quantity, 0)
  );
  let discountAmount = 0;
  if (state.discountType === "percent") {
    const pct = Math.min(100, Math.max(0, Number(state.discountValue) || 0));
    discountAmount = round2(subtotal * (pct / 100));
  } else if (state.discountType === "fixed") {
    discountAmount = round2(Math.min(subtotal, Math.max(0, Number(state.discountValue) || 0)));
  }
  const taxable = Math.max(0, round2(subtotal - discountAmount));
  const taxRate = Number(state.settings.tax_rate || 0);
  const taxAmount = round2(taxable * (taxRate / 100));
  const serviceRate = state.orderType === "dine_in" ? Number(state.settings.service_charge_rate || 0) : 0;
  const serviceAmount = round2(taxable * (serviceRate / 100));
  const total = round2(taxable + taxAmount + serviceAmount);
  const itemCount = state.cart.reduce((s, i) => s + i.quantity, 0);

  return {
    subtotal,
    discountAmount,
    taxRate,
    taxAmount,
    serviceRate,
    serviceAmount,
    total,
    itemCount,
  };
}

export function round2(val) {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

export function resetCart() {
  state.activeOrderId = null;
  state.activeOrderNumber = null;
  state.cart = [];
  state.selectedTableId = null;
  state.selectedCustomerId = null;
  state.guestCount = 2;
  state.orderNotes = "";
  state.discountType = "none";
  state.discountValue = 0;
}

export function loadOrderIntoCart(order) {
  state.activeOrderId = order.id;
  state.activeOrderNumber = order.order_number;
  state.orderType = order.order_type || "dine_in";
  state.selectedTableId = order.table_id || null;
  state.selectedCustomerId = order.customer_id || null;
  state.orderNotes = order.notes || "";
  state.discountType = order.discount_type || "none";
  state.discountValue = Number(order.discount_value || 0);
  state.cart = (order.items || []).map((it, idx) => {
    const prod = state.products.find((p) => p.id === it.product_id);
    return {
      uid: `ord-${order.id}-${idx}-${Date.now()}`,
      product_id: it.product_id,
      name: it.product_name,
      unit_price: Number(it.unit_price),
      quantity: Number(it.quantity),
      modifiers: Array.isArray(it.modifiers) ? [...it.modifiers] : [],
      notes: it.notes || "",
      available_modifiers: prod ? prod.modifiers : [],
    };
  });
}

export function showToast(message, type = "info") {
  const root = document.getElementById("toast-root");
  if (!root) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(10px)";
    el.style.transition = "all 200ms ease";
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

export function formatTimeAgo(isoUtcString) {
  if (!isoUtcString) return "";
  const normalized = isoUtcString.includes("T") ? isoUtcString : `${isoUtcString.replace(" ", "T")}Z`;
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(normalized).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m ago`;
  return new Date(normalized).toLocaleDateString();
}
