/** Real-Time Analytics & Executive Dashboard View */

import { ICONS } from "../icons.js";
import { currency, escapeHtml, state } from "../state.js";

export function renderAnalyticsView(container, refreshAll) {
  const data = state.analytics;
  if (!data) {
    container.innerHTML = `<div class="page-scroll"><div class="card">Loading analytics...</div></div>`;
    return;
  }

  const maxCatRev = Math.max(1, ...(data.category_sales || []).map((c) => c.revenue));
  const maxPayRev = Math.max(1, ...(data.payment_breakdown || []).map((p) => p.total));

  container.innerHTML = `
    <div class="page-scroll">
      <div class="section-bar">
        <div style="font-size:0.86rem;color:var(--text-secondary);">
          Live financial performance synced from NAANPOS SQLite ledger.
        </div>
        <div style="display:flex;gap:10px;">
          <button class="btn btn-secondary btn-sm" id="analytics-refresh">Refresh Data</button>
          <a class="btn btn-primary btn-sm" href="/api/analytics/export.csv" download="naanpos-sales-report.csv">
            ${ICONS.download} Export Sales CSV
          </a>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Total Net Revenue</span>
          <span class="kpi-value" style="color:var(--brand-primary-hover);">${currency(data.total_revenue)}</span>
          <span class="kpi-sub">Today: <strong class="mono">${currency(data.today_revenue)}</strong> (${data.today_orders} orders)</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Completed Orders</span>
          <span class="kpi-value">${data.completed_orders}</span>
          <span class="kpi-sub">Items sold: <strong class="mono">${data.items_sold}</strong></span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Avg Ticket Value</span>
          <span class="kpi-value">${currency(data.avg_order_value)}</span>
          <span class="kpi-sub">Tax collected: <strong class="mono">${currency(data.total_tax)}</strong></span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Open Table Bills</span>
          <span class="kpi-value" style="color:var(--warning);">${currency(data.open_orders_value)}</span>
          <span class="kpi-sub"><strong class="mono">${data.open_orders}</strong> active tickets on floor</span>
        </div>
      </div>

      <div class="analytics-two-col">
        <div class="card">
          <h3 class="card-title">Sales by Category</h3>
          ${
            (data.category_sales || []).length === 0
              ? `<div style="color:var(--text-muted);font-size:0.84rem;">No completed sales yet.</div>`
              : data.category_sales
                  .map(
                    (c) => `
                    <div class="bar-row">
                      <div class="bar-row-head">
                        <span>${escapeHtml(c.category_name)} <span style="color:var(--text-muted);font-weight:500;">(${c.units_sold} sold)</span></span>
                        <span class="mono">${currency(c.revenue)}</span>
                      </div>
                      <div class="bar-track">
                        <div class="bar-fill" style="width:${Math.max(4, Math.round((c.revenue / maxCatRev) * 100))}%;background:${escapeHtml(c.color)};"></div>
                      </div>
                    </div>
                  `
                  )
                  .join("")
          }
        </div>

        <div class="card">
          <h3 class="card-title">Payment Methods</h3>
          ${
            (data.payment_breakdown || []).length === 0
              ? `<div style="color:var(--text-muted);font-size:0.84rem;">No payments recorded yet.</div>`
              : data.payment_breakdown
                  .map(
                    (p) => `
                    <div class="bar-row">
                      <div class="bar-row-head">
                        <span style="text-transform:uppercase;">${escapeHtml(p.method)} <span style="color:var(--text-muted);font-weight:500;text-transform:none;">(${p.count} orders)</span></span>
                        <span class="mono">${currency(p.total)}</span>
                      </div>
                      <div class="bar-track">
                        <div class="bar-fill" style="width:${Math.max(6, Math.round((p.total / maxPayRev) * 100))}%;"></div>
                      </div>
                    </div>
                  `
                  )
                  .join("")
          }
        </div>
      </div>

      <div class="analytics-two-col">
        <div class="card">
          <h3 class="card-title">Top Selling Menu Items</h3>
          <div class="table-wrap" style="border:none;">
            <table class="data-table">
              <thead>
                <tr><th>Item</th><th>Qty Sold</th><th style="text-align:right;">Revenue</th></tr>
              </thead>
              <tbody>
                ${
                  (data.top_items || []).length === 0
                    ? `<tr><td colspan="3" style="text-align:center;color:var(--text-muted);">No items sold yet.</td></tr>`
                    : data.top_items
                        .map(
                          (it) => `
                          <tr>
                            <td><strong>${escapeHtml(it.product_name)}</strong></td>
                            <td class="mono">${it.quantity_sold}</td>
                            <td class="mono" style="text-align:right;"><strong>${currency(it.revenue)}</strong></td>
                          </tr>
                        `
                        )
                        .join("")
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">
            Low Stock Alerts
            <span class="badge ${(data.low_stock_items || []).length ? "badge-danger" : "badge-success"} mono">
              ${(data.low_stock_items || []).length}
            </span>
          </h3>
          ${
            (data.low_stock_items || []).length === 0
              ? `<div style="color:var(--success);font-size:0.86rem;font-weight:600;">All inventory levels are healthy!</div>`
              : `<div class="table-wrap" style="border:none;">
                  <table class="data-table">
                    <thead>
                      <tr><th>SKU</th><th>Product</th><th style="text-align:right;">Stock</th></tr>
                    </thead>
                    <tbody>
                      ${data.low_stock_items
                        .map(
                          (it) => `
                          <tr>
                            <td class="mono" style="color:var(--text-muted);">${escapeHtml(it.sku)}</td>
                            <td><strong>${escapeHtml(it.name)}</strong></td>
                            <td style="text-align:right;"><span class="badge badge-danger mono">${it.stock} / ${it.low_stock_threshold}</span></td>
                          </tr>
                        `
                        )
                        .join("")}
                    </tbody>
                  </table>
                </div>`
          }
        </div>
      </div>
    </div>
  `;

  container.querySelector("#analytics-refresh").addEventListener("click", () => refreshAll());
}
