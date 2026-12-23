// admin2.js
// Helpers compartidos y navegación del panel admin: Mundo (world-admin.js),
// Usuarios (users-admin.js) y Firestore (data-admin.js).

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

function adminDataCall(action, payload) {
  const fn = firebase.functions().httpsCallable('adminData');
  const data = Object.assign({action: action}, payload || {});
  return fn(data).then(function (res) {
    return (res && res.data) || {};
  });
}

function adminErrorMessage(error) {
  if (!error) return 'Error desconocido.';
  const message = error.message || String(error);
  return message.replace(/^FirebaseError:\s*/i, '');
}

function adminPrettyJson(value) {
  try {
    return JSON.stringify(value, null, 2);
  } catch (e) {
    return String(value);
  }
}

const ADMIN_TAB_MODULES = {
  world: {global: 'LaGrietaAdminWorld', label: 'Mundo'},
  users: {global: 'LaGrietaAdminUsers', label: 'Usuarios'},
  data: {global: 'LaGrietaAdminData', label: 'Firestore'}
};

function adminSetActiveNav(tab) {
  ['world', 'users', 'data'].forEach(function (key) {
    const link = document.getElementById('load-' + key);
    if (!link) return;
    link.classList.toggle('active', key === tab);
  });
}

function adminOpenTab(tab, attempt) {
  const key = ADMIN_TAB_MODULES[tab] ? tab : 'world';
  const spec = ADMIN_TAB_MODULES[key];
  const moduleApi = window[spec.global];
  if (!moduleApi || typeof moduleApi.open !== 'function') {
    if ((attempt || 0) < 40) {
      setTimeout(function () {
        adminOpenTab(key, (attempt || 0) + 1);
      }, 50);
    }
    return;
  }
  adminSetActiveNav(key);
  moduleApi.open();
}

$(document).on('click', '#load-world, #load-users, #load-data', function (event) {
  event.preventDefault();
  const id = this.id || '';
  adminOpenTab(id.replace(/^load-/, ''));
});

(function bootAdminPanel() {
  let started = false;
  function openDefault() {
    if (started) return;
    started = true;
    adminOpenTab('world');
  }
  try {
    if (firebase.auth) {
      firebase.auth().onAuthStateChanged(function (user) {
        if (user) openDefault();
      });
      // Respaldo por si el listener no dispara (sesión ya restaurada).
      setTimeout(function () {
        if (!started && firebase.auth().currentUser) openDefault();
      }, 900);
    } else {
      openDefault();
    }
  } catch (e) {
    openDefault();
  }
})();
