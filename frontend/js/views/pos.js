/** POS Register View — Catalog, Cart, Modifiers, Hold/Park, and Checkout Modal */

import { api } from "../api.js";
import { closeModal, openModal } from "../components/modal.js";
import { openReceiptModal } from "../components/receipt.js";
import { foodIcon, ICONS } from "../icons.js";
import {
  computeCartTotals,
  currency,
  escapeHtml,
  loadOrderIntoCart,
  resetCart,
  round2,
  showToast,
  state,
} from "../state.js";

let appRefresh = () => {};

export function renderPosView(container, refreshAll) {
  appRefresh = refreshAll;

  const filteredProducts = state.products.filter((p) => {
    if (!p.is_active) return false;
    if (state.selectedCategoryId && p.category_id !== state.selectedCategoryId) return false;
    if (state.searchQuery.trim()) {
      const q = state.searchQuery.trim().toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const cartQtyByProduct = {};
  for (const item of state.cart) {
    cartQtyByProduct[item.product_id] = (cartQtyByProduct[item.product_id] || 0) + item.quantity;
  }

  const openOrders = state.orders.filter((o) => o.status === "open");
  const totals = computeCartTotals();

  const availableTables = state.tables.filter(
    (t) =>
      t.status !== "occupied" ||
      (state.activeOrderId && t.current_order_id === state.activeOrderId) ||
      t.id === state.selectedTableId
  );

  container.innerHTML = `
    <div class="pos-layout">
      <!-- Left: Catalog -->
      <section class="pos-catalog">
        <div class="catalog-toolbar">
          <div class="search-box">
            ${ICONS.search}
            <input
              type="text"
              id="pos-search-input"
              class="input"
              placeholder="Search dishes or scan SKU (e.g. NN-101) + Enter..."
              value="${escapeHtml(state.searchQuery)}"
              autocomplete="off"
            />
            <span class="search-hint"><kbd>F2</kbd></span>
          </div>
          <button class="btn btn-secondary" id="pos-parked-btn" title="View open & parked orders">
            ${ICONS.hold} Open Orders <span class="badge badge-brand mono">${openOrders.length}</span>
          </button>
        </div>

        <div class="category-strip" role="tablist">
          <button class="cat-pill ${state.selectedCategoryId === null ? "active" : ""}" data-cat-id="">
            All Menu <span class="mono" style="opacity:0.75;">(${state.products.length})</span>
          </button>
          ${state.categories
            .map(
              (c) => `
              <button class="cat-pill ${state.selectedCategoryId === c.id ? "active" : ""}" data-cat-id="${c.id}">
                <span class="cat-dot" style="background:${escapeHtml(c.color)}"></span>
                ${escapeHtml(c.name)}
                <span class="mono" style="opacity:0.75;">(${c.product_count ?? 0})</span>
              </button>
            `
            )
            .join("")}
        </div>

        <div class="product-grid" id="pos-product-grid">
          ${
            filteredProducts.length === 0
              ? `<div style="grid-column:1/-1;text-align:center;padding:48px 16px;color:var(--text-muted);">
                  No matching items found. Try another search or category.
                </div>`
              : filteredProducts
                  .map((p) => {
                    const outOfStock = p.track_inventory && p.stock <= 0;
                    const inCartQty = cartQtyByProduct[p.id] || 0;
                    const stockClass = outOfStock ? "out" : p.is_low_stock ? "low" : "";
                    const stockLabel = !p.track_inventory
                      ? "∞"
                      : outOfStock
                      ? "OUT"
                      : `${p.stock} left`;
                    return `
                      <button
                        class="product-card ${inCartQty ? "in-cart" : ""} ${outOfStock ? "out-of-stock" : ""}"
                        data-product-id="${p.id}"
                        ${outOfStock ? "disabled" : ""}
                      >
                        ${inCartQty ? `<span class="cart-qty-badge">${inCartQty}</span>` : ""}
                        <div class="product-card-top">
                          <div class="product-icon-box" style="background:${escapeHtml(p.color)}22;color:${escapeHtml(p.color)};">
                            ${foodIcon(p.icon)}
                          </div>
                          <span class="product-sku">${escapeHtml(p.sku)}</span>
                        </div>
                        <div class="product-name">${escapeHtml(p.name)}</div>
                        <div class="product-desc">${escapeHtml(p.description || p.category_name || "")}</div>
                        <div class="product-card-footer">
                          <span class="product-price">${currency(p.price)}</span>
                          <span class="stock-pill ${stockClass}">${stockLabel}</span>
                        </div>
                      </button>
                    `;
                  })
                  .join("")
          }
        </div>
      </section>

      <!-- Right: Active Order Ticket -->
      <aside class="pos-cart">
        <div class="cart-header">
          <div class="cart-title-row">
            <div class="cart-title">
              Current Ticket
              <span class="badge badge-neutral mono">${totals.itemCount} items</span>
            </div>
            <button class="btn btn-ghost btn-sm" id="cart-clear-btn" ${state.cart.length === 0 && !state.activeOrderId ? "disabled" : ""}>
              ${state.activeOrderId ? "New Ticket" : "Clear"}
            </button>
          </div>

          ${
            state.activeOrderNumber
              ? `<div class="active-order-banner">
                  <span>Editing Open Order <strong class="mono">${escapeHtml(state.activeOrderNumber)}</strong></span>
                  <span class="badge badge-brand">Active</span>
                </div>`
              : ""
          }

          <div class="segmented-control" role="group" aria-label="Order Type">
            ${[
              ["dine_in", "Dine-In"],
              ["takeaway", "Takeaway"],
              ["delivery", "Delivery"],
            ]
              .map(
                ([val, label]) => `
                <button class="seg-btn ${state.orderType === val ? "active" : ""}" data-order-type="${val}">${label}</button>
              `
              )
              .join("")}
          </div>

          <div class="cart-meta-row ${state.orderType !== "dine_in" ? "single" : ""}">
            ${
              state.orderType === "dine_in"
                ? `<select id="cart-table-select" class="mini-select" aria-label="Select dining table">
                    <option value="">No Table (Counter)</option>
                    ${availableTables
                      .map(
                        (t) => `
                        <option value="${t.id}" ${state.selectedTableId === t.id ? "selected" : ""}>
                          ${escapeHtml(t.name)} • ${escapeHtml(t.zone)} (${t.capacity}p)
                        </option>
                      `
                      )
                      .join("")}
                  </select>`
                : ""
            }
            <select id="cart-customer-select" class="mini-select" aria-label="Select customer">
              <option value="">Walk-in Guest</option>
              ${state.customers
                .map(
                  (c) => `
                  <option value="${c.id}" ${state.selectedCustomerId === c.id ? "selected" : ""}>
                    ${escapeHtml(c.name)} (${c.loyalty_points} pts)
                  </option>
                `
                )
                .join("")}
            </select>
          </div>
        </div>

        <!-- Cart Lines -->
        <div class="cart-items" id="cart-items-list">
          ${
            state.cart.length === 0
              ? `<div class="cart-empty">
                  ${ICONS.cart}
                  <div style="font-weight:700;color:var(--text-secondary);">Order ticket is empty</div>
                  <div style="font-size:0.78rem;">Tap items on the left or scan a SKU to start an order.</div>
                </div>`
              : state.cart
                  .map(
                    (item) => `
                    <div class="cart-item" data-uid="${escapeHtml(item.uid)}">
                      <div class="cart-item-top">
                        <div>
                          <div class="cart-item-name">${escapeHtml(item.name)}</div>
                          <div class="cart-item-unit">${currency(item.unit_price)} each</div>
                        </div>
                        <div class="cart-item-total">${currency(item.unit_price * item.quantity)}</div>
                      </div>
                      ${
                        item.modifiers.length || item.notes
                          ? `<div class="cart-item-mods">
                              ${item.modifiers.map((m) => `<span class="mod-tag">${escapeHtml(m)}</span>`).join("")}
                              ${item.notes ? `<span class="mod-note">"${escapeHtml(item.notes)}"</span>` : ""}
                            </div>`
                          : ""
                      }
                      <div class="cart-item-actions">
                        <div class="qty-stepper">
                          <button class="qty-btn" data-qty-action="dec" data-uid="${escapeHtml(item.uid)}" aria-label="Decrease quantity">−</button>
                          <span class="qty-val">${item.quantity}</span>
                          <button class="qty-btn" data-qty-action="inc" data-uid="${escapeHtml(item.uid)}" aria-label="Increase quantity">+</button>
                        </div>
                        <div style="display:flex;gap:4px;">
                          <button class="btn btn-ghost btn-sm" data-edit-item="${escapeHtml(item.uid)}" title="Modifiers & Kitchen Note">
                            ${ICONS.edit} Note
                          </button>
                          <button class="btn btn-ghost btn-sm" style="color:var(--danger);" data-remove-item="${escapeHtml(item.uid)}" title="Remove item">
                            ${ICONS.trash}
                          </button>
                        </div>
                      </div>
                    </div>
                  `
                  )
                  .join("")
          }
        </div>

        <!-- Totals & Actions -->
        <div class="cart-footer">
          <div class="discount-bar">
            <span style="font-size:0.72rem;font-weight:700;color:var(--text-muted);margin-right:2px;">DISCOUNT:</span>
            ${[
              ["none", 0, "None"],
              ["percent", 5, "5%"],
              ["percent", 10, "10%"],
              ["percent", 15, "15%"],
            ]
              .map(([dtype, dval, label]) => {
                const active = state.discountType === dtype && Number(state.discountValue) === dval;
                return `<button class="discount-chip ${active ? "active" : ""}" data-disc-type="${dtype}" data-disc-val="${dval}">${label}</button>`;
              })
              .join("")}
            <button class="discount-chip ${state.discountType === "fixed" || (state.discountType === "percent" && ![5, 10, 15].includes(Number(state.discountValue))) ? "active" : ""}" id="custom-discount-btn">
              Custom
            </button>
          </div>

          <div class="totals-list">
            <div class="total-row">
              <span>Subtotal</span>
              <span class="mono">${currency(totals.subtotal)}</span>
            </div>
            ${
              totals.discountAmount > 0
                ? `<div class="total-row discount">
                    <span>Discount (${state.discountType === "percent" ? `${state.discountValue}%` : "Fixed"})</span>
                    <span class="mono">-${currency(totals.discountAmount)}</span>
                  </div>`
                : ""
            }
            <div class="total-row">
              <span>Tax (${totals.taxRate}%)</span>
              <span class="mono">${currency(totals.taxAmount)}</span>
            </div>
            ${
              totals.serviceRate > 0
                ? `<div class="total-row">
                    <span>Service Charge (${totals.serviceRate}%)</span>
                    <span class="mono">${currency(totals.serviceAmount)}</span>
                  </div>`
                : ""
            }
            <div class="total-row grand">
              <span>Total</span>
              <span class="mono">${currency(totals.total)}</span>
            </div>
          </div>

          <div class="cart-cta-row">
            <button class="btn btn-secondary" id="pos-hold-btn" ${state.cart.length === 0 ? "disabled" : ""}>
              ${ICONS.hold} ${state.activeOrderId ? "Save Ticket" : "Send / Hold"}
            </button>
            <button class="btn btn-primary" id="pos-charge-btn" ${state.cart.length === 0 ? "disabled" : ""}>
              Charge ${currency(totals.total)}
            </button>
          </div>
        </div>
      </aside>
    </div>
  `;

  // Bind events
  const searchInput = container.querySelector("#pos-search-input");
  searchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderPosView(container, refreshAll);
    const nextInput = container.querySelector("#pos-search-input");
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  });

  // Barcode / SKU Enter-to-add
  searchInput.addEventListener("keydown", async (e) => {
    if (e.key === "Enter" && state.searchQuery.trim()) {
      const q = state.searchQuery.trim().toLowerCase();
      const exact = state.products.find((p) => p.sku.toLowerCase() === q);
      if (exact) {
        addProductToCart(exact);
        state.searchQuery = "";
        showToast(`Added ${exact.name} (${exact.sku})`, "success");
        renderPosView(container, refreshAll);
      }
    }
  });

  container.querySelectorAll("[data-cat-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const raw = btn.dataset.catId;
      state.selectedCategoryId = raw ? Number(raw) : null;
      renderPosView(container, refreshAll);
    });
  });

  container.querySelectorAll("[data-product-id]").forEach((card) => {
    card.addEventListener("click", () => {
      const pid = Number(card.dataset.productId);
      const prod = state.products.find((p) => p.id === pid);
      if (prod) {
        addProductToCart(prod);
        renderPosView(container, refreshAll);
      }
    });
  });

  container.querySelectorAll("[data-order-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.orderType = btn.dataset.orderType;
      if (state.orderType !== "dine_in") state.selectedTableId = null;
      renderPosView(container, refreshAll);
    });
  });

  const tableSelect = container.querySelector("#cart-table-select");
  if (tableSelect) {
    tableSelect.addEventListener("change", (e) => {
      state.selectedTableId = e.target.value ? Number(e.target.value) : null;
    });
  }

  const custSelect = container.querySelector("#cart-customer-select");
  if (custSelect) {
    custSelect.addEventListener("change", (e) => {
      state.selectedCustomerId = e.target.value ? Number(e.target.value) : null;
    });
  }

  container.querySelector("#cart-clear-btn").addEventListener("click", () => {
    resetCart();
    renderPosView(container, refreshAll);
  });

  container.querySelectorAll("[data-qty-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const uid = btn.dataset.uid;
      const item = state.cart.find((i) => i.uid === uid);
      if (!item) return;
      if (btn.dataset.qtyAction === "inc") {
        item.quantity += 1;
      } else {
        item.quantity -= 1;
        if (item.quantity <= 0) {
          state.cart = state.cart.filter((i) => i.uid !== uid);
        }
      }
      renderPosView(container, refreshAll);
    });
  });

  container.querySelectorAll("[data-remove-item]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.cart = state.cart.filter((i) => i.uid !== btn.dataset.removeItem);
      renderPosView(container, refreshAll);
    });
  });

  container.querySelectorAll("[data-edit-item]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = state.cart.find((i) => i.uid === btn.dataset.editItem);
      if (item) openItemModifierModal(item, () => renderPosView(container, refreshAll));
    });
  });

  container.querySelectorAll("[data-disc-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.discountType = btn.dataset.discType;
      state.discountValue = Number(btn.dataset.discVal);
      renderPosView(container, refreshAll);
    });
  });

  container.querySelector("#custom-discount-btn").addEventListener("click", () => {
    openCustomDiscountModal(() => renderPosView(container, refreshAll));
  });

  container.querySelector("#pos-parked-btn").addEventListener("click", () => {
    openParkedOrdersModal(() => renderPosView(container, refreshAll));
  });

  container.querySelector("#pos-hold-btn").addEventListener("click", () => handleHoldOrder(container));
  container.querySelector("#pos-charge-btn").addEventListener("click", () => openCheckoutModal(container));
}

export function triggerCheckoutShortcut() {
  if (state.route === "pos" && state.cart.length > 0) {
    const container = document.getElementById("view-container");
    openCheckoutModal(container);
  }
}

function addProductToCart(prod) {
  // Merge into existing unmodified cart line if present
  const existing = state.cart.find(
    (i) => i.product_id === prod.id && i.modifiers.length === 0 && !i.notes
  );
  if (existing) {
    existing.quantity += 1;
  } else {
    state.cart.push({
      uid: `line-${prod.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      product_id: prod.id,
      name: prod.name,
      unit_price: Number(prod.price),
      quantity: 1,
      modifiers: [],
      notes: "",
      available_modifiers: Array.isArray(prod.modifiers) ? prod.modifiers : [],
    });
  }
}

function openItemModifierModal(item, onSave) {
  const selected = new Set(item.modifiers || []);
  const available = item.available_modifiers || [];

  openModal({
    title: `Customize — ${escapeHtml(item.name)}`,
    size: "modal-sm",
    bodyHtml: `
      ${
        available.length
          ? `<div class="form-group">
              <label class="form-label">Quick Modifiers</label>
              <div class="mod-chip-grid" id="mod-chip-list">
                ${available
                  .map(
                    (m) => `
                    <button type="button" class="mod-chip ${selected.has(m) ? "selected" : ""}" data-mod="${escapeHtml(m)}">${escapeHtml(m)}</button>
                  `
                  )
                  .join("")}
              </div>
            </div>`
          : ""
      }
      <div class="form-group">
        <label class="form-label" for="item-note-input">Kitchen Special Note</label>
        <textarea id="item-note-input" class="textarea" rows="3" placeholder="e.g. No onions, serve piping hot, allergy alert...">${escapeHtml(item.notes || "")}</textarea>
      </div>
    `,
    footerHtml: `
      <button class="btn btn-secondary" id="mod-cancel-btn">Cancel</button>
      <button class="btn btn-primary" id="mod-save-btn">Save Customization</button>
    `,
    onMount: (root) => {
      root.querySelectorAll("[data-mod]").forEach((chip) => {
        chip.addEventListener("click", () => {
          const val = chip.dataset.mod;
          if (selected.has(val)) {
            selected.delete(val);
            chip.classList.remove("selected");
          } else {
            selected.add(val);
            chip.classList.add("selected");
          }
        });
      });
      root.querySelector("#mod-cancel-btn").addEventListener("click", closeModal);
      root.querySelector("#mod-save-btn").addEventListener("click", () => {
        item.modifiers = Array.from(selected);
        item.notes = root.querySelector("#item-note-input").value.trim();
        closeModal();
        onSave();
      });
    },
  });
}

function openCustomDiscountModal(onSave) {
  openModal({
    title: "Apply Custom Discount",
    size: "modal-sm",
    bodyHtml: `
      <div class="form-grid-2">
        <div class="form-group">
          <label class="form-label" for="disc-type-select">Type</label>
          <select id="disc-type-select" class="select">
            <option value="percent" ${state.discountType === "percent" ? "selected" : ""}>Percentage (%)</option>
            <option value="fixed" ${state.discountType === "fixed" ? "selected" : ""}>Fixed Amount (${escapeHtml(state.settings.currency_symbol)})</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="disc-val-input">Value</label>
          <input id="disc-val-input" type="number" min="0" step="0.5" class="input mono" value="${state.discountValue || 0}" />
        </div>
      </div>
    `,
    footerHtml: `
      <button class="btn btn-secondary" id="disc-clear">Remove Discount</button>
      <button class="btn btn-primary" id="disc-apply">Apply</button>
    `,
    onMount: (root) => {
      root.querySelector("#disc-clear").addEventListener("click", () => {
        state.discountType = "none";
        state.discountValue = 0;
        closeModal();
        onSave();
      });
      root.querySelector("#disc-apply").addEventListener("click", () => {
        const dtype = root.querySelector("#disc-type-select").value;
        const dval = Math.max(0, Number(root.querySelector("#disc-val-input").value) || 0);
        state.discountType = dval > 0 ? dtype : "none";
        state.discountValue = dval;
        closeModal();
        onSave();
      });
    },
  });
}

function openParkedOrdersModal(onLoad) {
  const openOrders = state.orders.filter((o) => o.status === "open");
  openModal({
    title: `Open & Parked Orders (${openOrders.length})`,
    bodyHtml:
      openOrders.length === 0
        ? `<div style="text-align:center;padding:24px;color:var(--text-muted);">No open or parked orders right now.</div>`
        : `<div style="display:flex;flex-direction:column;gap:10px;">
            ${openOrders
              .map(
                (o) => `
                <div class="card" style="padding:13px 15px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <strong class="mono">${escapeHtml(o.order_number)}</strong>
                      ${o.table_name ? `<span class="badge badge-brand">${escapeHtml(o.table_name)}</span>` : `<span class="badge badge-neutral">${escapeHtml(o.order_type)}</span>`}
                      <span class="badge badge-warning">${escapeHtml(o.kitchen_status)}</span>
                    </div>
                    <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:4px;">
                      ${escapeHtml(o.customer_name)} • ${o.items.reduce((s, i) => s + i.quantity, 0)} items
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:10px;">
                    <strong class="mono">${currency(o.total)}</strong>
                    <button class="btn btn-primary btn-sm" data-resume-order="${o.id}">Open</button>
                  </div>
                </div>
              `
              )
              .join("")}
          </div>`,
    onMount: (root) => {
      root.querySelectorAll("[data-resume-order]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const order = state.orders.find((o) => o.id === Number(btn.dataset.resumeOrder));
          if (order) {
            loadOrderIntoCart(order);
            closeModal();
            showToast(`Loaded ${order.order_number} into register`, "info");
            onLoad();
          }
        });
      });
    },
  });
}

function buildOrderPayload() {
  return {
    order_type: state.orderType,
    table_id: state.orderType === "dine_in" ? state.selectedTableId : null,
    customer_id: state.selectedCustomerId,
    cashier_name: state.settings.active_cashier,
    items: state.cart.map((i) => ({
      product_id: i.product_id,
      quantity: i.quantity,
      modifiers: i.modifiers,
      notes: i.notes,
    })),
    discount_type: state.discountType,
    discount_value: Number(state.discountValue || 0),
    notes: state.orderNotes,
    guest_count: state.guestCount || 2,
  };
}

async function handleHoldOrder(container) {
  if (state.cart.length === 0) return;
  try {
    const payload = buildOrderPayload();
    let order;
    if (state.activeOrderId) {
      order = await api.updateOrder(state.activeOrderId, payload);
      showToast(`Updated open ticket ${order.order_number}`, "success");
    } else {
      order = await api.createOrder({ ...payload, complete_now: false });
      showToast(`Sent ${order.order_number} to Kitchen & parked`, "success");
    }
    resetCart();
    await appRefresh();
  } catch (err) {
    showToast(err.message, "error");
  }
}

export function openCheckoutModal(container) {
  if (state.cart.length === 0) return;
  const totals = computeCartTotals();
  let method = "cash";
  let cashTendered = totals.total;
  let splitCash = round2(totals.total / 2);
  let splitCard = round2(totals.total - splitCash);

  const renderPaymentBody = (root) => {
    const body = root.querySelector("#pay-dynamic-body");
    const confirmBtn = root.querySelector("#pay-confirm-btn");

    if (method === "cash") {
      const change = round2(cashTendered - totals.total);
      const isEnough = cashTendered + 0.005 >= totals.total;
      confirmBtn.disabled = !isEnough;

      const quickBills = [
        { label: `Exact (${currency(totals.total)})`, val: totals.total },
        { label: `${state.settings.currency_symbol}20`, val: 20 },
        { label: `${state.settings.currency_symbol}50`, val: 50 },
        { label: `${state.settings.currency_symbol}100`, val: 100 },
        { label: `+${state.settings.currency_symbol}10`, val: round2(cashTendered + 10) },
      ];

      body.innerHTML = `
        <div class="form-group">
          <label class="form-label" for="cash-tendered-input">Cash Tendered</label>
          <input id="cash-tendered-input" type="number" step="0.01" min="0" class="input mono" style="font-size:1.3rem;font-weight:800;" value="${cashTendered.toFixed(2)}" />
        </div>
        <div class="quick-cash-row">
          ${quickBills
            .map(
              (b) => `<button type="button" class="btn btn-secondary btn-sm mono" data-quick-cash="${b.val}">${escapeHtml(b.label)}</button>`
            )
            .join("")}
        </div>
        <div class="change-banner ${isEnough ? "ready" : "short"}">
          <span>${isEnough ? "Change Due" : "Remaining Balance"}</span>
          <span class="mono" style="font-size:1.25rem;">${currency(Math.abs(change))}</span>
        </div>
      `;

      const inp = body.querySelector("#cash-tendered-input");
      inp.addEventListener("input", (e) => {
        cashTendered = Number(e.target.value) || 0;
        const nextChange = round2(cashTendered - totals.total);
        const ok = cashTendered + 0.005 >= totals.total;
        confirmBtn.disabled = !ok;
        const banner = body.querySelector(".change-banner");
        banner.className = `change-banner ${ok ? "ready" : "short"}`;
        banner.innerHTML = `
          <span>${ok ? "Change Due" : "Remaining Balance"}</span>
          <span class="mono" style="font-size:1.25rem;">${currency(Math.abs(nextChange))}</span>
        `;
      });
      body.querySelectorAll("[data-quick-cash]").forEach((btn) => {
        btn.addEventListener("click", () => {
          cashTendered = Number(btn.dataset.quickCash);
          renderPaymentBody(root);
        });
      });
    } else if (method === "split") {
      const paid = round2(splitCash + splitCard);
      const diff = round2(paid - totals.total);
      const ok = paid + 0.01 >= totals.total;
      confirmBtn.disabled = !ok;

      body.innerHTML = `
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label" for="split-cash-input">Cash Portion</label>
            <input id="split-cash-input" type="number" step="0.01" min="0" class="input mono" value="${splitCash.toFixed(2)}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="split-card-input">Card Portion</label>
            <input id="split-card-input" type="number" step="0.01" min="0" class="input mono" value="${splitCard.toFixed(2)}" />
          </div>
        </div>
        <div class="change-banner ${ok ? "ready" : "short"}">
          <span>${ok ? "Split Covered (Change)" : "Remaining to Cover"}</span>
          <span class="mono" style="font-size:1.15rem;">${currency(Math.abs(diff))}</span>
        </div>
      `;

      body.querySelector("#split-cash-input").addEventListener("input", (e) => {
        splitCash = Number(e.target.value) || 0;
        splitCard = Math.max(0, round2(totals.total - splitCash));
        renderPaymentBody(root);
      });
      body.querySelector("#split-card-input").addEventListener("input", (e) => {
        splitCard = Number(e.target.value) || 0;
        const sPaid = round2(splitCash + splitCard);
        const sOk = sPaid + 0.01 >= totals.total;
        confirmBtn.disabled = !sOk;
        const banner = body.querySelector(".change-banner");
        banner.className = `change-banner ${sOk ? "ready" : "short"}`;
        banner.innerHTML = `
          <span>${sOk ? "Split Covered (Change)" : "Remaining to Cover"}</span>
          <span class="mono" style="font-size:1.15rem;">${currency(Math.abs(round2(sPaid - totals.total)))}</span>
        `;
      });
    } else {
      confirmBtn.disabled = false;
      body.innerHTML = `
        <div class="card" style="text-align:center;background:var(--bg-surface-2);">
          <div style="font-weight:700;margin-bottom:4px;">
            ${method === "card" ? "Ready for Contactless / EMV Card Terminal" : "Ready for QR / Digital Wallet Scan"}
          </div>
          <div style="font-size:0.8rem;color:var(--text-secondary);">
            Amount authorized: <strong class="mono">${currency(totals.total)}</strong>
          </div>
        </div>
      `;
    }
  };

  openModal({
    title: "Complete Payment",
    bodyHtml: `
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;background:var(--bg-surface-2);">
        <div>
          <div style="font-size:0.75rem;text-transform:uppercase;color:var(--text-muted);font-weight:700;">Amount Due</div>
          <div class="mono" style="font-size:1.75rem;font-weight:800;color:var(--brand-primary-hover);">${currency(totals.total)}</div>
        </div>
        <div style="text-align:right;font-size:0.8rem;color:var(--text-secondary);">
          <div>${totals.itemCount} items</div>
          <div>${state.activeOrderNumber ? escapeHtml(state.activeOrderNumber) : "New Ticket"}</div>
        </div>
      </div>

      <div class="pay-methods-grid">
        ${[
          ["cash", "Cash", ICONS.cash],
          ["card", "Card", ICONS.card],
          ["qr", "QR Pay", ICONS.qr],
          ["split", "Split", ICONS.split],
        ]
          .map(
            ([key, label, icon]) => `
            <button type="button" class="pay-method-btn ${method === key ? "active" : ""}" data-pay-method="${key}">
              ${icon}
              <span>${label}</span>
            </button>
          `
          )
          .join("")}
      </div>

      <div id="pay-dynamic-body"></div>
    `,
    footerHtml: `
      <button class="btn btn-secondary" id="pay-cancel-btn">Cancel</button>
      <button class="btn btn-primary" id="pay-confirm-btn">${ICONS.check} Confirm &amp; Print Receipt</button>
    `,
    onMount: (root) => {
      renderPaymentBody(root);
      root.querySelectorAll("[data-pay-method]").forEach((btn) => {
        btn.addEventListener("click", () => {
          method = btn.dataset.payMethod;
          root.querySelectorAll("[data-pay-method]").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          renderPaymentBody(root);
        });
      });

      root.querySelector("#pay-cancel-btn").addEventListener("click", closeModal);
      root.querySelector("#pay-confirm-btn").addEventListener("click", async () => {
        const confirmBtn = root.querySelector("#pay-confirm-btn");
        confirmBtn.disabled = true;
        confirmBtn.textContent = "Processing...";
        try {
          const basePayload = buildOrderPayload();
          const paymentPayload = {
            payment_method: method,
            cash_received: method === "cash" ? cashTendered : totals.total,
            payment_breakdown:
              method === "split"
                ? { cash: splitCash, card: splitCard }
                : { [method]: totals.total },
          };

          let completedOrder;
          if (state.activeOrderId) {
            await api.updateOrder(state.activeOrderId, basePayload);
            completedOrder = await api.payOrder(state.activeOrderId, {
              ...paymentPayload,
              discount_type: state.discountType,
              discount_value: Number(state.discountValue || 0),
            });
          } else {
            completedOrder = await api.createOrder({
              ...basePayload,
              ...paymentPayload,
              complete_now: true,
            });
          }

          resetCart();
          closeModal();
          showToast(`Payment completed — ${completedOrder.order_number}`, "success");
          await appRefresh();
          openReceiptModal(completedOrder);
        } catch (err) {
          showToast(err.message, "error");
          confirmBtn.disabled = false;
          confirmBtn.innerHTML = `${ICONS.check} Confirm &amp; Print Receipt`;
        }
      });
    },
  });
}
