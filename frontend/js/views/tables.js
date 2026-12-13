/** Floor Plan & Dining Tables Management View */

import { api } from "../api.js";
import { closeModal, openModal } from "../components/modal.js";
import { ICONS } from "../icons.js";
import {
  currency,
  escapeHtml,
  formatTimeAgo,
  loadOrderIntoCart,
  resetCart,
  showToast,
  state,
} from "../state.js";

let selectedZone = "All";

export function renderTablesView(container, refreshAll, navigateTo) {
  const zones = ["All", ...new Set(state.tables.map((t) => t.zone))];
  const filtered =
    selectedZone === "All"
      ? state.tables
      : state.tables.filter((t) => t.zone === selectedZone);

  const availCount = state.tables.filter((t) => t.status === "available").length;
  const occCount = state.tables.filter((t) => t.status === "occupied").length;
  const resCount = state.tables.filter((t) => t.status === "reserved").length;

  container.innerHTML = `
    <div class="page-scroll">
      <div class="section-bar">
        <div class="filter-pills">
          ${zones
            .map(
              (z) => `
              <button class="cat-pill ${selectedZone === z ? "active" : ""}" data-zone="${escapeHtml(z)}">${escapeHtml(z)}</button>
            `
            )
            .join("")}
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="badge badge-success">${availCount} Available</span>
          <span class="badge badge-brand">${occCount} Occupied</span>
          <span class="badge badge-warning">${resCount} Reserved</span>
          <button class="btn btn-primary btn-sm" id="add-table-btn">${ICONS.plus} Add Table</button>
        </div>
      </div>

      <div class="tables-grid">
        ${filtered
          .map((t) => {
            const statusBadge = {
              available: `<span class="badge badge-success">Available</span>`,
              occupied: `<span class="badge badge-brand">Occupied</span>`,
              reserved: `<span class="badge badge-warning">Reserved</span>`,
            }[t.status];

            return `
              <div class="table-card ${t.status}">
                <div class="table-card-head">
                  <div>
                    <div class="table-name">${escapeHtml(t.name)}</div>
                    <div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(t.zone)}</div>
                  </div>
                  ${statusBadge}
                </div>

                <div class="table-meta">
                  <span>Seats: <strong>${t.capacity}</strong></span>
                  ${
                    t.status === "occupied"
                      ? `<span class="mono" style="color:var(--brand-primary-hover);font-weight:800;">${currency(t.active_order_total || 0)}</span>`
                      : `<span>Guests: <strong>${t.guest_count || 0}</strong></span>`
                  }
                </div>

                ${
                  t.status === "occupied" && t.active_order_number
                    ? `<div style="background:var(--bg-surface-2);padding:8px 10px;border-radius:8px;font-size:0.76rem;display:flex;flex-direction:column;gap:3px;">
                        <div style="display:flex;justify-content:space-between;">
                          <strong class="mono">${escapeHtml(t.active_order_number)}</strong>
                          <span style="color:var(--text-muted);">${formatTimeAgo(t.active_order_created_at)}</span>
                        </div>
                        <div style="color:var(--text-secondary);">
                          ${escapeHtml(t.active_customer_name || "Guest")} • ${t.active_item_count || 0} items • KDS: <strong>${escapeHtml(t.active_kitchen_status || "")}</strong>
                        </div>
                      </div>`
                    : `<div style="font-size:0.76rem;color:var(--text-muted);min-height:44px;display:flex;align-items:center;">
                        ${t.status === "reserved" ? "Reserved for upcoming guests." : "Ready for walk-in or seated dining."}
                      </div>`
                }

                <div class="table-actions">
                  ${
                    t.status === "occupied" && t.current_order_id
                      ? `<button class="btn btn-primary btn-sm" data-open-order="${t.current_order_id}">Open in POS</button>`
                      : `<button class="btn btn-primary btn-sm" data-seat-table="${t.id}">Start Order</button>
                         <button class="btn btn-secondary btn-sm" data-toggle-reserve="${t.id}" data-cur-status="${t.status}">
                           ${t.status === "reserved" ? "Release" : "Reserve"}
                         </button>`
                  }
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;

  container.querySelectorAll("[data-zone]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedZone = btn.dataset.zone;
      renderTablesView(container, refreshAll, navigateTo);
    });
  });

  container.querySelectorAll("[data-seat-table]").forEach((btn) => {
    btn.addEventListener("click", () => {
      resetCart();
      state.orderType = "dine_in";
      state.selectedTableId = Number(btn.dataset.seatTable);
      navigateTo("pos");
    });
  });

  container.querySelectorAll("[data-open-order]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        const order = await api.getOrder(Number(btn.dataset.openOrder));
        loadOrderIntoCart(order);
        navigateTo("pos");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  container.querySelectorAll("[data-toggle-reserve]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const tid = Number(btn.dataset.toggleReserve);
      const nextStatus = btn.dataset.curStatus === "reserved" ? "available" : "reserved";
      try {
        await api.updateTableStatus(tid, nextStatus, nextStatus === "reserved" ? 4 : 0);
        showToast(`Table marked ${nextStatus}`, "success");
        await refreshAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });

  container.querySelector("#add-table-btn").addEventListener("click", () => {
    openModal({
      title: "Add Dining Table",
      size: "modal-sm",
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="tbl-name">Table Name</label>
          <input id="tbl-name" class="input mono" placeholder="e.g. T-13" />
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label" for="tbl-zone">Zone</label>
            <input id="tbl-zone" class="input" value="Main Hall" />
          </div>
          <div class="form-group">
            <label class="form-label" for="tbl-cap">Seats</label>
            <input id="tbl-cap" type="number" min="1" max="20" class="input mono" value="4" />
          </div>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-secondary" id="tbl-cancel">Cancel</button>
        <button class="btn btn-primary" id="tbl-save">Create Table</button>
      `,
      onMount: (root) => {
        root.querySelector("#tbl-cancel").addEventListener("click", closeModal);
        root.querySelector("#tbl-save").addEventListener("click", async () => {
          const name = root.querySelector("#tbl-name").value.trim();
          const zone = root.querySelector("#tbl-zone").value.trim() || "Main Hall";
          const capacity = Number(root.querySelector("#tbl-cap").value) || 4;
          if (!name) return showToast("Enter a table name", "error");
          try {
            await api.createTable({ name, zone, capacity });
            closeModal();
            showToast(`Created table ${name}`, "success");
            await refreshAll();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  });
}
