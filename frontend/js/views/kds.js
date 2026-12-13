/** Live Kitchen Display System (KDS) View */

import { api } from "../api.js";
import { escapeHtml, formatTimeAgo, showToast, state } from "../state.js";

let kdsFilter = "all";

export function renderKdsView(container, refreshAll) {
  const tickets = state.kdsTickets.filter(
    (t) => kdsFilter === "all" || t.kitchen_status === kdsFilter
  );

  const counts = {
    pending: state.kdsTickets.filter((t) => t.kitchen_status === "pending").length,
    preparing: state.kdsTickets.filter((t) => t.kitchen_status === "preparing").length,
    ready: state.kdsTickets.filter((t) => t.kitchen_status === "ready").length,
  };

  container.innerHTML = `
    <div class="page-scroll">
      <div class="section-bar">
        <div class="filter-pills">
          ${[
            ["all", `All Active (${state.kdsTickets.length})`],
            ["pending", `New (${counts.pending})`],
            ["preparing", `Cooking (${counts.preparing})`],
            ["ready", `Ready (${counts.ready})`],
          ]
            .map(
              ([key, label]) => `
              <button class="cat-pill ${kdsFilter === key ? "active" : ""}" data-kds-filter="${key}">${label}</button>
            `
            )
            .join("")}
        </div>
        <button class="btn btn-secondary btn-sm" id="kds-refresh-btn">Refresh Board</button>
      </div>

      ${
        tickets.length === 0
          ? `<div class="card" style="text-align:center;padding:56px 20px;color:var(--text-muted);">
              <div style="font-size:1.05rem;font-weight:700;color:var(--text-secondary);margin-bottom:6px;">All Caught Up!</div>
              <div>No kitchen tickets in this queue. New orders from the Register appear here automatically.</div>
            </div>`
          : `<div class="kds-grid">
              ${tickets
                .map((ticket) => {
                  const nextMap = {
                    pending: { status: "preparing", label: "Start Cooking", cls: "btn-primary" },
                    preparing: { status: "ready", label: "Mark Ready", cls: "btn-success" },
                    ready: { status: "served", label: "Bump / Served", cls: "btn-secondary" },
                  };
                  const action = nextMap[ticket.kitchen_status] || nextMap.ready;
                  const badgeCls =
                    ticket.kitchen_status === "pending"
                      ? "badge-warning"
                      : ticket.kitchen_status === "preparing"
                      ? "badge-brand"
                      : "badge-success";

                  return `
                    <article class="kds-ticket ${ticket.kitchen_status}">
                      <div class="kds-ticket-head">
                        <div>
                          <div style="display:flex;align-items:center;gap:8px;">
                            <strong class="mono" style="font-size:1rem;">${escapeHtml(ticket.order_number)}</strong>
                            ${ticket.table_name ? `<span class="badge badge-brand">${escapeHtml(ticket.table_name)}</span>` : `<span class="badge badge-neutral">${escapeHtml(ticket.order_type)}</span>`}
                          </div>
                          <div style="font-size:0.74rem;color:var(--text-muted);margin-top:3px;">
                            ${escapeHtml(ticket.customer_name)} • ${formatTimeAgo(ticket.created_at)}
                          </div>
                        </div>
                        <span class="badge ${badgeCls}">${escapeHtml(ticket.kitchen_status)}</span>
                      </div>

                      <div class="kds-items">
                        ${(ticket.items || [])
                          .map(
                            (it) => `
                            <div class="kds-item-row">
                              <span class="kds-qty">${it.quantity}×</span>
                              <div>
                                <div style="font-weight:700;font-size:0.88rem;">${escapeHtml(it.product_name)}</div>
                                ${(it.modifiers || []).length ? `<div style="margin-top:3px;display:flex;flex-wrap:wrap;gap:4px;">${it.modifiers.map((m) => `<span class="mod-tag">${escapeHtml(m)}</span>`).join("")}</div>` : ""}
                                ${it.notes ? `<div class="mod-note" style="margin-top:3px;">Note: ${escapeHtml(it.notes)}</div>` : ""}
                              </div>
                            </div>
                          `
                          )
                          .join("")}
                        ${
                          ticket.notes
                            ? `<div style="margin-top:4px;padding:8px 10px;border-radius:8px;background:var(--warning-soft);color:var(--warning);font-size:0.78rem;font-weight:600;">
                                Order Note: ${escapeHtml(ticket.notes)}
                              </div>`
                            : ""
                        }
                      </div>

                      <div class="kds-footer">
                        <button class="btn ${action.cls}" style="flex:1;" data-kds-bump="${ticket.id}" data-next-status="${action.status}">
                          ${action.label}
                        </button>
                      </div>
                    </article>
                  `;
                })
                .join("")}
            </div>`
      }
    </div>
  `;

  container.querySelectorAll("[data-kds-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      kdsFilter = btn.dataset.kdsFilter;
      renderKdsView(container, refreshAll);
    });
  });

  container.querySelector("#kds-refresh-btn").addEventListener("click", () => refreshAll());

  container.querySelectorAll("[data-kds-bump]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await api.updateKitchenStatus(Number(btn.dataset.kdsBump), btn.dataset.nextStatus);
        showToast(`Ticket moved to ${btn.dataset.nextStatus}`, "success");
        await refreshAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });
}
