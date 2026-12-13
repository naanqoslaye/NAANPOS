/** NAANPOS Glassy V24 — Executive Analytics Dashboard with Glowing SVG Charts */

import { ICONS } from "../icons.js";
import { currency, escapeHtml, state } from "../state.js";

function buildRevenueSplineSvg(orders) {
  const completed = (orders || [])
    .filter((o) => o.status === "completed")
    .slice()
    .reverse();

  // Build smooth revenue points from completed orders (fallback to gentle baseline if none)
  const points =
    completed.length >= 2
      ? completed.map((o, i) => ({
          label: o.order_number,
          value: Number(o.total || 0),
          idx: i,
        }))
      : [
          { label: "Start", value: 0 },
          ...(completed.length === 1
            ? [{ label: completed[0].order_number, value: Number(completed[0].total || 0) }]
            : [{ label: "Now", value: 0 }]),
        ];

  const width = 620;
  const height = 220;
  const padL = 48;
  const padR = 24;
  const padT = 24;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxVal = Math.max(20, ...points.map((p) => p.value)) * 1.15;

  const coords = points.map((p, idx) => {
    const x = padL + (points.length === 1 ? plotW / 2 : (idx / (points.length - 1)) * plotW);
    const y = padT + plotH - (p.value / maxVal) * plotH;
    return { ...p, x, y };
  });

  // Smooth cubic bezier spline path
  let linePath = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    linePath += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const y = padT + plotH * (1 - t);
    const val = maxVal * t;
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="rgba(59,130,246,0.14)" stroke-dasharray="4 5" />
      <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="10" font-family="var(--font-mono)">${state.settings.currency_symbol || "$"}${Math.round(val)}</text>
    `;
  });

  const nodes = coords
    .map(
      (c) => `
      <g>
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="8" fill="rgba(56, 189, 248, 0.22)" />
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.5" fill="#2563EB" stroke="#FFFFFF" stroke-width="2">
          <title>${escapeHtml(c.label)}: ${currency(c.value)}</title>
        </circle>
        <text x="${c.x.toFixed(1)}" y="${height - 10}" text-anchor="middle" fill="var(--text-muted)" font-size="10" font-family="var(--font-mono)">${escapeHtml(c.label)}</text>
      </g>
    `
    )
    .join("");

  return `
    <svg class="spline-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Order revenue trend chart">
      <defs>
        <linearGradient id="glassBlueArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.42" />
          <stop offset="60%" stop-color="#2563EB" stop-opacity="0.16" />
          <stop offset="100%" stop-color="#2563EB" stop-opacity="0.01" />
        </linearGradient>
        <linearGradient id="glassBlueStroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#38BDF8" />
          <stop offset="50%" stop-color="#2563EB" />
          <stop offset="100%" stop-color="#4F46E5" />
        </linearGradient>
        <filter id="blueLineGlow" x="-10%" y="-20%" width="120%" height="140%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      ${gridLines.join("")}
      <path d="${areaPath}" fill="url(#glassBlueArea)" />
      <path d="${linePath}" fill="none" stroke="url(#glassBlueStroke)" stroke-width="3.2" stroke-linecap="round" filter="url(#blueLineGlow)" />
      ${nodes}
    </svg>
  `;
}

function buildPaymentDonut(breakdown, totalRevenue) {
  const methodColors = {
    qr: "var(--accent-qr, #8b5cf6)",
    cash: "var(--accent-cash, #10b981)",
    card: "var(--accent-card, #06b6d4)",
    split: "#3b82f6",
  };
  const fallbackPalette = ["#8b5cf6", "#10b981", "#06b6d4", "#3b82f6"];
  const items = breakdown && breakdown.length ? breakdown : [];
  const total = Math.max(0.01, items.reduce((s, x) => s + Number(x.total || 0), 0));
  const r = 64;
  const circumference = 2 * Math.PI * r;

  let offset = 0;
  const arcs = items.map((it, idx) => {
    const frac = Number(it.total || 0) / total;
    const dash = Math.max(4, frac * circumference);
    const gap = Math.max(0, circumference - dash);
    const key = String(it.method || "").toLowerCase();
    const color = methodColors[key] || fallbackPalette[idx % fallbackPalette.length];
    const seg = `<circle cx="85" cy="85" r="${r}" fill="none" stroke="${color}" stroke-width="18" stroke-dasharray="${dash.toFixed(1)} ${gap.toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" stroke-linecap="round" transform="rotate(-90 85 85)" />`;
    offset += dash;
    return { seg, color, ...it, pct: Math.round(frac * 100) };
  });

  return `
    <div class="donut-wrap">
      <div class="donut-svg-box">
        <svg viewBox="0 0 170 170" width="170" height="170">
          <circle cx="85" cy="85" r="${r}" fill="none" stroke="rgba(59,130,246,0.12)" stroke-width="18" />
          ${arcs.map((a) => a.seg).join("")}
        </svg>
        <div class="donut-center-label">
          <div style="font-size:0.68rem;font-weight:700;color:var(--text-muted);text-transform:uppercase;">Revenue</div>
          <div class="mono" style="font-size:1.05rem;font-weight:800;color:var(--brand-primary);">${currency(totalRevenue)}</div>
        </div>
      </div>
      <div class="donut-legend">
        ${
          arcs.length === 0
            ? `<div style="color:var(--text-muted);font-size:0.84rem;">No payments yet.</div>`
            : arcs
                .map(
                  (a) => `
                  <div class="legend-item">
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span class="legend-dot" style="background:${a.color};box-shadow:0 0 8px ${a.color};"></span>
                      <span style="text-transform:uppercase;">${escapeHtml(a.method)}</span>
                      <span style="font-size:0.72rem;color:var(--text-muted);font-weight:600;">(${a.pct}%)</span>
                    </div>
                    <span class="mono" style="color:var(--brand-primary);">${currency(a.total)}</span>
                  </div>
                `
                )
                .join("")
        }
      </div>
    </div>
  `;
}

export function renderAnalyticsView(container, refreshAll, navigateTo) {
  const data = state.analytics;
  if (!data) {
    container.innerHTML = `<div class="page-scroll"><div class="card">Loading Glassy Dashboard...</div></div>`;
    return;
  }

  const maxCatRev = Math.max(1, ...(data.category_sales || []).map((c) => c.revenue));

  container.innerHTML = `
    <div class="page-scroll">
      <div class="section-bar">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span class="badge badge-brand">Glassy V24 Live</span>
          <span style="font-size:0.85rem;color:var(--text-secondary);font-weight:600;">
            Real-time revenue, payment mix &amp; kitchen telemetry synced with SQLite.
          </span>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" id="dash-open-pos">${ICONS.register} Open POS Register</button>
          <button class="btn btn-secondary btn-sm" id="analytics-refresh">Refresh</button>
          <a class="btn btn-secondary btn-sm" href="/api/analytics/export.csv" download="naanpos-sales-report.csv">
            ${ICONS.download} Export CSV
          </a>
        </div>
      </div>

      <!-- 4 Glowing Glass KPI Cards -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top-row">
            <span class="kpi-label">Total Net Revenue</span>
            <span class="kpi-icon-orb">${ICONS.analytics}</span>
          </div>
          <span class="kpi-value" style="color:var(--brand-primary);">${currency(data.total_revenue)}</span>
          <span class="kpi-sub">Today: <strong class="mono">${currency(data.today_revenue)}</strong> • ${data.today_orders} paid orders</span>
        </div>

        <div class="kpi-card">
          <div class="kpi-top-row">
            <span class="kpi-label">Completed Orders</span>
            <span class="kpi-icon-orb">${ICONS.orders}</span>
          </div>
          <span class="kpi-value">${data.completed_orders}</span>
          <span class="kpi-sub">Total dishes sold: <strong class="mono">${data.items_sold}</strong> units</span>
        </div>

        <div class="kpi-card">
          <div class="kpi-top-row">
            <span class="kpi-label">Average Ticket</span>
            <span class="kpi-icon-orb">${ICONS.card}</span>
          </div>
          <span class="kpi-value">${currency(data.avg_order_value)}</span>
          <span class="kpi-sub">Tax collected: <strong class="mono">${currency(data.total_tax)}</strong></span>
        </div>

        <div class="kpi-card">
          <div class="kpi-top-row">
            <span class="kpi-label">Open Floor Bills</span>
            <span class="kpi-icon-orb">${ICONS.tables}</span>
          </div>
          <span class="kpi-value" style="color:var(--info);">${currency(data.open_orders_value)}</span>
          <span class="kpi-sub"><strong class="mono">${data.open_orders}</strong> active dine-in tickets</span>
        </div>
      </div>

      <!-- Hero Charts Row: Glowing Spline + Payment Mix Donut -->
      <div class="dashboard-charts-grid">
        <div class="card">
          <h3 class="card-title">
            <span>Revenue Velocity by Order</span>
            <span class="badge badge-info mono">Live Stream</span>
          </h3>
          <div class="chart-canvas-wrap">
            ${buildRevenueSplineSvg(state.orders)}
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">
            <span>Payment Mix</span>
            <span class="badge badge-brand mono">${(data.payment_breakdown || []).length} Methods</span>
          </h3>
          ${buildPaymentDonut(data.payment_breakdown, data.total_revenue)}
        </div>
      </div>

      <!-- Category Sales & Top Dishes / Alerts -->
      <div class="analytics-two-col">
        <div class="card">
          <h3 class="card-title">
            <span>Sales by Category</span>
            <span class="badge badge-neutral mono">${(data.category_sales || []).length} Active</span>
          </h3>
          ${
            (data.category_sales || []).length === 0
              ? `<div style="color:var(--text-muted);font-size:0.84rem;">No completed sales yet.</div>`
              : data.category_sales
                  .map(
                    (c) => `
                    <div class="bar-row">
                      <div class="bar-row-head">
                        <span>${escapeHtml(c.category_name)} <span style="color:var(--text-muted);font-weight:500;">(${c.units_sold} sold)</span></span>
                        <span class="mono" style="color:var(--brand-primary);">${currency(c.revenue)}</span>
                      </div>
                      <div class="bar-track">
                        <div class="bar-fill" style="width:${Math.max(6, Math.round((c.revenue / maxCatRev) * 100))}%;"></div>
                      </div>
                    </div>
                  `
                  )
                  .join("")
          }
        </div>

        <div class="card">
          <h3 class="card-title">
            <span>Top Selling Menu Items</span>
            <span class="badge badge-brand">Best Sellers</span>
          </h3>
          <div class="table-wrap" style="border:none;box-shadow:none;background:transparent;">
            <table class="data-table">
              <thead>
                <tr><th>Item</th><th>Qty</th><th style="text-align:right;">Revenue</th></tr>
              </thead>
              <tbody>
                ${
                  (data.top_items || []).length === 0
                    ? `<tr><td colspan="3" style="text-align:center;color:var(--text-muted);">No items sold yet.</td></tr>`
                    : data.top_items
                        .slice(0, 6)
                        .map(
                          (it) => `
                          <tr>
                            <td><strong>${escapeHtml(it.product_name)}</strong></td>
                            <td class="mono">${it.quantity_sold}</td>
                            <td class="mono" style="text-align:right;color:var(--brand-primary);"><strong>${currency(it.revenue)}</strong></td>
                          </tr>
                        `
                        )
                        .join("")
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Low Stock Alerts -->
      <div class="card">
        <h3 class="card-title">
          <span>Inventory Health &amp; Low Stock Alerts</span>
          <span class="badge ${(data.low_stock_items || []).length ? "badge-danger" : "badge-success"} mono">
            ${(data.low_stock_items || []).length} Alerts
          </span>
        </h3>
        ${
          (data.low_stock_items || []).length === 0
            ? `<div style="color:var(--success);font-size:0.86rem;font-weight:700;">All inventory levels are healthy!</div>`
            : `<div class="table-wrap" style="border:none;box-shadow:none;background:transparent;">
                <table class="data-table">
                  <thead>
                    <tr><th>SKU</th><th>Product</th><th>Category</th><th style="text-align:right;">Stock Remaining</th></tr>
                  </thead>
                  <tbody>
                    ${data.low_stock_items
                      .map(
                        (it) => `
                        <tr>
                          <td class="mono" style="color:var(--brand-primary);font-weight:700;">${escapeHtml(it.sku)}</td>
                          <td><strong>${escapeHtml(it.name)}</strong></td>
                          <td><span class="badge badge-neutral">${escapeHtml(it.category_name)}</span></td>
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
  `;

  container.querySelector("#analytics-refresh").addEventListener("click", () => refreshAll());
  container.querySelector("#dash-open-pos").addEventListener("click", () => {
    if (navigateTo) navigateTo("pos");
  });
}
