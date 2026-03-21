/**
 * js/nav.js
 * Builds the sidebar and marks the active page.
 *
 * LOGO — place your image at:
 *   frontend/assets/logo.jpg
 * Supported formats: .jpg, .jpeg, .png, .webp, .svg
 * Recommended size: at least 52×52 px (displayed at 26×26, 2× for retina)
 */

const NAV_ITEMS = [
  {
    href: 'index.html', label: 'Dashboard',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
      <rect x="1" y="1" width="6" height="6" rx="1"/>
      <rect x="9" y="1" width="6" height="6" rx="1"/>
      <rect x="1" y="9" width="6" height="6" rx="1"/>
      <rect x="9" y="9" width="6" height="6" rx="1"/>
    </svg>`
  },
  {
    href: 'categories.html', label: 'Categories',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
      <path d="M2 4h12M2 8h8M2 12h10"/>
    </svg>`
  },
  {
    href: 'ingredients.html', label: 'Ingredients',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
      <path d="M8 1v4M6 5h4c0 3-1 5-2 6S6 8 6 5z"/>
      <path d="M5 11a3 2 0 006 0"/>
    </svg>`
  },
  {
    href: 'suppliers.html', label: 'Suppliers',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
      <rect x="1" y="5" width="10" height="8" rx="1"/>
      <path d="M11 7l3 2v4h-3"/>
      <circle cx="4" cy="13" r="1.2" fill="currentColor" stroke="none"/>
      <circle cx="12" cy="13" r="1.2" fill="currentColor" stroke="none"/>
    </svg>`
  },
  {
    href: 'purchases.html', label: 'Purchases',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
      <path d="M1 2h2l2 7h7l2-5H5"/>
      <circle cx="7" cy="13" r="1.2" fill="currentColor" stroke="none"/>
      <circle cx="12" cy="13" r="1.2" fill="currentColor" stroke="none"/>
    </svg>`
  },
  {
    href: 'stock.html', label: 'Stock',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
      <path d="M8 1L15 5v6l-7 4L1 11V5l7-4z"/>
      <path d="M1 5l7 4 7-4M8 9v6"/>
    </svg>`
  },
];

function buildNav() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;

  const current = location.pathname.split('/').pop() || 'index.html';

  sidebar.innerHTML = `
    <a class="sidebar-logo" href="index.html">
      <div class="sidebar-logo-mark">
        <img
          src="assets/logo.png"
          alt="RestoDB logo"
          onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"
          style="width:60px;height:60px;object-fit:cover;border-radius:4px;display:block;"
        >
        <svg
          viewBox="0 0 14 14"
          style="display:none;width:14px;height:14px;fill:#fff"
        ><path d="M7 1C3.7 1 1 3.7 1 7s2.7 6 6 6 6-2.7 6-6-2.7-6-6-6zm0 2c.8 0 1.5.2 2.1.6L3.6 9.1C3.2 8.5 3 7.8 3 7c0-2.2 1.8-4 4-4zm0 8c-.8 0-1.5-.2-2.1-.6l5.5-5.5c.4.6.6 1.3.6 2.1 0 2.2-1.8 4-4 4z"/></svg>
      </div>
      <div>
        <div class="sidebar-logo-text">Pantry</div>
        <div class="sidebar-logo-sub">Inventory DBMS</div>
      </div>
    </a>

    <nav class="sidebar-nav">
      <div class="nav-section-label">Navigation</div>
      ${NAV_ITEMS.map(item => `
        <a href="${item.href}" class="nav-item${current === item.href ? ' active' : ''}">
          ${item.icon}
          <span>${item.label}</span>
        </a>
      `).join('')}
    </nav>

    <div class="sidebar-footer">
      v1.0.0 &mdash; MySQL InnoDB
      <span>localhost:5000</span>
    </div>
  `;
}

buildNav();
