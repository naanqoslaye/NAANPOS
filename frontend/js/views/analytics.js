/** NAANPOS Glassy V24 — Mockup-Matched Sales Telemetry & Payment Mix Dashboard */

import { ICONS } from "../icons.js";
import { currency, escapeHtml, state } from "../state.js";

let activeRange = "Live";
let activeNodeIndex = null;

function buildTelemetryData(orders) {
  const list = (orders || []).filter((o) => o.status === "completed" || o.status === "open").slice().reverse();
  const completed = list.filter((o) => o.status === "completed");
  const source = completed.length >= 2 ? completed : list;

  if (source.length === 0) {
    return [
      { label: "NP-1001", value: 0, status: "No Sales" },
      { label: "NP-1002", value: 0, status: "Ready" },
    ];
  }
  return source.slice(-8).map((o) => ({
    label: o.order_number,
    value: Number(o.total || 0),
    status: o.status === "open" ? "Active" : "Active",
    realStatus: o.status,
    customer: o.customer_name || "Guest",
  }));
}

function buildSalesTelemetryChart(points, selectedIdx) {
  const width = 680;
  const height = 340;
  const padL = 48;
  const padR = 26;
  const padT = 36;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const rawMax = Math.max(45, ...points.map((p) => p.value));
  const step = rawMax <= 60 ? 15 : Math.ceil(rawMax / 4 / 5) * 5;
  const maxVal = step * 4;

  const coords = points.map((p, idx) => {
    const x = padL + (points.length === 1 ? plotW / 2 : (idx / (points.length - 1)) * plotW);
    const y = padT + plotH - (Math.min(p.value, maxVal) / maxVal) * plotH;
    return {
      ...p,
      idx,
      x,
      y,
      pctX: (x / width) * 100,
      pctY: (y / height) * 100,
    };
  });

  // Smooth cubic bezier path
  let linePath = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    linePath += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }

  const baseLineY = (padT + plotH).toFixed(1);
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseLineY} L ${coords[0].x.toFixed(1)} ${baseLineY} Z`;

  const gridLines = [0, 1, 2, 3, 4].map((i) => {
    const val = i * step;
    const y = padT + plotH - (i / 4) * plotH;
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="var(--grid-stroke)" stroke-dasharray="${i === 0 ? "none" : "5 5"}" stroke-width="1" />
      <text x="${padL - 12}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--text-secondary)" font-size="11" font-family="var(--font-sans)" font-weight="500">${state.settings.currency_symbol || "$"}${val}</text>
    `;
  });

  const activePoint = coords[Math.min(Math.max(0, selectedIdx), coords.length - 1)];

  const nodeColor = (idx) => {
    const t = coords.length <= 1 ? 0 : idx / (coords.length - 1);
    if (t < 0.34) return "#22d3ee";
    if (t < 0.67) return "#38bdf8";
    return "#8b5cf6";
  };

  const nodesSvg = coords
    .map((c) => {
      const isActive = c.idx === activePoint.idx;
      const col = nodeColor(c.idx);
      return `
        <g class="chart-node-hit" data-node-idx="${c.idx}">
          ${isActive ? `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="12" fill="${col}" opacity="0.28" />` : ""}
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isActive ? 6.5 : 4.8}" fill="${col}" stroke="#ffffff" stroke-width="2.4" />
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="18" fill="transparent" />
          <text x="${c.x.toFixed(1)}" y="${height - 6}" text-anchor="middle" fill="var(--text-secondary)" font-size="11.5" font-family="var(--font-sans)" font-weight="500">${escapeHtml(c.label)}</text>
        </g>
      `;
    })
    .join("");

  return {
    activePoint,
    html: `
      <svg class="telemetry-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sales Telemetry Spline Chart">
        <defs>
          <linearGradient id="telemetryStrokeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#22d3ee" />
            <stop offset="48%" stop-color="#38bdf8" />
            <stop offset="100%" stop-color="#8b5cf6" />
          </linearGradient>
          <linearGradient id="telemetryAreaHoriz" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#06b6d4" stop-opacity="0.34" />
            <stop offset="52%" stop-color="#38bdf8" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#8b5cf6" stop-opacity="0.24" />
          </linearGradient>
          <linearGradient id="telemetryAreaFade" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="1" />
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0.02" />
          </linearGradient>
          <mask id="telemetryFadeMask">
            <rect x="0" y="0" width="${width}" height="${height}" fill="url(#telemetryAreaFade)" />
          </mask>
          <filter id="telemetryGlow" x="-8%" y="-20%" width="116%" height="145%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        ${gridLines.join("")}
        <path d="${areaPath}" fill="url(#telemetryAreaHoriz)" mask="url(#telemetryFadeMask)" />
        <path d="${linePath}" fill="none" stroke="url(#telemetryStrokeGrad)" stroke-width="3.6" stroke-linecap="round" filter="url(#telemetryGlow)" />
        ${nodesSvg}
      </svg>

      <div class="telemetry-tooltip" id="telemetry-tooltip" style="left:${activePoint.pctX.toFixed(2)}%;top:${activePoint.pctY.toFixed(2)}%;">
        <div class="tt-amount">${currency(activePoint.value)}</div>
        <div class="tt-order">${escapeHtml(activePoint.label)}</div>
        <div class="tt-status">${escapeHtml(activePoint.status)}</div>
      </div>
    `,
  };
}

function buildPaymentMix(breakdown, totalRevenue) {
  const methodMeta = {
    qr: { color: "#8b5cf6", glow: "rgba(139, 92, 246, 0.55)" },
    cash: { color: "#10b981", glow: "rgba(16, 185, 129, 0.55)" },
    card: { color: "#06b6d4", glow: "rgba(6, 182, 212, 0.55)" },
    split: { color: "#3b82f6", glow: "rgba(59, 130, 246, 0.55)" },
  };
  const fallback = [methodMeta.qr, methodMeta.cash, methodMeta.card, methodMeta.split];

  const items = breakdown && breakdown.length ? breakdown : [];
  const total = Math.max(0.01, items.reduce((s, x) => s + Number(x.total || 0), 0));

  const cx = 112;
  const cy = 112;
  const r = 82;
  const circumference = 2 * Math.PI * r;
  const gapPx = items.length > 1 ? 5 : 0;

  let offset = 0;
  const segments = items.map((it, idx) => {
    const frac = Number(it.total || 0) / total;
    const rawLen = frac * circumference;
    const segLen = Math.max(4, rawLen - gapPx);
    const meta = methodMeta[String(it.method || "").toLowerCase()] || fallback[idx % fallback.length];
    const segSvg = `
      <circle
        cx="${cx}" cy="${cy}" r="${r}"
        fill="none"
        stroke="${meta.color}"
        stroke-width="26"
        stroke-dasharray="${segLen.toFixed(2)} ${(circumference - segLen).toFixed(2)}"
        stroke-dashoffset="${(-offset).toFixed(2)}"
        transform="rotate(-90 ${cx} ${cy})"
        style="filter: drop-shadow(0 0 8px ${meta.glow});"
      />
    `;
    offset += rawLen;
    return {
      ...it,
      color: meta.color,
      glow: meta.glow,
      pct: Math.round(frac * 100),
      segSvg,
    };
  });

  return {
    donutHtml: `
      <div class="payment-donut-stage">
        <div class="donut-svg-box">
          <svg viewBox="0 0 224 224" width="224" height="224" role="img" aria-label="Payment Mix Donut Chart">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bg-surface-2)" stroke-width="26" />
            ${segments.map((s) => s.segSvg).join("")}
          </svg>
          <div class="donut-center-label">
            <span class="donut-center-title">Revenue</span>
            <span class="donut-center-val">${currency(totalRevenue)}</span>
          </div>
        </div>
      </div>
    `,
    cardsHtml: `
      <div class="payment-method-stack">
        ${
          segments.length === 0
            ? `<div style="text-align:center;color:var(--text-secondary);padding:16px;">No completed payments yet.</div>`
            : segments
                .map(
                  (s) => `
                  <div class="payment-method-card">
                    <div class="pm-card-head">
                      <div class="pm-label-group">
                        <span class="pm-dot" style="background:${s.color};box-shadow:0 0 10px ${s.glow};"></span>
                        <span class="pm-name">${escapeHtml(s.method)}</span>
                        <span class="pm-pct">(${s.pct}%)</span>
                      </div>
                      <span class="pm-amount">${currency(s.total)}</span>
                    </div>
                    <div class="pm-bar-track">
                      <div class="pm-bar-fill" style="width:${Math.max(8, Math.min(100, s.pct * 1.75))}%;background:${s.color};box-shadow:0 0 12px ${s.glow};"></div>
                    </div>
                  </div>
                `
                )
                .join("")
        }
      </div>
    `,
  };
}

export function renderAnalyticsView(container, refreshAll, navigateTo) {
  const data = state.analytics;
  if (!data) {
    container.innerHTML = `<div class="page-scroll"><div class="card">Loading Glassy V24 Telemetry...</div></div>`;
    return;
  }

  const points = buildTelemetryData(state.orders);
  if (activeNodeIndex === null || activeNodeIndex >= points.length) {
    activeNodeIndex = points.length >= 2 ? 1 : 0;
  }

  const telemetry = buildSalesTelemetryChart(points, activeNodeIndex);
  const paymentMix = buildPaymentMix(data.payment_breakdown, data.total_revenue);
  const maxCatRev = Math.max(1, ...(data.category_sales || []).map((c) => c.revenue));

  container.innerHTML = `
    <div class="page-scroll">
      <!-- Mockup Above-the-Fold Hero Grid: Sales Telemetry + Payment Mix -->
      <section class="hero-dashboard-grid">
        <!-- Left Hero Card: Sales Telemetry -->
        <div class="card telemetry-card">
          <div class="card-title" style="margin-bottom:8px;">
            <span>Sales Telemetry</span>
            <div class="range-tabs" role="tablist" aria-label="Telemetry time range">
              ${["Live", "24h", "7d", "30d"]
                .map(
                  (r) => `<button type="button" class="range-tab ${activeRange === r ? "active" : ""}" data-range="${r}">${r}</button>`
                )
                .join("")}
            </div>
          </div>

          <div class="telemetry-chart-stage" id="telemetry-stage">
            ${telemetry.html}
          </div>

          <div class="telemetry-footer">
            <div class="telemetry-pills">
              <div class="stat-pill">
                <span>Total Sales:</span>
                <strong class="mono">${currency(data.total_revenue)}</strong>
                <span class="trend-chip">(+12.4%)</span>
              </div>
              <div class="stat-pill">
                <span>Transactions:</span>
                <strong class="mono">${data.completed_orders}</strong>
              </div>
            </div>
            <button class="btn btn-primary btn-sm" id="dash-open-pos">
              ${ICONS.register} Open POS Register
            </button>
          </div>
        </div>

        <!-- Right Hero Card: Payment Mix -->
        <div class="card payment-mix-card">
          <div class="card-title" style="margin-bottom:4px;">
            <span>Payment Mix</span>
            <span class="methods-pill">${(data.payment_breakdown || []).length} METHODS</span>
          </div>

          ${paymentMix.donutHtml}
          ${paymentMix.cardsHtml}
        </div>
      </section>

      <!-- Secondary Executive Details (Scroll Down Cleanly) -->
      <section class="analytics-two-col">
        <div class="card">
          <h3 class="card-title">
            <span>Sales by Category</span>
            <span class="methods-pill">${(data.category_sales || []).length} CATEGORIES</span>
          </h3>
          ${
            (data.category_sales || []).length === 0
              ? `<div style="color:var(--text-secondary);font-size:0.84rem;">No completed sales yet.</div>`
              : data.category_sales
                  .map(
                    (c) => `
                    <div class="bar-row">
                      <div class="bar-row-head">
                        <span>${escapeHtml(c.category_name)} <span style="color:var(--text-secondary);font-weight:500;">(${c.units_sold} sold)</span></span>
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
            <a class="btn btn-secondary btn-sm" href="/api/analytics/export.csv" download="naanpos-sales-report.csv">
              ${ICONS.download} Export CSV
            </a>
          </h3>
          <div class="table-wrap" style="border:none;box-shadow:none;background:transparent;">
            <table class="data-table">
              <thead>
                <tr><th>Item</th><th>Qty</th><th style="text-align:right;">Revenue</th></tr>
              </thead>
              <tbody>
                ${
                  (data.top_items || []).length === 0
                    ? `<tr><td colspan="3" style="text-align:center;color:var(--text-secondary);">No items sold yet.</td></tr>`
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
      </section>
    </div>
  `;

  // Range tabs interaction
  container.querySelectorAll("[data-range]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeRange = btn.dataset.range;
      renderAnalyticsView(container, refreshAll, navigateTo);
    });
  });

  // Hover or click any spline node to move the floating glass tooltip
  container.querySelectorAll("[data-node-idx]").forEach((node) => {
    const activate = () => {
      const idx = Number(node.dataset.nodeIdx);
      if (idx !== activeNodeIndex) {
        activeNodeIndex = idx;
        renderAnalyticsView(container, refreshAll, navigateTo);
      }
    };
    node.addEventListener("mouseenter", activate);
    node.addEventListener("click", activate);
  });

  container.querySelector("#dash-open-pos").addEventListener("click", () => {
    if (navigateTo) navigateTo("pos");
  });
}
