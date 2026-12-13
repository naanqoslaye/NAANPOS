/** NAANPOS Backend API Client */

const API_BASE = "/api";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore non-JSON body
    }
    throw new Error(message);
  }

  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  health: () => request("/health"),

  // Settings
  getSettings: () => request("/settings"),
  updateSettings: (settings) =>
    request("/settings", { method: "PUT", body: JSON.stringify({ settings }) }),

  // Categories
  getCategories: (includeInactive = false) =>
    request(`/categories?include_inactive=${includeInactive}`),
  createCategory: (payload) =>
    request("/categories", { method: "POST", body: JSON.stringify(payload) }),
  deleteCategory: (id) => request(`/categories/${id}`, { method: "DELETE" }),

  // Products
  getProducts: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/products${suffix}`);
  },
  lookupSku: (sku) => request(`/products/sku/${encodeURIComponent(sku)}`),
  createProduct: (payload) =>
    request("/products", { method: "POST", body: JSON.stringify(payload) }),
  updateProduct: (id, payload) =>
    request(`/products/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  adjustStock: (id, delta, reason = "Quick stock update") =>
    request(`/products/${id}/stock`, {
      method: "POST",
      body: JSON.stringify({ delta, reason }),
    }),
  deleteProduct: (id) => request(`/products/${id}`, { method: "DELETE" }),

  // Tables
  getTables: () => request("/tables"),
  createTable: (payload) =>
    request("/tables", { method: "POST", body: JSON.stringify(payload) }),
  updateTableStatus: (id, status, guest_count = undefined) =>
    request(`/tables/${id}/status`, {
      method: "PUT",
      body: JSON.stringify({ status, guest_count }),
    }),
  deleteTable: (id) => request(`/tables/${id}`, { method: "DELETE" }),

  // Customers
  getCustomers: (search = "") =>
    request(`/customers${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  createCustomer: (payload) =>
    request("/customers", { method: "POST", body: JSON.stringify(payload) }),
  updateCustomer: (id, payload) =>
    request(`/customers/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteCustomer: (id) => request(`/customers/${id}`, { method: "DELETE" }),

  // Orders & KDS
  getOrders: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/orders${suffix}`);
  },
  getOrder: (id) => request(`/orders/${id}`),
  getKdsTickets: () => request("/orders/kds"),
  createOrder: (payload) =>
    request("/orders", { method: "POST", body: JSON.stringify(payload) }),
  updateOrder: (id, payload) =>
    request(`/orders/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  payOrder: (id, payload) =>
    request(`/orders/${id}/pay`, { method: "POST", body: JSON.stringify(payload) }),
  updateKitchenStatus: (id, kitchen_status) =>
    request(`/orders/${id}/kitchen`, {
      method: "PUT",
      body: JSON.stringify({ kitchen_status }),
    }),
  refundOrder: (id) => request(`/orders/${id}/refund`, { method: "POST" }),

  // Analytics
  getAnalyticsSummary: () => request("/analytics/summary"),
};
