/** Store Configuration & POS Settings View */

import { api } from "../api.js";
import { ICONS } from "../icons.js";
import { escapeHtml, showToast, state } from "../state.js";

export function renderSettingsView(container, refreshAll) {
  const s = state.settings;
  const staffStr = Array.isArray(s.staff_list) ? s.staff_list.join(", ") : "Amina R., Manager";

  container.innerHTML = `
    <div class="page-scroll">
      <div class="settings-grid">
        <div class="card">
          <h3 class="card-title">Store Profile &amp; Branding</h3>
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div class="form-group">
              <label class="form-label" for="set-store-name">POS Brand / Store Name</label>
              <input id="set-store-name" class="input" value="${escapeHtml(s.store_name || "NAANPOS")}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="set-tagline">Tagline</label>
              <input id="set-tagline" class="input" value="${escapeHtml(s.tagline || "")}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="set-address">Store Address</label>
              <input id="set-address" class="input" value="${escapeHtml(s.address || "")}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="set-phone">Phone Number</label>
              <input id="set-phone" class="input mono" value="${escapeHtml(s.phone || "")}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="set-footer">Receipt Footer Message</label>
              <textarea id="set-footer" class="textarea" rows="2">${escapeHtml(s.receipt_footer || "")}</textarea>
            </div>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">Tax, Currency &amp; Staff</h3>
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div class="form-grid-2">
              <div class="form-group">
                <label class="form-label" for="set-currency">Currency Symbol</label>
                <input id="set-currency" class="input mono" value="${escapeHtml(s.currency_symbol || "$")}" />
              </div>
              <div class="form-group">
                <label class="form-label" for="set-loyalty">Loyalty Pts / Unit</label>
                <input id="set-loyalty" type="number" step="0.5" min="0" class="input mono" value="${Number(s.loyalty_points_per_unit ?? 1)}" />
              </div>
            </div>
            <div class="form-grid-2">
              <div class="form-group">
                <label class="form-label" for="set-tax">Sales Tax Rate (%)</label>
                <input id="set-tax" type="number" step="0.1" min="0" max="50" class="input mono" value="${Number(s.tax_rate ?? 8.5)}" />
              </div>
              <div class="form-group">
                <label class="form-label" for="set-service">Dine-In Service Charge (%)</label>
                <input id="set-service" type="number" step="0.1" min="0" max="50" class="input mono" value="${Number(s.service_charge_rate ?? 5.0)}" />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label" for="set-staff">Cashier Staff List (comma-separated)</label>
              <input id="set-staff" class="input" value="${escapeHtml(staffStr)}" />
            </div>
            <div style="margin-top:8px;">
              <button class="btn btn-primary" id="save-settings-btn">${ICONS.check} Save All Settings</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector("#save-settings-btn").addEventListener("click", async () => {
    const staffList = container
      .querySelector("#set-staff")
      .value.split(",")
      .map((x) => x.trim())
      .filter(Boolean);

    const payload = {
      store_name: container.querySelector("#set-store-name").value.trim() || "NAANPOS",
      tagline: container.querySelector("#set-tagline").value.trim(),
      address: container.querySelector("#set-address").value.trim(),
      phone: container.querySelector("#set-phone").value.trim(),
      receipt_footer: container.querySelector("#set-footer").value.trim(),
      currency_symbol: container.querySelector("#set-currency").value.trim() || "$",
      tax_rate: Math.max(0, Number(container.querySelector("#set-tax").value) || 0),
      service_charge_rate: Math.max(0, Number(container.querySelector("#set-service").value) || 0),
      loyalty_points_per_unit: Math.max(0, Number(container.querySelector("#set-loyalty").value) || 0),
      staff_list: staffList.length ? staffList : ["Admin"],
    };
    try {
      await api.updateSettings(payload);
      showToast("NAANPOS settings saved", "success");
      await refreshAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}
