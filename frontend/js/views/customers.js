/** Customer CRM & Loyalty View */

import { api } from "../api.js";
import { closeModal, openModal } from "../components/modal.js";
import { ICONS } from "../icons.js";
import { currency, escapeHtml, showToast, state } from "../state.js";

let custSearch = "";

export function renderCustomersView(container, refreshAll) {
  const filtered = state.customers.filter((c) => {
    if (!custSearch.trim()) return true;
    const q = custSearch.trim().toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.phone || "").toLowerCase().includes(q) ||
      (c.email || "").toLowerCase().includes(q)
    );
  });

  const totalPoints = state.customers.reduce((s, c) => s + (c.loyalty_points || 0), 0);

  container.innerHTML = `
    <div class="page-scroll">
      <div class="section-bar">
        <div style="display:flex;gap:10px;align-items:center;">
          <input id="cust-search" class="input" style="width:260px;height:38px;" placeholder="Search guest name, phone, email..." value="${escapeHtml(custSearch)}" />
          <span class="badge badge-brand mono">${state.customers.length} Members</span>
          <span class="badge badge-success mono">${totalPoints} Active Points</span>
        </div>
        <button class="btn btn-primary btn-sm" id="add-cust-btn">${ICONS.plus} Add Customer</button>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Phone</th>
              <th>Email</th>
              <th>Visits</th>
              <th>Total Spent</th>
              <th>Loyalty Points</th>
              <th style="text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtered.length === 0
                ? `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--text-muted);">No customers found.</td></tr>`
                : filtered
                    .map(
                      (c) => `
                      <tr>
                        <td>
                          <div style="font-weight:700;">${escapeHtml(c.name)}</div>
                          ${c.notes ? `<div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(c.notes)}</div>` : ""}
                        </td>
                        <td class="mono">${escapeHtml(c.phone || "—")}</td>
                        <td style="color:var(--text-secondary);">${escapeHtml(c.email || "—")}</td>
                        <td class="mono">${c.visit_count}</td>
                        <td class="mono"><strong>${currency(c.total_spent)}</strong></td>
                        <td><span class="badge badge-brand mono">${c.loyalty_points} pts</span></td>
                        <td style="text-align:right;white-space:nowrap;">
                          <button class="btn btn-ghost btn-sm" data-edit-cust="${c.id}">${ICONS.edit} Edit</button>
                          <button class="btn btn-ghost btn-sm" style="color:var(--danger);" data-del-cust="${c.id}">${ICONS.trash}</button>
                        </td>
                      </tr>
                    `
                    )
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  const searchInp = container.querySelector("#cust-search");
  searchInp.addEventListener("input", (e) => {
    custSearch = e.target.value;
    renderCustomersView(container, refreshAll);
    const next = container.querySelector("#cust-search");
    if (next) {
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    }
  });

  container.querySelector("#add-cust-btn").addEventListener("click", () => {
    openCustomerModal(null, refreshAll);
  });

  container.querySelectorAll("[data-edit-cust]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const c = state.customers.find((x) => x.id === Number(btn.dataset.editCust));
      if (c) openCustomerModal(c, refreshAll);
    });
  });

  container.querySelectorAll("[data-del-cust]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await api.deleteCustomer(Number(btn.dataset.delCust));
        showToast("Customer deleted", "success");
        await refreshAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  });
}

function openCustomerModal(existing, refreshAll) {
  const c = existing || { name: "", phone: "", email: "", notes: "" };
  openModal({
    title: existing ? `Edit Customer — ${escapeHtml(existing.name)}` : "New Loyalty Customer",
    size: "modal-sm",
    bodyHtml: `
      <div class="form-group">
        <label class="form-label" for="cust-name">Full Name</label>
        <input id="cust-name" class="input" value="${escapeHtml(c.name)}" placeholder="e.g. Layla Hassan" />
      </div>
      <div class="form-group">
        <label class="form-label" for="cust-phone">Phone Number</label>
        <input id="cust-phone" class="input mono" value="${escapeHtml(c.phone || "")}" placeholder="+1 555-019-2834" />
      </div>
      <div class="form-group">
        <label class="form-label" for="cust-email">Email</label>
        <input id="cust-email" type="email" class="input" value="${escapeHtml(c.email || "")}" placeholder="guest@example.com" />
      </div>
      <div class="form-group">
        <label class="form-label" for="cust-notes">Preferences / Allergies</label>
        <textarea id="cust-notes" class="textarea" rows="2">${escapeHtml(c.notes || "")}</textarea>
      </div>
    `,
    footerHtml: `
      <button class="btn btn-secondary" id="cm-cancel">Cancel</button>
      <button class="btn btn-primary" id="cm-save">${existing ? "Save Changes" : "Add Customer"}</button>
    `,
    onMount: (root) => {
      root.querySelector("#cm-cancel").addEventListener("click", closeModal);
      root.querySelector("#cm-save").addEventListener("click", async () => {
        const payload = {
          name: root.querySelector("#cust-name").value.trim(),
          phone: root.querySelector("#cust-phone").value.trim() || null,
          email: root.querySelector("#cust-email").value.trim(),
          notes: root.querySelector("#cust-notes").value.trim(),
        };
        if (!payload.name) return showToast("Customer name is required", "error");
        try {
          if (existing) {
            await api.updateCustomer(existing.id, payload);
            showToast(`Updated ${payload.name}`, "success");
          } else {
            await api.createCustomer(payload);
            showToast(`Added ${payload.name}`, "success");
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
