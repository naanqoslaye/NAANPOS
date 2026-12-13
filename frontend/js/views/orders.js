/** Order History, Receipts, and Refunds View */

import { api } from "../api.js";
import { openReceiptModal } from "../components/receipt.js";
import { ICONS } from "../icons.js";
import {
  currency,
  escapeHtml,
  loadOrderIntoCart,
  showToast,
  state,
} from "../state.js";

let statusFilter = "all";
let searchQuery = "";

export function renderOrdersView(container, refreshAll, navigateTo) {
  const filtered = state.orders.filter((o) => {
    if (statusFilter !== "all" && o.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        o.order_number.toLowerCase().includes(q) ||
        (o.customer_name || "").toLowerCase().includes(q) ||
        (o.table_name || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  container.innerHTML = `
    <div class="page-scroll">
      <div class="section-bar">
        <div class="filter-pills">
          ${[
            ["all", "All Orders"],
            ["open", "Open"],
            ["completed", "Completed"],
            ["refunded", "Refunded"],
            ["voided", "Voided"],
          ]
            .map(
              ([k, label]) => `
              <button class="cat-pill ${statusFilter === k ? "active" : ""}" data-status-filter="${k}">${label}</button>
            `
            )
            .join("")}
        </div>
        <div style="display:flex;gap:10px;align-items:center;">
          <input id="orders-search" class="input" style="width:240px;height:38px;" placeholder="Search order #, guest, table..." value="${escapeHtml(searchQuery)}" />
          <a class="btn btn-secondary btn-sm" href="/api/analytics/export.csv" download="naanpos-sales-report.csv">
            ${ICONS.download} Export CSV
          </a>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Order #</th>
              <th>Type / Table</th>
              <th>Customer</th>
              <th>Items</th>
              <th>Payment</th>
              <th>Status</th>
              <th>Total</th>
              <th>Date</th>
              <th style="text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtered.length === 0
                ? `<tr><td colspan="9" style="text-align:center;padding:32px;color:var(--text-muted);">No orders match your filter.</td></tr>`
                : filtered
                    .map((o) => {
                      const badgeCls = {
                        completed: "badge-success",
                        open: "badge-warning",
                        refunded: "badge-danger",
                        voided: "badge-neutral",
                      }[o.status] || "badge-neutral";

                      const dt = o.created_at
                        ? new Date(`${o.created_at.replace(" ", "T")}Z`).toLocaleString()
                        : "";
                      const count = (o.items || []).reduce((s, i) => s + i.quantity, 0);

                      return `
                        <tr>
                          <td class="mono"><strong>${escapeHtml(o.order_number)}</strong></td>
                          <td>
                            <span style="text-transform:capitalize;">${escapeHtml(o.order_type.replace("_", " "))}</span>
                            ${o.table_name ? `<span class="badge badge-brand" style="margin-left:4px;">${escapeHtml(o.table_name)}</span>` : ""}
                          </td>
                          <td>${escapeHtml(o.customer_name)}</td>
                          <td class="mono">${count}</td>
                          <td style="text-transform:uppercase;font-size:0.78rem;font-weight:700;">${escapeHtml(o.payment_method)}</td>
                          <td><span class="badge ${badgeCls}">${escapeHtml(o.status)}</span></td>
                          <td class="mono"><strong>${currency(o.total)}</strong></td>
                          <td style="color:var(--text-muted);font-size:0.78rem;">${escapeHtml(dt)}</td>
                          <td style="text-align:right;white-space:nowrap;">
                            ${
                              o.status === "open"
                                ? `<button class="btn btn-primary btn-sm" data-open-pos="${o.id}">Open</button>`
                                : `<button class="btn btn-secondary btn-sm" data-view-receipt="${o.id}">Receipt</button>`
                            }
                            ${
                              o.status === "open" || o.status === "completed"
                                ? `<button class="btn btn-danger btn-sm" data-refund-order="${o.id}" style="margin-left:4px;">${o.status === "open" ? "Void" : "Refund"}</button>`
                                : ""
                            }
                          </td>
                        </tr>
                      `;
                    })
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-status-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      statusFilter = btn.dataset.statusFilter;
      renderOrdersView(container, refreshAll, navigateTo);
    });
  });

  const inp = container.querySelector("#orders-search");
  inp.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderOrdersView(container, refreshAll, navigateTo);
    const next = container.querySelector("#orders-search");
    if (next) {
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    }
  });

  container.querySelectorAll("[data-open-pos]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ord = state.orders.find((o) => o.id === Number(btn.dataset.openPos));
      if (ord) {
        loadOrderIntoCart(ord);
        navigateTo("pos");
      }
    });
  });

  container.querySelectorAll("[data-view-receipt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ord = state.orders.find((o) => o.id === Number(btn.dataset.viewReceipt));
      if (ord) openReceiptModal(ord);
    });
  });

  container.querySelectorAll("[data-refund-order]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ord = state.orders.find((o) => o.id === Number(btn.dataset.refundOrder));
      if (!ord) return;
      try {
        await api.refundOrder(ord.id);
        showToast(
          `${ord.order_number} ${ord.status === "open" ? "voided" : "refunded & stock restored"}`,
          "success"
        );
        await refreshAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });
}
