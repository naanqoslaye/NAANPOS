/** Menu & Inventory Management View */

import { api } from "../api.js";
import { closeModal, openModal } from "../components/modal.js";
import { ICONS } from "../icons.js";
import { currency, escapeHtml, showToast, state } from "../state.js";

let invTab = "products";
let invSearch = "";
let lowStockOnly = false;

export function renderInventoryView(container, refreshAll) {
  const lowStockCount = state.products.filter((p) => p.is_low_stock).length;

  const filteredProducts = state.products.filter((p) => {
    if (lowStockOnly && !p.is_low_stock) return false;
    if (invSearch.trim()) {
      const q = invSearch.trim().toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.category_name || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  container.innerHTML = `
    <div class="page-scroll">
      <div class="section-bar">
        <div class="filter-pills">
          <button class="cat-pill ${invTab === "products" ? "active" : ""}" data-inv-tab="products">
            Products (${state.products.length})
          </button>
          <button class="cat-pill ${invTab === "categories" ? "active" : ""}" data-inv-tab="categories">
            Categories (${state.categories.length})
          </button>
          ${
            invTab === "products"
              ? `<button class="cat-pill ${lowStockOnly ? "active" : ""}" id="toggle-low-stock-btn">
                  Low Stock Alerts <span class="badge ${lowStockCount ? "badge-danger" : "badge-success"} mono">${lowStockCount}</span>
                </button>`
              : ""
          }
        </div>
        <div style="display:flex;gap:10px;align-items:center;">
          ${
            invTab === "products"
              ? `<input id="inv-search" class="input" style="width:230px;height:38px;" placeholder="Filter SKU or name..." value="${escapeHtml(invSearch)}" />
                 <button class="btn btn-primary btn-sm" id="add-product-btn">${ICONS.plus} Add Product</button>`
              : `<button class="btn btn-primary btn-sm" id="add-category-btn">${ICONS.plus} Add Category</button>`
          }
        </div>
      </div>

      ${
        invTab === "products"
          ? `<div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Cost</th>
                    <th>Stock</th>
                    <th>Quick Restock</th>
                    <th style="text-align:right;">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    filteredProducts.length === 0
                      ? `<tr><td colspan="8" style="text-align:center;padding:32px;color:var(--text-muted);">No products match your filter.</td></tr>`
                      : filteredProducts
                          .map((p) => {
                            const margin = p.price > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : 0;
                            const badgeCls = !p.track_inventory
                              ? "badge-neutral"
                              : p.stock <= 0
                              ? "badge-danger"
                              : p.is_low_stock
                              ? "badge-warning"
                              : "badge-success";
                            return `
                              <tr>
                                <td class="mono" style="color:var(--text-muted);">${escapeHtml(p.sku)}</td>
                                <td>
                                  <div style="font-weight:700;">${escapeHtml(p.name)}</div>
                                  <div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(p.description || "")}</div>
                                </td>
                                <td><span class="badge badge-neutral">${escapeHtml(p.category_name || "")}</span></td>
                                <td class="mono"><strong>${currency(p.price)}</strong></td>
                                <td class="mono" style="color:var(--text-muted);">${currency(p.cost)} <span style="font-size:0.7rem;">(${margin}%)</span></td>
                                <td><span class="badge ${badgeCls} mono">${p.track_inventory ? p.stock : "∞"}</span></td>
                                <td style="white-space:nowrap;">
                                  <button class="btn btn-secondary btn-sm mono" data-stock-delta="-1" data-pid="${p.id}">-1</button>
                                  <button class="btn btn-secondary btn-sm mono" data-stock-delta="10" data-pid="${p.id}" style="margin-left:4px;">+10</button>
                                </td>
                                <td style="text-align:right;white-space:nowrap;">
                                  <button class="btn btn-ghost btn-sm" data-edit-prod="${p.id}">${ICONS.edit} Edit</button>
                                  <button class="btn btn-ghost btn-sm" style="color:var(--danger);" data-del-prod="${p.id}">${ICONS.trash}</button>
                                </td>
                              </tr>
                            `;
                          })
                          .join("")
                  }
                </tbody>
              </table>
            </div>`
          : `<div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Color</th>
                    <th>Category Name</th>
                    <th>Slug</th>
                    <th>Active Items</th>
                    <th style="text-align:right;">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${state.categories
                    .map(
                      (c) => `
                      <tr>
                        <td><span style="display:inline-block;width:20px;height:20px;border-radius:6px;background:${escapeHtml(c.color)};"></span></td>
                        <td><strong>${escapeHtml(c.name)}</strong></td>
                        <td class="mono" style="color:var(--text-muted);">${escapeHtml(c.slug)}</td>
                        <td class="mono">${c.product_count ?? 0}</td>
                        <td style="text-align:right;">
                          <button class="btn btn-danger btn-sm" data-del-cat="${c.id}">Delete</button>
                        </td>
                      </tr>
                    `
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
      }
    </div>
  `;

  container.querySelectorAll("[data-inv-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      invTab = btn.dataset.invTab;
      renderInventoryView(container, refreshAll);
    });
  });

  const lowBtn = container.querySelector("#toggle-low-stock-btn");
  if (lowBtn) {
    lowBtn.addEventListener("click", () => {
      lowStockOnly = !lowStockOnly;
      renderInventoryView(container, refreshAll);
    });
  }

  const searchInp = container.querySelector("#inv-search");
  if (searchInp) {
    searchInp.addEventListener("input", (e) => {
      invSearch = e.target.value;
      renderInventoryView(container, refreshAll);
      const next = container.querySelector("#inv-search");
      if (next) {
        next.focus();
        next.setSelectionRange(next.value.length, next.value.length);
      }
    });
  }

  const addProdBtn = container.querySelector("#add-product-btn");
  if (addProdBtn) addProdBtn.addEventListener("click", () => openProductModal(null, refreshAll));

  const addCatBtn = container.querySelector("#add-category-btn");
  if (addCatBtn) addCatBtn.addEventListener("click", () => openCategoryModal(refreshAll));

  container.querySelectorAll("[data-stock-delta]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await api.adjustStock(Number(btn.dataset.pid), Number(btn.dataset.stockDelta));
        showToast("Stock updated", "success");
        await refreshAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  container.querySelectorAll("[data-edit-prod]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prod = state.products.find((p) => p.id === Number(btn.dataset.editProd));
      if (prod) openProductModal(prod, refreshAll);
    });
  });

  container.querySelectorAll("[data-del-prod]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await api.deleteProduct(Number(btn.dataset.delProd));
        showToast("Product removed", "success");
        await refreshAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  container.querySelectorAll("[data-del-cat]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await api.deleteCategory(Number(btn.dataset.delCat));
        showToast("Category removed", "success");
        await refreshAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });
}

function openProductModal(existing, refreshAll) {
  const p = existing || {
    name: "",
    sku: "",
    category_id: state.categories[0]?.id || 1,
    description: "",
    price: 0,
    cost: 0,
    stock: 40,
    low_stock_threshold: 10,
    icon: "naan",
    color: "#E85D04",
    modifiers: [],
  };

  openModal({
    title: existing ? `Edit Product — ${escapeHtml(existing.name)}` : "Add New Menu Product",
    bodyHtml: `
      <div class="form-grid-2">
        <div class="form-group">
          <label class="form-label" for="pm-name">Product Name</label>
          <input id="pm-name" class="input" value="${escapeHtml(p.name)}" placeholder="e.g. Smoked Garlic Naan" />
        </div>
        <div class="form-group">
          <label class="form-label" for="pm-sku">SKU / Code</label>
          <input id="pm-sku" class="input mono" value="${escapeHtml(p.sku)}" placeholder="e.g. NN-109" />
        </div>
      </div>
      <div class="form-grid-2">
        <div class="form-group">
          <label class="form-label" for="pm-cat">Category</label>
          <select id="pm-cat" class="select">
            ${state.categories
              .map(
                (c) => `<option value="${c.id}" ${c.id === p.category_id ? "selected" : ""}>${escapeHtml(c.name)}</option>`
              )
              .join("")}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="pm-icon">Icon Style</label>
          <select id="pm-icon" class="select">
            ${["naan", "flame", "bowl", "rice", "drink", "dessert", "utensils"]
              .map((ic) => `<option value="${ic}" ${ic === p.icon ? "selected" : ""}>${ic}</option>`)
              .join("")}
          </select>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="pm-desc">Description</label>
        <input id="pm-desc" class="input" value="${escapeHtml(p.description || "")}" placeholder="Short menu description" />
      </div>
      <div class="form-grid-2">
        <div class="form-group">
          <label class="form-label" for="pm-price">Sale Price</label>
          <input id="pm-price" type="number" step="0.01" min="0" class="input mono" value="${Number(p.price).toFixed(2)}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="pm-cost">Unit Cost</label>
          <input id="pm-cost" type="number" step="0.01" min="0" class="input mono" value="${Number(p.cost || 0).toFixed(2)}" />
        </div>
      </div>
      <div class="form-grid-2">
        <div class="form-group">
          <label class="form-label" for="pm-stock">Current Stock</label>
          <input id="pm-stock" type="number" min="0" class="input mono" value="${p.stock}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="pm-low">Low Stock Alert At</label>
          <input id="pm-low" type="number" min="0" class="input mono" value="${p.low_stock_threshold}" />
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="pm-mods">Quick Modifiers (comma-separated)</label>
        <input id="pm-mods" class="input" value="${escapeHtml((p.modifiers || []).join(", "))}" placeholder="Extra Garlic, Mild, Spicy" />
      </div>
    `,
    footerHtml: `
      <button class="btn btn-secondary" id="pm-cancel">Cancel</button>
      <button class="btn btn-primary" id="pm-save">${existing ? "Save Changes" : "Create Product"}</button>
    `,
    onMount: (root) => {
      root.querySelector("#pm-cancel").addEventListener("click", closeModal);
      root.querySelector("#pm-save").addEventListener("click", async () => {
        const catId = Number(root.querySelector("#pm-cat").value);
        const catObj = state.categories.find((c) => c.id === catId);
        const payload = {
          name: root.querySelector("#pm-name").value.trim(),
          sku: root.querySelector("#pm-sku").value.trim().toUpperCase(),
          category_id: catId,
          icon: root.querySelector("#pm-icon").value,
          color: catObj?.color || "#E85D04",
          description: root.querySelector("#pm-desc").value.trim(),
          price: Number(root.querySelector("#pm-price").value) || 0,
          cost: Number(root.querySelector("#pm-cost").value) || 0,
          stock: Math.max(0, parseInt(root.querySelector("#pm-stock").value, 10) || 0),
          low_stock_threshold: Math.max(0, parseInt(root.querySelector("#pm-low").value, 10) || 0),
          modifiers: root
            .querySelector("#pm-mods")
            .value.split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        };
        if (!payload.name || !payload.sku) {
          return showToast("Name and SKU are required", "error");
        }
        try {
          if (existing) {
            await api.updateProduct(existing.id, payload);
            showToast(`Updated ${payload.name}`, "success");
          } else {
            await api.createProduct(payload);
            showToast(`Created ${payload.name}`, "success");
          }
          closeModal();
          await refreshAll();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    },
  });
}

function openCategoryModal(refreshAll) {
  openModal({
    title: "Add Menu Category",
    size: "modal-sm",
    bodyHtml: `
      <div class="form-group">
        <label class="form-label" for="cm-name">Category Name</label>
        <input id="cm-name" class="input" placeholder="e.g. Street Starters" />
      </div>
      <div class="form-group">
        <label class="form-label" for="cm-color">Accent Color</label>
        <input id="cm-color" type="color" class="input" style="height:44px;padding:4px;" value="#E85D04" />
      </div>
    `,
    footerHtml: `
      <button class="btn btn-secondary" id="cm-cancel">Cancel</button>
      <button class="btn btn-primary" id="cm-save">Create Category</button>
    `,
    onMount: (root) => {
      root.querySelector("#cm-cancel").addEventListener("click", closeModal);
      root.querySelector("#cm-save").addEventListener("click", async () => {
        const name = root.querySelector("#cm-name").value.trim();
        const color = root.querySelector("#cm-color").value;
        if (!name) return showToast("Category name is required", "error");
        try {
          await api.createCategory({ name, color, sort_order: state.categories.length + 1 });
          closeModal();
          showToast(`Created category ${name}`, "success");
          await refreshAll();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    },
  });
}
