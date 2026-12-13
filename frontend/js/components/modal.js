/** Reusable Modal Portal Manager for NAANPOS */

import { ICONS } from "../icons.js";

const modalRoot = () => document.getElementById("modal-root");

export function openModal({ title, bodyHtml, footerHtml = "", size = "", onMount = null }) {
  const root = modalRoot();
  if (!root) return;

  root.innerHTML = `
    <div class="modal-card ${size}" role="document">
      <div class="modal-header">
        <h2 class="modal-title">${title}</h2>
        <button class="icon-btn" id="modal-close-btn" aria-label="Close modal">${ICONS.close}</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ""}
    </div>
  `;

  root.classList.remove("hidden");

  const closeBtn = root.querySelector("#modal-close-btn");
  if (closeBtn) closeBtn.addEventListener("click", closeModal);

  root.onclick = (e) => {
    if (e.target === root) closeModal();
  };

  if (typeof onMount === "function") {
    onMount(root);
  }
}

export function closeModal() {
  const root = modalRoot();
  if (!root) return;
  root.classList.add("hidden");
  root.innerHTML = "";
  root.onclick = null;
}
