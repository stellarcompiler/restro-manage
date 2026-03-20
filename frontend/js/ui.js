/**
 * js/ui.js
 * Shared UI primitives: modal, toast, confirm dialog.
 */

/* ============================================================
   TOAST
   ============================================================ */
const ICONS = {
  success: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M13.5 4.5l-7 7L3 8"/></svg>`,
  error:   `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 4l8 8M12 4l-8 8"/></svg>`,
  info:    `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="8" cy="8" r="6"/><path d="M8 7v4M8 5.5v.5"/></svg>`,
  warning: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 2L14 13H2L8 2z"/><path d="M8 7v3M8 11.5v.5"/></svg>`,
};

function showToast(message, type = 'info', duration = 3200) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `
    <span class="toast-icon">${ICONS[type] || ICONS.info}</span>
    <span class="toast-msg">${message}</span>
    <button class="toast-dismiss" onclick="this.closest('.toast').remove()">×</button>
  `;
  container.appendChild(el);

  setTimeout(() => {
    el.classList.add('out');
    el.addEventListener('animationend', () => el.remove());
  }, duration);
}

/* ============================================================
   MODAL
   ============================================================ */
let _onModalSubmit = null;

function openModal({ title, body, submitLabel = 'Save', size = '', onSubmit, danger = false }) {
  _onModalSubmit = onSubmit;
  const backdrop = document.getElementById('modal-backdrop');
  const box      = document.getElementById('modal-box');
  if (!backdrop || !box) return;

  box.className = `modal-box${size ? ' modal-' + size : ''}`;
  box.innerHTML = `
    <div class="modal-header">
      <span class="modal-title">${title}</span>
      <button class="modal-close" onclick="closeModal()">×</button>
    </div>
    <div class="modal-body">${body}</div>
    <div class="modal-footer">
      <button class="btn btn-default" onclick="closeModal()">Cancel</button>
      <button class="btn ${danger ? 'btn-danger' : 'btn-accent'}" id="modal-submit">${submitLabel}</button>
    </div>
  `;

  document.getElementById('modal-submit').onclick = async () => {
    if (_onModalSubmit) {
      const btn = document.getElementById('modal-submit');
      btn.disabled = true;
      btn.textContent = 'Saving…';
      try {
        await _onModalSubmit();
      } catch (err) {
        // Surface unexpected errors thrown inside onSubmit handlers
        // that weren't caught by the caller (e.g. network errors
        // inside confirmDelete's onConfirm callback).
        showToast(err.message || 'Something went wrong', 'error');
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = submitLabel; }
      }
    }
  };

  backdrop.classList.add('open');
  setTimeout(() => {
    const first = box.querySelector('input, select, textarea');
    if (first) first.focus();
  }, 50);
}

function closeModal() {
  const backdrop = document.getElementById('modal-backdrop');
  if (backdrop) backdrop.classList.remove('open');
  _onModalSubmit = null;
}

// Close on backdrop click
document.addEventListener('DOMContentLoaded', () => {
  const backdrop = document.getElementById('modal-backdrop');
  if (backdrop) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
  }
});

// Close on Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

/* ============================================================
   CONFIRM DIALOG
   ============================================================ */
function confirmDelete(entityName, onConfirm) {
  openModal({
    title: 'Confirm deletion',
    size: 'sm',
    danger: true,
    submitLabel: 'Delete',
    body: `
      <div class="confirm-icon danger">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M6 2h4M2 4h12M5 4v8a1 1 0 001 1h4a1 1 0 001-1V4"/>
        </svg>
      </div>
      <div class="confirm-title">Delete ${entityName}?</div>
      <div class="confirm-msg">This action cannot be undone.</div>
    `,
    onSubmit: async () => {
      // BUG FIX: wrap onConfirm in try/catch so a FK rejection (409)
      // surfaces as a toast and closes the modal cleanly instead of
      // leaving the modal frozen open with the button stuck on "Saving…".
      try {
        await onConfirm();
        closeModal();
      } catch (err) {
        closeModal();
        showToast(err.message || 'Delete failed', 'error');
      }
    }
  });
}

/* ============================================================
   HELPERS
   ============================================================ */
function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtNum(n, decimals = 2) {
  if (n === null || n === undefined) return '—';
  return Number(n).toFixed(decimals);
}

function fmtCurrency(n) {
  if (n === null || n === undefined) return '—';
  return '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2 });
}

function statusBadge(status) {
  const map = { OK: 'badge-ok', Low: 'badge-low', Out: 'badge-out' };
  return `<span class="badge ${map[status] || 'badge-gray'}">${status}</span>`;
}

function skeletonRows(cols, count = 5) {
  return Array.from({ length: count }, () => `
    <tr class="loading-rows">
      ${Array.from({ length: cols }, () => `<td><div class="skeleton" style="height:14px;width:${60 + Math.random()*60|0}%"></div></td>`).join('')}
    </tr>
  `).join('');
}

function emptyState(msg = 'No records found', sub = '') {
  return `
    <tr><td colspan="99">
      <div class="empty-state">
        <svg class="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2">
          <path d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0H4"/>
        </svg>
        <div class="empty-state-title">${msg}</div>
        ${sub ? `<div class="empty-state-sub">${sub}</div>` : ''}
      </div>
    </td></tr>
  `;
}
