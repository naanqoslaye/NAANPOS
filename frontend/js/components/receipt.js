/** Thermal Receipt Renderer & Print Modal for NAANPOS */

import { ICONS } from "../icons.js";
import { currency, escapeHtml, state } from "../state.js";
import { closeModal, openModal } from "./modal.js";

export function buildReceiptHtml(order) {
  const s = state.settings;
  const created = order.completed_at || order.created_at || "";
  const formattedDate = created
    ? new Date(created.includes("T") ? created : `${created.replace(" ", "T")}Z`).toLocaleString()
    : new Date().toLocaleString();

  const itemsRows = (order.items || [])
    .map((it) => {
      const mods = (it.modifiers || []).length
        ? `<div style="font-size:11px;color:#475569;padding-left:14px;">+ ${escapeHtml(it.modifiers.join(", "))}</div>`
        : "";
      const note = it.notes
        ? `<div style="font-size:11px;color:#64748b;padding-left:14px;">Note: ${escapeHtml(it.notes)}</div>`
        : "";
      return `
        <div class="receipt-row">
          <span>${it.quantity}x ${escapeHtml(it.product_name)}</span>
          <span>${currency(it.line_total)}</span>
        </div>
        ${mods}${note}
      `;
    })
    .join("");

  const orderTypeLabel = {
    dine_in: "Dine-In",
    takeaway: "Takeaway",
    delivery: "Delivery",
  }[order.order_type] || order.order_type;

  return `
    <div class="receipt-paper">
      <div class="receipt-center">
        <div style="font-size:17px;font-weight:800;letter-spacing:0.08em;">${escapeHtml(s.store_name || "NAANPOS")}</div>
        <div style="font-size:11px;color:#475569;">${escapeHtml(s.tagline || "")}</div>
        ${s.address ? `<div style="font-size:11px;color:#475569;">${escapeHtml(s.address)}</div>` : ""}
        ${s.phone ? `<div style="font-size:11px;color:#475569;">${escapeHtml(s.phone)}</div>` : ""}
      </div>
      <div class="receipt-divider"></div>
      <div class="receipt-row"><span>Order #</span><strong>${escapeHtml(order.order_number)}</strong></div>
      <div class="receipt-row"><span>Date</span><span>${escapeHtml(formattedDate)}</span></div>
      <div class="receipt-row"><span>Type</span><span>${escapeHtml(orderTypeLabel)}${order.table_name ? ` (${escapeHtml(order.table_name)})` : ""}</span></div>
      <div class="receipt-row"><span>Customer</span><span>${escapeHtml(order.customer_name || "Walk-in Guest")}</span></div>
      <div class="receipt-row"><span>Cashier</span><span>${escapeHtml(order.cashier_name || "")}</span></div>
      <div class="receipt-divider"></div>
      ${itemsRows}
      <div class="receipt-divider"></div>
      <div class="receipt-row"><span>Subtotal</span><span>${currency(order.subtotal)}</span></div>
      ${order.discount_amount > 0 ? `<div class="receipt-row"><span>Discount</span><span>-${currency(order.discount_amount)}</span></div>` : ""}
      <div class="receipt-row"><span>Tax (${order.tax_rate}%)</span><span>${currency(order.tax_amount)}</span></div>
      ${order.service_charge_amount > 0 ? `<div class="receipt-row"><span>Service (${order.service_charge_rate}%)</span><span>${currency(order.service_charge_amount)}</span></div>` : ""}
      <div class="receipt-divider"></div>
      <div class="receipt-row" style="font-size:15px;font-weight:800;"><span>TOTAL</span><span>${currency(order.total)}</span></div>
      <div class="receipt-row"><span>Payment</span><span style="text-transform:uppercase;">${escapeHtml(order.payment_method)}</span></div>
      ${order.payment_method === "cash" ? `
        <div class="receipt-row"><span>Cash Tendered</span><span>${currency(order.cash_received)}</span></div>
        <div class="receipt-row"><span>Change Due</span><strong>${currency(order.change_due)}</strong></div>
      ` : ""}
      <div class="receipt-divider"></div>
      <div class="receipt-center" style="font-size:11px;color:#475569;">
        ${escapeHtml(s.receipt_footer || "Thank you for visiting NAANPOS!")}
      </div>
    </div>
  `;
}

export function openReceiptModal(order, { onDone = null } = {}) {
  const receiptHtml = buildReceiptHtml(order);
  openModal({
    title: `Receipt — ${escapeHtml(order.order_number)}`,
    size: "modal-sm",
    bodyHtml: receiptHtml,
    footerHtml: `
      <button class="btn btn-secondary" id="receipt-print-btn">${ICONS.print} Print Receipt</button>
      <button class="btn btn-primary" id="receipt-done-btn">${ICONS.check} Done</button>
    `,
    onMount: (root) => {
      root.querySelector("#receipt-print-btn").addEventListener("click", () => {
        const printRoot = document.getElementById("print-receipt-root");
        if (printRoot) {
          printRoot.innerHTML = receiptHtml;
          window.print();
        }
      });
      root.querySelector("#receipt-done-btn").addEventListener("click", () => {
        closeModal();
        if (onDone) onDone();
      });
    },
  });
}
