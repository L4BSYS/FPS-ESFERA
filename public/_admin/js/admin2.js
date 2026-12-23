// admin2.js
// Helpers compartidos del panel admin. La única vista del panel es Mundo
// (world-admin.js): mapa, cuadrantes, capitales, lugares canónicos y
// mantenimiento de la base territorial.

function setPage(title, subtitle) {
  const titleEl = document.getElementById('admin-page-title');
  const subEl = document.getElementById('admin-page-subtitle');
  if (titleEl) titleEl.textContent = title;
  if (subEl) subEl.textContent = subtitle || '';
}

function adminToDate(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }
  return null;
}

function adminRelativeTime(date) {
  if (!date) return '—';
  const diff = Date.now() - date.getTime();
  if (diff < 0) return 'en el futuro';
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return 'recién';
  if (diff < hour) return 'hace ' + Math.max(1, Math.floor(diff / minute)) + ' min';
  if (diff < day) return 'hace ' + Math.floor(diff / hour) + ' h';
  if (diff < 7 * day) {
    const days = Math.max(1, Math.floor(diff / day));
    return 'hace ' + days + (days === 1 ? ' día' : ' días');
  }
  if (diff < 30 * day) return 'hace ' + Math.floor(diff / (7 * day)) + ' sem';
  if (diff < 365 * day) {
    const months = Math.max(1, Math.floor(diff / (30 * day)));
    return 'hace ' + months + (months === 1 ? ' mes' : ' meses');
  }
  const years = Math.max(1, Math.floor(diff / (365 * day)));
  return 'hace ' + years + (years === 1 ? ' año' : ' años');
}

function adminFactions() {
  const registry = window.LaGrietaFactions || {};
  const factions = registry.FACTIONS || {};
  const keys = registry.FACTION_KEYS || ['peronia', 'chetoslovakia', 'franjaDegrassa'];
  return keys.map(function (key) {
    return factions[key] || {
      key: key,
      label: key,
      color: '#7a7a7a'
    };
  });
}

function adminFormatNumber(value) {
  const n = Number(value) || 0;
  try {
    return n.toLocaleString('es-AR');
  } catch (e) {
    return String(Math.round(n));
  }
}

function adminFormatDate(value) {
  const date = adminToDate(value);
  if (!date) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return year + '/' + month + '/' + day + ' ' + hours + ':' + minutes;
}

function escapeHtmlAdmin(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function adminStatCard(label, value, hint, tone) {
  return '<div class="admin-stat-card' + (tone ? ' ' + tone : '') + '">' +
    '<span class="admin-stat-label">' + escapeHtmlAdmin(label) + '</span>' +
    '<strong class="admin-stat-value">' + escapeHtmlAdmin(value) + '</strong>' +
    (hint ? '<span class="admin-stat-hint">' + escapeHtmlAdmin(hint) + '</span>' : '') +
    '</div>';
}

(function bootAdminWorld() {
  let started = false;
  let attempts = 0;
  function openWorld() {
    if (started) return;
    const api = window.LaGrietaAdminWorld;
    if (!api || typeof api.open !== 'function') {
      if (attempts++ < 40) setTimeout(openWorld, 50);
      return;
    }
    started = true;
    api.open();
  }
  try {
    if (firebase.auth) {
      firebase.auth().onAuthStateChanged(function (user) {
        if (user) openWorld();
      });
      // Respaldo por si el listener no dispara (sesión ya restaurada).
      setTimeout(function () {
        if (!started && firebase.auth().currentUser) openWorld();
      }, 900);
    } else {
      openWorld();
    }
  } catch (e) {
    openWorld();
  }
})();
