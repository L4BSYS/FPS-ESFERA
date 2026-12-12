
//Mercado Pago Stuff
/*

Mercado Pago espacio de prueba

LaGrieta Test Admin
App

LaGrieta Test Player
abCLkQH3N0

Link de check test compra

set hidden variables - environment configuration
firebase functions:config:unset mercadopago.access_token
firebase deploy --only functions

firebase functions:config:set mercadopago.client_id="465234380308365"

*/

$('#load-home').on('click', function () {
  $('#content').empty();
  renderAdminHome(true);
});

$('#load-users').on('click', function () {
  $('#content').empty();
  fetchUsers();
});

$('#load-factions').on('click', function () {
  $('#content').empty();
  fetchFactionRequests('pending');
});

$('#load-world').on('click', function () {
  $('#content').empty();
  fetchWorldState();
});

$('#load-rooms').on('click', function () {
  $('#content').empty();
  fetchRooms();
});

$('#load-configuration').on('click', function () {
  setPage('Configuración', 'Parámetros generales del sitio.');
  $('#content').load('configuration.html');
});

$('#load-notifications').on('click', function () {
  $('#content').empty();
  fetchNotifications();
});

$('#load-payments').on('click', function () {
  $('#content').empty();
  fetchPayments();
});

$('#load-mercadopagoPayments').on('click', function () {
  $('#content').empty();
  fetchMercadoPagoPayments();
});

$('#load-mercadopagoSubscriptions').on('click', function () {
  $('#content').empty();
  fetchMercadoPagoSubscriptions();
});

// Título y subtítulo del panel según la sección.
function setPage(title, subtitle) {
  const titleEl = document.getElementById('admin-page-title');
  const subEl = document.getElementById('admin-page-subtitle');
  if (titleEl) titleEl.textContent = title;
  if (subEl) subEl.textContent = subtitle || '';
}

/* ---------- Helpers compartidos de usuarios ---------- */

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

// Búsqueda sin acentos ni mayúsculas: "sofia" encuentra "Sofía".
function adminFold(value) {
  let text = String(value == null ? '' : value).toLowerCase();
  try { text = text.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
  return text;
}

function adminNormalizeUser(doc) {
  const data = doc.data() || {};
  return {
    id: doc.id,
    name: data.name || '',
    nickname: data.nickname || '',
    email: data.email || '',
    phone: data.phone || '',
    provider: data.provider || data.providers || '',
    providerId: data.providerId || '',
    role: data.role || 'user',
    isAdmin: data.isAdmin === true,
    credits: Number(data.credits) || 0,
    loginCount: Number(data.loginCount) || 0,
    lastLogin: adminToDate(data.lastLogin),
    createdAt: adminToDate(data.createdAt),
    updatedAt: adminToDate(data.updatedAt),
    city: data.city || '',
    alignment: data.alignment || null
  };
}

function adminFactionByKey(key) {
  if (!key) return null;
  const factions = adminFactions();
  for (let i = 0; i < factions.length; i++) {
    if (factions[i].key === key) return factions[i];
  }
  return null;
}

function factionBadgeAdmin(key) {
  const faction = adminFactionByKey(key);
  if (!faction) return '<span class="admin-faction-pill is-none">Sin bando</span>';
  return '<span class="admin-faction-pill" style="--faction-color:' +
    faction.color + '">' + escapeHtmlAdmin(faction.label) + '</span>';
}

function adminAvatar(user) {
  const source = (user && (user.name || user.nickname || user.email || user.id)) || '?';
  const initials = String(source).trim().split(/\s+/).slice(0, 2).map(function (part) {
    return part.charAt(0).toUpperCase();
  }).join('') || '?';
  const palette = ['#c23b22', '#2f6fed', '#c9a227', '#1f8a5b', '#7a4fb3', '#b3541e'];
  let hash = 0;
  const seed = String((user && (user.id || user.email)) || source);
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) % palette.length;
  return '<span class="admin-avatar" style="--avatar:' + palette[hash] + '">' +
    escapeHtmlAdmin(initials) + '</span>';
}

/* ==================================================
   HOME — resumen general
   ================================================== */

function renderAdminHome(force) {
  const content = document.getElementById('content');
  if (!content) return;
  if (content.children.length && !force) return;
  setPage('Panel', 'Resumen general de La Grieta.');
  content.innerHTML =
    '<div class="admin-home">' +
    '<div class="admin-stat-grid" id="admin-home-stats">' +
    adminStatSkeleton('Usuarios totales') +
    adminStatSkeleton('Administradores') +
    adminStatSkeleton('Nuevos (7 días)') +
    adminStatSkeleton('Con bando') +
    adminStatSkeleton('Influencia total') +
    adminStatSkeleton('Salas activas') +
    '</div>' +
    '<div class="admin-home-cols">' +
    '<section class="admin-panel admin-home-panel">' +
    '<h3>Estado de la grieta</h3>' +
    '<div id="admin-home-influence"><div class="admin-empty">Cargando…</div></div>' +
    '</section>' +
    '<section class="admin-panel admin-home-panel">' +
    '<h3>Últimos registros</h3>' +
    '<div id="admin-home-recent"><div class="admin-empty">Cargando…</div></div>' +
    '</section>' +
    '</div>' +
    '<div class="admin-quick-grid">' +
    '<button type="button" class="admin-quick-card" data-admin-nav="load-users">' +
    '<strong>Usuarios</strong><span>Altas, bandos, roles y créditos de ' +
    'los jugadores.</span></button>' +
    '<button type="button" class="admin-quick-card" data-admin-nav="load-influence">' +
    '<strong>Influencia</strong><span>Estado de la grieta, aporte por ' +
    'juego y mejores jugadores.</span></button>' +
    '<button type="button" class="admin-quick-card" data-admin-nav="load-factions">' +
    '<strong>Facciones</strong><span>Aprobar o rechazar pedidos de cambio ' +
    'de bando.</span></button>' +
    '<button type="button" class="admin-quick-card" data-admin-nav="load-rooms">' +
    '<strong>Salas online</strong><span>Ver salas del FPS y limpiar el ' +
    'servidor cuando haga falta.</span></button>' +
    '</div>' +
    '</div>';
  loadAdminHomeData();
}

function adminStatSkeleton(label) {
  return '<div class="admin-stat-card"><span class="admin-stat-label">' +
    escapeHtmlAdmin(label) + '</span><strong class="admin-stat-value">—</strong>' +
    '<span class="admin-stat-hint">Cargando…</span></div>';
}

function adminStatCard(label, value, hint, tone) {
  return '<div class="admin-stat-card' + (tone ? ' ' + tone : '') + '">' +
    '<span class="admin-stat-label">' + escapeHtmlAdmin(label) + '</span>' +
    '<strong class="admin-stat-value">' + escapeHtmlAdmin(value) + '</strong>' +
    (hint ? '<span class="admin-stat-hint">' + escapeHtmlAdmin(hint) + '</span>' : '') +
    '</div>';
}

function loadAdminHomeData() {
  const usersPromise = getUsers().get()
    .then(function (snapshot) {
      const users = [];
      snapshot.forEach(function (doc) { users.push(adminNormalizeUser(doc)); });
      return users;
    })
    .catch(function (error) {
      console.warn('No se pudieron leer los usuarios:', error);
      return null;
    });

  const influencePromise = firebase.firestore().collection('influence').doc('current').get()
    .then(function (doc) { return doc.exists ? (doc.data() || {}) : null; })
    .catch(function (error) {
      console.warn('No se pudo leer la influencia:', error);
      return null;
    });

  const pendingPromise = firebase.firestore().collection('factionChangeRequests')
    .where('status', '==', 'pending').get()
    .then(function (snapshot) { return snapshot.size; })
    .catch(function () { return null; });

  const roomsPromise = firebase.functions().httpsCallable('adminRooms')({ action: 'list' })
    .then(function (result) { return (result.data && result.data.rooms) || []; })
    .catch(function () { return null; });

  Promise.all([usersPromise, influencePromise, pendingPromise, roomsPromise])
    .then(function (results) {
      renderAdminHomeStats(results[0], results[1], results[2], results[3]);
      renderAdminHomeInfluence(results[1]);
      renderAdminHomeRecent(results[0]);
    });
}

function renderAdminHomeStats(users, influence, pending, rooms) {
  const target = document.getElementById('admin-home-stats');
  if (!target) return;

  const list = users || [];
  const now = Date.now();
  const week = 7 * 24 * 60 * 60 * 1000;
  const admins = list.filter(function (u) { return u.isAdmin; }).length;
  const withFaction = list.filter(function (u) { return !!u.alignment; }).length;
  const newWeek = list.filter(function (u) {
    return u.createdAt && (now - u.createdAt.getTime()) <= week;
  }).length;
  const activeRooms = rooms ? rooms.filter(function (r) {
    return r.status === 'playing' || r.status === 'waiting';
  }).length : null;

  let totalInfluence = null;
  if (influence) {
    totalInfluence = 0;
    adminFactions().forEach(function (faction) {
      totalInfluence += Math.max(0, Number(influence[faction.key]) || 0);
    });
  }

  const cards = [
    adminStatCard('Usuarios totales', users ? adminFormatNumber(list.length) : '—',
      users ? 'Registrados en el sitio' : 'Sin permisos o sin datos'),
    adminStatCard('Administradores', users ? adminFormatNumber(admins) : '—',
      users ? 'Con acceso al panel' : '—', 'is-amber'),
    adminStatCard('Nuevos (7 días)', users ? adminFormatNumber(newWeek) : '—',
      users ? 'Altas de la última semana' : '—', 'is-green'),
    adminStatCard('Con bando', users ? adminFormatNumber(withFaction) : '—',
      users ? 'Eligieron facción' : '—', 'is-blue'),
    adminStatCard('Influencia total', totalInfluence == null ? '—' : adminFormatNumber(totalInfluence),
      totalInfluence == null ? 'Reglas/Functions sin desplegar' : 'Puntos acumulados', 'is-purple'),
    adminStatCard('Salas activas', activeRooms == null ? '—' : adminFormatNumber(activeRooms),
      activeRooms == null ? 'No se pudo consultar' : 'Jugando o esperando', 'is-red')
  ];

  if (pending != null) {
    cards.push(adminStatCard('Solicitudes pendientes', adminFormatNumber(pending),
      'Cambios de bando por revisar', pending > 0 ? 'is-red' : ''));
  }

  target.innerHTML = cards.join('');
}

function renderAdminHomeInfluence(influence) {
  const target = document.getElementById('admin-home-influence');
  if (!target) return;
  if (!influence) {
    target.innerHTML = '<div class="admin-empty">No se pudo leer la influencia ' +
      'global. ¿Ya desplegaste las reglas y Functions?</div>';
    return;
  }

  const factions = adminFactions();
  let sum = 0;
  factions.forEach(function (faction) {
    sum += Math.max(0, Number(influence[faction.key]) || 0);
  });
  const leading = influence.leading || null;

  target.innerHTML = factions.map(function (faction) {
    const value = Math.max(0, Number(influence[faction.key]) || 0);
    const share = sum ? Math.round((value / sum) * 100) : 0;
    return '<div class="admin-faction-bar" style="--faction-color:' + faction.color + '">' +
      '<div class="admin-faction-bar-head">' +
      '<span class="admin-faction-name"><span class="admin-faction-dot"></span>' +
      escapeHtmlAdmin(faction.label) + '</span>' +
      '<strong>' + adminFormatNumber(value) + '</strong>' +
      '</div>' +
      '<div class="admin-faction-track"><span style="width:' + share + '%"></span></div>' +
      '<div class="admin-faction-share">' + share + '% de la grieta' +
      (leading === faction.key ? ' · va ganando' : '') + '</div>' +
      '</div>';
  }).join('') +
    '<p class="admin-note admin-note-tight">La influencia se calcula con el ' +
    'mejor score de cada jugador. Cada juego pesa distinto; el total define ' +
    'hacia dónde apunta el futuro.</p>';
}

function renderAdminHomeRecent(users) {
  const target = document.getElementById('admin-home-recent');
  if (!target) return;
  if (!users || !users.length) {
    target.innerHTML = '<div class="admin-empty">Todavía no hay usuarios registrados.</div>';
    return;
  }
  const recent = users.slice().sort(function (a, b) {
    return (b.createdAt ? b.createdAt.getTime() : 0) - (a.createdAt ? a.createdAt.getTime() : 0);
  }).slice(0, 5);

  target.innerHTML = recent.map(function (user) {
    return '<button type="button" class="admin-recent-user" data-admin-user="' +
      escapeHtmlAdmin(user.id) + '">' +
      adminAvatar(user) +
      '<span class="admin-recent-id">' +
      '<strong>' + escapeHtmlAdmin(user.name || user.nickname || user.email || 'Sin nombre') + '</strong>' +
      '<span>' + (user.createdAt ? 'Se registró ' + adminRelativeTime(user.createdAt) : 'Sin fecha de alta') + '</span>' +
      '</span>' +
      factionBadgeAdmin(user.alignment) +
      '</button>';
  }).join('');
}

$(document).on('click', '[data-admin-nav]', function () {
  const target = $(this).data('admin-nav');
  if (target) $('#' + target).trigger('click');
});

$(document).on('click', '[data-admin-user]', function () {
  const uid = $(this).data('admin-user');
  if (!uid) return;
  adminPendingUserOpen = uid;
  $('#load-users').trigger('click');
});

$(function () {
  // Esperamos a que Firebase restaure la sesión: si leemos antes, las
  // reglas de Firestore pueden rechazar el resumen del home.
  let started = false;
  function startHome() {
    if (started) return;
    started = true;
    renderAdminHome();
  }
  try {
    if (firebase.auth) {
      firebase.auth().onAuthStateChanged(function (user) {
        if (user) startHome();
      });
      // Respaldo por si el listener no dispara (sesión ya restaurada).
      setTimeout(function () {
        if (!started && firebase.auth().currentUser) startHome();
      }, 900);
    } else {
      startHome();
    }
  } catch (e) {
    startHome();
  }
});



/* ==================================================
   USUARIOS — vista de tarjetas + editor
   ================================================== */

var adminUsersCache = [];
var adminUsersFilter = 'all';
var adminUsersQuery = '';
var adminPendingUserOpen = null;

function fetchUsers() {
  setPage('Usuarios', 'Altas, bandos, roles, créditos y accesos del sitio.');
  $('#content').html('<div class="admin-empty">Cargando usuarios…</div>');

  getUsers().get().then(function (querySnapshot) {
    const users = [];
    querySnapshot.forEach(function (doc) { users.push(adminNormalizeUser(doc)); });
    adminUsersCache = users;
    renderUsersView(users);
  }).catch(function (error) {
    console.error('Error fetching users:', error);
    $('#content').html('<div class="alert alert-danger">No se pudieron cargar ' +
      'los usuarios. Revisá los permisos de Firestore.</div>');
  });
}

function adminUserStats(users) {
  const now = Date.now();
  const week = 7 * 24 * 60 * 60 * 1000;
  return {
    total: users.length,
    admins: users.filter(function (u) { return u.isAdmin; }).length,
    withFaction: users.filter(function (u) { return !!u.alignment; }).length,
    newWeek: users.filter(function (u) {
      return u.createdAt && (now - u.createdAt.getTime()) <= week;
    }).length,
    credits: users.reduce(function (sum, u) { return sum + (Number(u.credits) || 0); }, 0)
  };
}

function renderUsersView(users) {
  const stats = adminUserStats(users);
  const content = $('#content');
  content.html(
    '<div class="admin-user-stats">' +
    '<div class="admin-stat-card"><span class="admin-stat-label">Usuarios</span>' +
    '<strong class="admin-stat-value">' + adminFormatNumber(stats.total) + '</strong>' +
    '<span class="admin-stat-hint">Registrados</span></div>' +
    '<div class="admin-stat-card is-amber"><span class="admin-stat-label">Admins</span>' +
    '<strong class="admin-stat-value">' + adminFormatNumber(stats.admins) + '</strong>' +
    '<span class="admin-stat-hint">Con acceso al panel</span></div>' +
    '<div class="admin-stat-card is-green"><span class="admin-stat-label">Nuevos 7d</span>' +
    '<strong class="admin-stat-value">' + adminFormatNumber(stats.newWeek) + '</strong>' +
    '<span class="admin-stat-hint">Altas recientes</span></div>' +
    '<div class="admin-stat-card is-blue"><span class="admin-stat-label">Con bando</span>' +
    '<strong class="admin-stat-value">' + adminFormatNumber(stats.withFaction) + '</strong>' +
    '<span class="admin-stat-hint">' + (stats.total ? Math.round(stats.withFaction / stats.total * 100) : 0) +
    '% del total</span></div>' +
    '<div class="admin-stat-card is-purple"><span class="admin-stat-label">Créditos</span>' +
    '<strong class="admin-stat-value">' + adminFormatNumber(stats.credits) + '</strong>' +
    '<span class="admin-stat-hint">En circulación</span></div>' +
    '</div>' +
    '<div class="admin-users-toolbar">' +
    '<div class="admin-search">' +
    '<input type="search" id="admin-user-search" placeholder="Buscar por nombre, apodo, email o UID…" value="' +
    escapeHtmlAdmin(adminUsersQuery) + '">' +
    '</div>' +
    '<div class="admin-chips" id="admin-user-filters">' +
    adminUserFilterChip('all', 'Todos', stats.total) +
    adminUserFilterChip('admin', 'Admins', stats.admins) +
    adminUserFilterChip('faction', 'Con bando', stats.withFaction) +
    adminUserFilterChip('new', 'Nuevos 7d', stats.newWeek) +
    '</div>' +
    '<button class="btn btn-sm btn-info" id="refresh-users">Actualizar</button>' +
    '</div>' +
    '<div id="admin-user-list" class="admin-user-list"></div>');
  renderAdminUserList();

  // Si veníamos de "Últimos registros", abrimos el editor cuando la lista
  // ya está cargada (evita la carrera con la lectura de Firestore).
  if (adminPendingUserOpen) {
    const uid = adminPendingUserOpen;
    adminPendingUserOpen = null;
    if (adminUsersCache.some(function (user) { return user.id === uid; })) {
      openUserEditor(uid);
    }
  }
}

function adminUserFilterChip(filter, label, count) {
  return '<button type="button" class="admin-chip' +
    (adminUsersFilter === filter ? ' is-on' : '') + '" data-user-filter="' + filter + '">' +
    escapeHtmlAdmin(label) + ' <span>' + adminFormatNumber(count) + '</span></button>';
}

function adminFilteredUsers() {
  const now = Date.now();
  const week = 7 * 24 * 60 * 60 * 1000;
  const query = adminFold(adminUsersQuery.trim());
  return adminUsersCache.filter(function (user) {
    if (adminUsersFilter === 'admin' && !user.isAdmin) return false;
    if (adminUsersFilter === 'faction' && !user.alignment) return false;
    if (adminUsersFilter === 'new' && !(user.createdAt && (now - user.createdAt.getTime()) <= week)) return false;
    if (!query) return true;
    const haystack = adminFold([user.name, user.nickname, user.email, user.city, user.id, user.alignment]
      .join(' '));
    return haystack.indexOf(query) !== -1;
  }).sort(function (a, b) {
    return (b.createdAt ? b.createdAt.getTime() : 0) - (a.createdAt ? a.createdAt.getTime() : 0);
  });
}

function renderAdminUserList() {
  const target = document.getElementById('admin-user-list');
  if (!target) return;
  const users = adminFilteredUsers();

  if (!users.length) {
    target.innerHTML = '<div class="admin-empty">No hay usuarios que coincidan ' +
      'con el filtro o la búsqueda.</div>';
    return;
  }

  target.innerHTML = users.map(function (user) {
    const displayName = user.name || user.nickname || 'Sin nombre';
    const subtitle = user.nickname && user.nickname !== displayName
      ? '@' + user.nickname
      : (user.email || 'Sin email');
    return '<article class="admin-user-row" data-uid="' + escapeHtmlAdmin(user.id) + '">' +
      '<div class="admin-user-main">' +
      adminAvatar(user) +
      '<div class="admin-user-id">' +
      '<strong>' + escapeHtmlAdmin(displayName) + '</strong>' +
      '<span>' + escapeHtmlAdmin(subtitle) + '</span>' +
      '</div>' +
      '</div>' +
      '<div class="admin-user-badges">' +
      factionBadgeAdmin(user.alignment) +
      (user.isAdmin ? '<span class="admin-role-pill is-admin">Admin</span>' : '') +
      (user.role && user.role !== 'user' && !user.isAdmin
        ? '<span class="admin-role-pill">' + escapeHtmlAdmin(user.role) + '</span>' : '') +
      '</div>' +
      '<div class="admin-user-facts">' +
      '<span>Créditos <strong>' + adminFormatNumber(user.credits) + '</strong></span>' +
      '<span>Ingreso <strong>' + (user.lastLogin ? adminRelativeTime(user.lastLogin) : 'nunca') + '</strong></span>' +
      '<span>Alta <strong>' + (user.createdAt ? formatDate(user.createdAt) : '—') + '</strong></span>' +
      '</div>' +
      '<div class="admin-user-actions">' +
      '<button class="btn btn-sm btn-outline-secondary edit-user" data-id="' +
      escapeHtmlAdmin(user.id) + '">Editar</button>' +
      '<button class="btn btn-sm ' + (user.isAdmin ? 'btn-outline-danger' : 'btn-outline-success') +
      ' toggle-admin" data-id="' + escapeHtmlAdmin(user.id) + '" data-admin="' +
      (user.isAdmin ? 'true' : 'false') + '">' +
      (user.isAdmin ? 'Quitar admin' : 'Dar admin') + '</button>' +
      '</div>' +
      '</article>';
  }).join('');
}

function openUserEditor(uid) {
  const user = adminUsersCache.filter(function (item) { return item.id === uid; })[0];
  if (!user) {
    alert('No encontré ese usuario. Actualizá la lista e intentá de nuevo.');
    return;
  }

  let modal = document.getElementById('admin-user-modal');
  if (!modal) {
    document.body.insertAdjacentHTML('beforeend',
      '<div class="admin-modal-backdrop" id="admin-user-modal" hidden>' +
      '<div class="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-user-modal-title">' +
      '<header class="admin-modal-head">' +
      '<div><span class="admin-eyebrow">Jugador</span>' +
      '<h3 id="admin-user-modal-title">Editar usuario</h3>' +
      '<p id="admin-user-modal-sub"></p></div>' +
      '<button type="button" class="admin-modal-close" data-close aria-label="Cerrar">×</button>' +
      '</header>' +
      '<form id="admin-user-form">' +
      '<div class="admin-form-grid">' +
      '<label>Nombre<input name="name" type="text" maxlength="80"></label>' +
      '<label>Apodo<input name="nickname" type="text" maxlength="40"></label>' +
      '<label>Ciudad<input name="city" type="text" maxlength="80"></label>' +
      '<label>Rol<select name="role">' +
      '<option value="user">Jugador</option>' +
      '<option value="mod">Moderador</option>' +
      '<option value="admin">Admin</option>' +
      '</select></label>' +
      '<label>Créditos<input name="credits" type="number" step="1" min="0"></label>' +
      '<label class="admin-check"><input name="isAdmin" type="checkbox"> Administrador</label>' +
      '</div>' +
      '<p class="admin-modal-note" id="admin-user-self-note" hidden>' +
      'No podés quitarte el rol de administrador a vos mismo desde acá.</p>' +
      '<footer class="admin-modal-actions">' +
      '<button type="button" class="btn btn-sm btn-secondary" data-close>Cancelar</button>' +
      '<button type="submit" class="btn btn-sm btn-primary">Guardar cambios</button>' +
      '</footer>' +
      '</form>' +
      '</div>' +
      '</div>');
    modal = document.getElementById('admin-user-modal');
  }

  const form = modal.querySelector('#admin-user-form');
  form.dataset.uid = user.id;
  form.querySelector('[name="name"]').value = user.name || '';
  form.querySelector('[name="nickname"]').value = user.nickname || '';
  form.querySelector('[name="city"]').value = user.city || '';
  form.querySelector('[name="role"]').value = user.role || 'user';
  form.querySelector('[name="credits"]').value = user.credits || 0;
  form.querySelector('[name="isAdmin"]').checked = !!user.isAdmin;

  const currentUser = firebase.auth().currentUser;
  const isSelf = !!(currentUser && currentUser.uid === user.id);
  form.querySelector('[name="role"]').disabled = isSelf;
  form.querySelector('[name="isAdmin"]').disabled = isSelf;
  modal.querySelector('#admin-user-self-note').hidden = !isSelf;
  modal.querySelector('#admin-user-modal-sub').textContent =
    (user.email || 'Sin email') + ' · ' + user.id;

  modal.hidden = false;
  document.body.classList.add('admin-modal-open');
  setTimeout(function () {
    const first = form.querySelector('[name="name"]');
    if (first) first.focus();
  }, 20);
}

function closeUserEditor() {
  const modal = document.getElementById('admin-user-modal');
  if (!modal) return;
  modal.hidden = true;
  document.body.classList.remove('admin-modal-open');
}

function saveUserEditor(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const uid = form.dataset.uid;
  if (!uid) return;

  const currentUser = firebase.auth().currentUser;
  const isSelf = !!(currentUser && currentUser.uid === uid);
  const payload = {
    name: form.querySelector('[name="name"]').value.trim(),
    nickname: form.querySelector('[name="nickname"]').value.trim(),
    city: form.querySelector('[name="city"]').value.trim(),
    credits: Math.max(0, Number(form.querySelector('[name="credits"]').value) || 0)
  };
  if (!isSelf) {
    payload.role = form.querySelector('[name="role"]').value || 'user';
    payload.isAdmin = form.querySelector('[name="isAdmin"]').checked === true;
  }

  firebase.firestore().collection('users').doc(uid).update(payload)
    .then(function () {
      closeUserEditor();
      fetchUsers();
    })
    .catch(function (error) {
      console.error('Error saving user:', error);
      alert((error && error.message) || 'No se pudo guardar el usuario.');
    });
}

function toggleUserAdmin(uid) {
  const user = adminUsersCache.filter(function (item) { return item.id === uid; })[0];
  if (!user) return;
  const currentUser = firebase.auth().currentUser;
  if (currentUser && currentUser.uid === uid) {
    alert('No podés cambiarte el rol de administrador a vos mismo.');
    return;
  }
  const grant = !user.isAdmin;
  if (!confirm(grant ? '¿Dar acceso de administrador a este usuario?' :
    '¿Quitar el acceso de administrador a este usuario?')) return;

  firebase.firestore().collection('users').doc(uid).update({ isAdmin: grant })
    .then(function () { fetchUsers(); })
    .catch(function (error) {
      console.error('Error updating admin role:', error);
      alert((error && error.message) || 'No se pudo actualizar el rol.');
    });
}

$(document).on('input', '#admin-user-search', function () {
  adminUsersQuery = this.value || '';
  renderAdminUserList();
});

$(document).on('click', '#admin-user-filters .admin-chip', function () {
  adminUsersFilter = $(this).data('user-filter') || 'all';
  $('#admin-user-filters .admin-chip').removeClass('is-on');
  $(this).addClass('is-on');
  renderAdminUserList();
});

$(document).on('click', '#refresh-users', function () { fetchUsers(); });
$(document).on('click', '.edit-user', function () { openUserEditor($(this).data('id')); });
$(document).on('click', '.toggle-admin', function () { toggleUserAdmin($(this).data('id')); });
$(document).on('submit', '#admin-user-form', saveUserEditor);
$(document).on('click', '#admin-user-modal [data-close]', closeUserEditor);
$(document).on('click', '#admin-user-modal', function (event) {
  if (event.target === this) closeUserEditor();
});
$(document).on('keydown', function (event) {
  if (event.key === 'Escape') closeUserEditor();
});


// Function to fetch faction change requests (admin queue)
function escapeHtmlAdmin(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fetchFactionRequests(filter) {
  setPage('Facciones', 'Solicitudes de cambio de bando pendientes y resueltas.');
  const collection = firebase.firestore().collection('factionChangeRequests');
  const query = filter === 'all' ? collection.get() :
    collection.where('status', '==', 'pending').get();

  $('#content').append(
    '<div class="admin-toolbar">' +
    '<button class="btn btn-sm ' + (filter === 'all' ? 'btn-secondary' : 'btn-info') +
    '" id="faction-filter-pending">Pendientes</button> ' +
    '<button class="btn btn-sm ' + (filter === 'all' ? 'btn-info' : 'btn-secondary') +
    '" id="faction-filter-all">Todas</button>' +
    '</div>');

  query.then((querySnapshot) => {
    const rows = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      let createdAt = '';
      if (data.createdAt && data.createdAt.toDate) {
        createdAt = formatDate(data.createdAt.toDate());
      }
      const pending = data.status === 'pending';
      const actions = pending ?
        '<button class="btn btn-sm btn-success approve-faction" data-id="' + doc.id +
        '">Aprobar</button> ' +
        '<button class="btn btn-sm btn-danger reject-faction" data-id="' + doc.id +
        '">Rechazar</button>' :
        '<span class="text-muted">Resuelta</span>';
      rows.push({
        id: doc.id,
        createdAt: createdAt,
        displayName: escapeHtmlAdmin(data.displayName || ''),
        uid: escapeHtmlAdmin(data.uid || ''),
        from: escapeHtmlAdmin(data.from || ''),
        to: escapeHtmlAdmin(data.to || ''),
        reason: escapeHtmlAdmin(data.reason || ''),
        status: escapeHtmlAdmin(data.status || ''),
        adminNote: escapeHtmlAdmin(data.adminNote || ''),
        actions: actions
      });
    });
    rows.sort(function (a, b) {
      return String(a.createdAt).localeCompare(String(b.createdAt));
    });
    displayData(rows, 'factionRequests');
  }).catch((error) => {
    console.log('Error fetching faction requests:', error);
    $('#content').append(
      '<div class="alert alert-danger">No se pudieron cargar las solicitudes.</div>');
  });
}

function resolveFactionRequest(requestId, decision, adminNote) {
  const callable = firebase.functions().httpsCallable('resolveFactionChange');
  callable({
    requestId: requestId,
    decision: decision,
    adminNote: adminNote || ''
  }).then((result) => {
    const data = result.data || {};
    alert(decision === 'approved' ?
      'Cambio aprobado. Nuevo bando: ' + (data.alignment || '') :
      'Solicitud rechazada.');
    $('#content').empty();
    fetchFactionRequests('pending');
  }).catch((error) => {
    console.error('Error resolving faction change:', error);
    alert((error && error.message) || 'No se pudo resolver la solicitud.');
  });
}

$(document).on('click', '#faction-filter-pending', function () {
  $('#content').empty();
  fetchFactionRequests('pending');
});

$(document).on('click', '#faction-filter-all', function () {
  $('#content').empty();
  fetchFactionRequests('all');
});


// Function to fetch notifications from Firestore
function fetchNotifications() {
  setPage('Notificaciones', 'Historial de avisos enviados a los jugadores.');

  getNotifications().get().then((querySnapshot) => {
    const notificationsData = [];

    querySnapshot.forEach((doc) => {
      const notificationData = doc.data();
      // Check the type of the timestamp and convert accordingly
      let timestamp;
      if (notificationData.timestamp instanceof firebase.firestore.Timestamp) {
        timestamp = notificationData.timestamp.toDate();
      } else if (typeof notificationData.timestamp === 'string') {
        timestamp = new Date(notificationData.timestamp);
      } else {
        timestamp = '';
      }

      notificationsData.push({
        id: doc.id,
        reference: notificationData.reference || '',
        topic: notificationData.topic || '',
        timestamp: formatDate(timestamp) || '',
        data: '<pre><code>' + JSON.stringify(notificationData.data, null, 2) + '</code></pre>' || '',
      });
    });

    displayData(notificationsData, 'notifications');
  }).catch((error) => {
    console.log('Error fetching notifications:', error);
  });
}

// Function to fetch payments from Firestore
function fetchPayments() {
  setPage('Cashflow', 'Movimientos de créditos y pagos registrados.');

  getPayments().get().then((querySnapshot) => {
    const paymentsData = [];

    querySnapshot.forEach((doc) => {
      const paymentData = doc.data();
      paymentsData.push({
        user: paymentData.user,
        type: paymentData.type,
        transaction: paymentData.transaction,
        recieved: paymentData.received,
        credits: paymentData.credits,
        timestamp: formatDate(paymentData.timestamp.toDate()) || '',
        data: '<pre><code>' + JSON.stringify(paymentData, null, 2) + '</code></pre>' || '',
        // Add other payment data fields here...
      });
    });

    displayData(paymentsData, 'payments');
  }).catch((error) => {
    console.log('Error fetching payments:', error);
  });
}

// Function to fetch payments from MercadoPago API
function fetchMercadoPagoPayments() {
  setPage('Pagos MercadoPago', 'Pagos recibidos desde la API de MercadoPago.');
  // Call the Cloud Function
  const getPayments = firebase.functions().httpsCallable('getPayments');
  getPayments().then((result) => {
    const mercadoPagoPaymentsData = [];
    
    result.data.results.forEach((payment) => {
      mercadoPagoPaymentsData.push({
        id: payment.id,
        external_reference: payment.external_reference,
        date_created: formatDate(new Date(payment.date_created)),
        status: payment.status,
        description: payment.description,
        transaction_amount: payment.transaction_amount,
        payer: payment.payer.email,
        data:  '<pre><code>' + JSON.stringify(payment, null, 2) + '</code></pre>',
      });
    });

    displayData(mercadoPagoPaymentsData, 'mercadopagoPayments');
  }).catch((error) => {
    console.log('Error fetching payments:', error);
  });
}

function fetchMercadoPagoSubscriptions() {
  setPage('Suscripciones MercadoPago',
    'Suscripciones y cobros recurrentes de mecenas.');
  const functionRef = firebase.functions().httpsCallable('getSubscriptions');
  functionRef()
    .then((result) => {
      const subscriptionsData = result.data.results.map((subscription) => ({
        id: subscription.id,
        reason: subscription.reason,
        external_reference: subscription.external_reference,
        frequency: subscription.auto_recurring.frequency,
        frequency_type: subscription.auto_recurring.frequency_type,
        start_date: formatDate(new Date(subscription.auto_recurring.start_date)),
        end_date: formatDate(new Date(subscription.auto_recurring.end_date)),
        currency_id: subscription.auto_recurring.currency_id,
        transaction_amount: subscription.auto_recurring.transaction_amount,
        next_payment_date: formatDate(new Date(subscription.next_payment_date)),
        date_created: formatDate(new Date(subscription.date_created)),
        status: subscription.status,
        data: '<pre><code>' + JSON.stringify(subscription, null, 2) + '</code></pre>',
        // Add other subscription data fields here...
      }));

      displayData(subscriptionsData, 'mercadopagoSubscriptions');
    })
    .catch((error) => {
      console.log('Error fetching subscriptions:', error);
    });
}


function displayData(data, dataType) {
  // Check if a DataTable already exists and destroy it
  if ($.fn.DataTable.isDataTable('#data-table')) {
    $('#data-table').DataTable().destroy();
  }

  // Remove the old table from the DOM
  $('#data-table').remove();

  // Create a new table in the DOM
  $('#content').append('<table id="data-table" class="table table-striped table-bordered" style="width:100%"><thead id="table-head"></thead><tbody id="table-body"></tbody></table>');

  // Define the table columns for different data types
  let columns = [];
  if (dataType === 'notifications') {
    columns = [
      { title: 'Fecha', data: 'timestamp' },
      { title: 'Referencia', data: 'reference' },
      { title: 'Notification ID', data: 'id' },
      { title: 'Topic', data: 'topic' },
      { title: 'Data', data: 'data' },
    ];
  } else if (dataType === 'payments') {
    columns = [
      { title: 'Fecha', data: 'timestamp' },
      { title: 'Usario', data: 'user' },
      { title: 'Tipo', data: 'type' },
      { title: 'Monto', data: 'transaction' },
      { title: 'Ingreso', data: 'recieved' },
      { title: 'Creditos', data: 'credits' },
      { title: 'Data', data: 'data' },
    ];
  } else if (dataType === 'mercadopagoPayments') {
    columns = [
      { title: 'Fecha', data: 'date_created' },
      { title: 'UserID', data: 'external_reference' },
      { title: 'ID de pago', data: 'id' },
      { title: 'Estado', data: 'status' },
      { title: 'Descripción', data: 'description' },
      { title: 'Monto', data: 'transaction_amount' },
      { title: 'Pagador', data: 'payer' },
      { title: 'Data', data: 'data' },
    ];
  } else if (dataType === 'factionRequests') {
    columns = [
      { title: 'Creado', data: 'createdAt' },
      { title: 'Jugador', data: 'displayName' },
      { title: 'UID', data: 'uid' },
      { title: 'Desde', data: 'from' },
      { title: 'Hacia', data: 'to' },
      { title: 'Motivo', data: 'reason' },
      { title: 'Estado', data: 'status' },
      { title: 'Nota admin', data: 'adminNote' },
      { title: 'Acciones', data: 'actions', orderable: false },
    ];
  } else if (dataType === 'mercadopagoSubscriptions') {
    columns = [
      { title: 'Creado', data: 'date_created' },
      { title: 'UserID', data: 'external_reference' },
      { title: 'Frec', data: 'frequency' },
      { title: 'Frec_Tipo', data: 'frequency_type' },
      { title: '$', data: 'currency_id' },
      { title: 'Monto', data: 'transaction_amount' },
      { title: 'Status', data: 'status' },
      { title: 'Prox Pago', data: 'next_payment_date' },
      { title: 'Inicio', data: 'start_date' },
      { title: 'Final', data: 'end_date' },
      { title: 'Razon', data: 'reason' },
      { title: 'Data', data: 'data' },
      // Add other column definitions here...
    ];
  }
  
  
  // Update the table headers
  let thead = $('#table-head');
  thead.empty();
  let row = $('<tr></tr>').css({"padding": "0px", "margin": "0px", "font-size": "14px"});
  for (let column of columns) {
    row.append($('<th></th>').text(column.title).css({"padding": "0px", "margin": "0px", "font-size": "12px"}));
  }
  thead.append(row);

  // Create the DataTable with the data and columns
  const table = $('#data-table').DataTable({
    data: data,
    responsive: true,
    columns: columns,
    order: [[0, 'desc']],
    paging: true,
    searching: true,
    pageLength: 25,
    language: {
      "decimal": ",",
      "emptyTable": "No hay información",
      "info": "Mostrando _START_ a _END_ de _TOTAL_ Entradas",
      "infoEmpty": "Mostrando 0 to 0 of 0 Entradas",
      "infoFiltered": "(Filtrado de _MAX_ total entradas)",
      "infoPostFix": "",
      "thousands": ".",
      "lengthMenu": "Mostrar _MENU_ Entradas",
      "loadingRecords": "Cargando...",
      "processing": "Procesando...",
      "search": "Buscar:",
      "zeroRecords": "Sin resultados encontrados",
      "paginate": {
        "first": "Primero",
        "last": "Ultimo",
        "next": "Siguiente",
        "previous": "Anterior"
      }
    },
    createdRow: function(row, data, dataIndex) {
      $(row).css({"padding": "0px", "margin": "0px"});
    },
    columnDefs: [{
      targets: "_all", // Target all columns
      createdCell: function(td, cellData, rowData, row, col) {
        $(td).css({"padding": "0px", "margin": "0px", "font-size": "12px"}); // Add styles to cells
      }
    }]
  });
  
  // NOTA: los handlers de la tabla de usuarios se reemplazaron por los de
  // la vista de tarjetas (openUserEditor / toggleUserAdmin).
  // if (dataType === "users") {
  //   $("#data-table").on("click", ".toggle-admin", function(e) { ... });
  //   $("#data-table").on("click", ".edit-user", function(e) { ... });
  // }

  if (dataType === "factionRequests") {
    $("#data-table").on("click", ".approve-faction", function(e) {
      e.preventDefault();
      const requestId = $(this).data("id");
      const note = prompt("Nota para el jugador (opcional)", "");
      if (note === null) return;
      if (!confirm("¿Aprobar el cambio de bando?")) return;
      resolveFactionRequest(requestId, "approved", note);
    });
    $("#data-table").on("click", ".reject-faction", function(e) {
      e.preventDefault();
      const requestId = $(this).data("id");
      const note = prompt("Motivo del rechazo (opcional)", "");
      if (note === null) return;
      if (!confirm("¿Rechazar la solicitud?")) return;
      resolveFactionRequest(requestId, "rejected", note);
    });
  }

}

function formatDate(date) {
  var day = date.getDate();
  var monthIndex = date.getMonth() + 1;
  var year = date.getFullYear();
  var hours = date.getHours();
  var minutes = date.getMinutes();
  
  day = day < 10 ? '0' + day : day;
  monthIndex = monthIndex < 10 ? '0' + monthIndex : monthIndex;
  hours = hours < 10 ? '0' + hours : hours;
  minutes = minutes < 10 ? '0' + minutes : minutes;

  return year + '/' + monthIndex + '/' + day + ' ' + hours + ':' + minutes;
}

/* ==================================================
   INFLUENCIA — línea temporal global
   ================================================== */

function adminFactions() {
  var catalog = window.LaGrietaGameCatalog;
  if (catalog && catalog.FACTIONS) {
    return ['peronia', 'chetoslovakia', 'franjaDegrassa'].map(function (key) {
      return catalog.FACTIONS[key];
    });
  }
  return [
    { key: 'peronia', label: 'Peronia', color: '#c23b22' },
    { key: 'chetoslovakia', label: 'Chetoslovaquia', color: '#2f6fed' },
    { key: 'franjaDegrassa', label: 'Franja Degrassa', color: '#c9a227' }
  ];
}

function adminGames() {
  var catalog = window.LaGrietaGameCatalog;
  if (catalog && catalog.GAMES) return catalog.GAMES;
  return [
    { id: 'intro', title: 'CheMario' },
    { id: 'fps', title: 'FPS: Conurbano Cósmico' }
  ];
}

function adminFormatNumber(value) {
  var n = Number(value) || 0;
  try {
    return n.toLocaleString('es-AR');
  } catch (e) {
    return String(Math.round(n));
  }
}

function adminFormatDate(value) {
  if (!value) return '';
  var date = value;
  if (value.toDate) date = value.toDate();
  if (!(date instanceof Date)) return '';
  return formatDate(date);
}

function fetchInfluence() {
  setPage('Influencia', 'Estado de la grieta y aporte de cada juego.');
  var container = $('#content');
  container.html('<div class="admin-empty">Cargando influencia...</div>');

  firebase.firestore().collection('influence').doc('current').get()
    .then(function (doc) {
      var data = doc.exists ? doc.data() : {};
      var factions = adminFactions();
      var games = adminGames();
      var totals = {};
      var sum = 0;
      factions.forEach(function (faction) {
        totals[faction.key] = Math.max(0, Number(data[faction.key]) || 0);
        sum += totals[faction.key];
      });

      var leading = data.leading || null;
      var cards = factions.map(function (faction) {
        var value = totals[faction.key];
        var share = sum ? Math.round((value / sum) * 100) : 0;
        return '<div class="admin-faction-card" style="--faction-color:' +
          faction.color + '">' +
          '<div class="admin-faction-name"><span class="admin-faction-dot"></span>' +
          escapeHtmlAdmin(faction.label) + '</div>' +
          '<div class="admin-faction-value">' + adminFormatNumber(value) + '</div>' +
          '<div class="admin-faction-share">' + share + '% de la grieta</div>' +
          (leading === faction.key ?
            '<span class="admin-faction-leading">Va ganando</span>' : '') +
          '</div>';
      }).join('');

      var gameRows = games.map(function (game) {
        var perGame = (data.games && data.games[game.id]) || {};
        return '<div class="admin-game-row">' +
          '<span class="admin-game-name">' + escapeHtmlAdmin(game.title) +
          '</span>' +
          factions.map(function (faction) {
            return '<span class="admin-game-value is-' + faction.key + '">' +
              adminFormatNumber(perGame[faction.key]) + '</span>';
          }).join('') +
          '</div>';
      }).join('');

      var updated = adminFormatDate(data.updatedAt);
      container.html(
        '<p class="admin-note">La influencia se calcula con el mejor score ' +
        'de cada jugador. Cada juego tiene su propio peso; el total define ' +
        'hacia dónde apunta el futuro.' +
        (updated ? ' Última actualización: ' + escapeHtmlAdmin(updated) + '.' : '') +
        '</p>' +
        '<div class="admin-stat-grid">' + cards + '</div>' +
        '<div class="admin-panel">' +
        '<h3>Aporte por juego</h3>' +
        '<div class="admin-game-row">' +
        '<span class="admin-game-name">Juego</span>' +
        factions.map(function (faction) {
          return '<span class="admin-game-value is-' + faction.key + '">' +
            escapeHtmlAdmin(faction.label) + '</span>';
        }).join('') +
        '</div>' + gameRows +
        '</div>' +
        '<div class="admin-panel" id="admin-top-players">' +
        '<h3>Mejores jugadores</h3>' +
        '<div class="admin-empty">Cargando ranking...</div>' +
        '</div>');

      loadTopPlayers(games, factions);
    })
    .catch(function (error) {
      console.error('Error fetching influence:', error);
      container.html('<div class="alert alert-danger">No se pudo leer la ' +
        'influencia global. ¿Ya desplegaste las reglas y Functions?</div>');
    });
}

function loadTopPlayers(games, factions) {
  var target = document.getElementById('admin-top-players');
  if (!target) return;
  var jobs = games.map(function (game) {
    var collection = game.id === 'intro' ?
      firebase.firestore().collection('game').doc('intro')
        .collection('scores') :
      firebase.firestore().collection('gameScores').doc(game.id)
        .collection('scores');
    return collection.orderBy('bestScore', 'desc').limit(5).get()
      .then(function (snapshot) {
        var rows = [];
        snapshot.forEach(function (doc) {
          var data = doc.data() || {};
          var influence = data.influenceFromBest;
          if (influence && typeof influence === 'object') {
            influence = influence[data.alignment] || 0;
          }
          rows.push({
            uid: doc.id,
            name: data.name || '',
            alignment: data.alignment || '',
            bestScore: Number(data.bestScore) || 0,
            influence: Number(influence) || 0
          });
        });
        return { game: game, rows: rows };
      })
      .catch(function (error) {
        console.warn('No se pudo leer el ranking de ' + game.id + ':', error);
        return { game: game, rows: [] };
      });
  });

  Promise.all(jobs).then(function (results) {
    var blocks = results.map(function (result) {
      var body;
      if (!result.rows.length) {
        body = '<div class="admin-empty">Sin partidas registradas.</div>';
      } else {
        body = result.rows.map(function (row, index) {
          var faction = null;
          factions.forEach(function (item) {
            if (item.key === row.alignment) faction = item;
          });
          return '<div class="admin-game-row">' +
            '<span class="admin-game-name">' + (index + 1) + '. ' +
            escapeHtmlAdmin(row.name || row.uid) + '</span>' +
            '<span class="admin-game-value">' +
            (faction ? escapeHtmlAdmin(faction.label) : '—') + '</span>' +
            '<span class="admin-game-value">' +
            adminFormatNumber(row.bestScore) + '</span>' +
            '<span class="admin-game-value">+' +
            adminFormatNumber(row.influence) + '</span>' +
            '</div>';
        }).join('');
      }
      return '<div class="admin-panel"><h3>' +
        escapeHtmlAdmin(result.game.title) + '</h3>' + body + '</div>';
    }).join('');
    target.innerHTML = '<h3>Mejores jugadores</h3>' + blocks;
  });
}

/* ==================================================
   MUNDO — estado del mundo LaGrieta
   ================================================== */

function fetchWorldState() {
  setPage('Mundo', 'Estado del mundo: influencia, cuadrantes y purga legacy.');
  var container = $('#content');
  container.html('<div class="admin-empty">Cargando estado del mundo...</div>');

  var jobs = [
    firebase.firestore().collection('influence').doc('current').get(),
    firebase.firestore().collection('quadrants').get(),
    firebase.firestore().collection('gameScores').doc('intro').collection('totals').doc('current').get(),
    firebase.firestore().collection('gameScores').doc('fps').collection('totals').doc('current').get()
  ];

  Promise.all(jobs).then(function (results) {
    var influenceDoc = results[0];
    var quadrantsSnap = results[1];
    var introTotals = results[2].exists ? results[2].data() : {};
    var fpsTotals = results[3].exists ? results[3].data() : {};

    var influence = influenceDoc.exists ? influenceDoc.data() : {};
    var factions = adminFactions();

    // Sectores con mayoría y tiles controlados por facción. El tile es la
    // unidad real de control: un sector mixto no suma a nadie hasta que una
    // facción pasa los 8 tiles.
    var controlCounts = {};
    var tileCounts = {};
    factions.forEach(function (f) {
      controlCounts[f.key] = 0;
      tileCounts[f.key] = 0;
    });
    var totalQuadrants = 0;
    var totalTiles = 0;
    var contestedSectors = 0;
    quadrantsSnap.forEach(function (doc) {
      var d = doc.data() || {};
      var control = d.control || {};
      var owner = control.faction || null;
      if (owner && controlCounts[owner] !== undefined) {
        controlCounts[owner]++;
      }
      if (control.contested === true) contestedSectors++;
      var tiles = d.tiles;
      if (Array.isArray(tiles)) {
        tiles.forEach(function (tile) {
          if (tile && tile.f) {
            totalTiles++;
            if (tileCounts[tile.f] !== undefined) {
              tileCounts[tile.f]++;
            }
          }
        });
      }
      totalQuadrants++;
    });

    // Influencia por facción (cards)
    var influenceCards = factions.map(function (faction) {
      var value = Math.max(0, Number(influence[faction.key]) || 0);
      var sum = factions.reduce(function (s, f) {
        return s + Math.max(0, Number(influence[f.key]) || 0);
      }, 0);
      var share = sum ? Math.round((value / sum) * 100) : 0;
      return '<div class="admin-faction-card" style="--faction-color:' +
        faction.color + '">' +
        '<div class="admin-faction-name"><span class="admin-faction-dot"></span>' +
        escapeHtmlAdmin(faction.label) + '</div>' +
        '<div class="admin-faction-value">' + adminFormatNumber(value) + '</div>' +
        '<div class="admin-faction-share">' + share + '% de la influencia</div>' +
        '</div>';
    }).join('');

    // Sectores con mayoría y tiles (cards)
    var quadrantCards = factions.map(function (faction) {
      return '<div class="admin-faction-card" style="--faction-color:' +
        faction.color + '">' +
        '<div class="admin-faction-name"><span class="admin-faction-dot"></span>' +
        escapeHtmlAdmin(faction.label) + '</div>' +
        '<div class="admin-faction-value">' +
        adminFormatNumber(controlCounts[faction.key]) + '</div>' +
        '<div class="admin-faction-share">sectores con mayoría · ' +
        adminFormatNumber(tileCounts[faction.key]) + ' tiles</div>' +
        '</div>';
    }).join('');

    var games = adminGames();
    var gameRows = games.map(function (game) {
      var perGame = (influence.games && influence.games[game.id]) || {};
      return '<div class="admin-game-row">' +
        '<span class="admin-game-name">' + escapeHtmlAdmin(game.title) +
        '</span>' +
        factions.map(function (faction) {
          return '<span class="admin-game-value is-' + faction.key + '">' +
            adminFormatNumber(perGame[faction.key]) + '</span>';
        }).join('') +
        '</div>';
    }).join('');

    var legacyNote =
      '<div class="admin-panel">' +
      '<h3>Purga de datos legacy</h3>' +
      '<p class="admin-note">Elimina colecciones/documentos que ya no se ' +
      'usan en el código.</p>' +
      '<button type="button" class="btn btn-danger btn-sm" id="purge-legacy-btn">' +
      'Purgar legacy</button>' +
      '<span id="purge-legacy-status" class="admin-empty"></span>' +
      '</div>';

    container.html(
      '<div class="admin-panel"><h3>Influencia por facción</h3>' +
      '<div class="admin-stat-grid">' + influenceCards + '</div></div>' +
      '<div class="admin-panel"><h3>Aporte por juego</h3>' +
      '<div class="admin-game-row">' +
      '<span class="admin-game-name">Juego</span>' +
      factions.map(function (faction) {
        return '<span class="admin-game-value is-' + faction.key + '">' +
          escapeHtmlAdmin(faction.label) + '</span>';
      }).join('') +
      '</div>' + gameRows + '</div>' +
      '<div class="admin-panel"><h3>Control del mapa</h3>' +
      '<div class="admin-stat-grid">' + quadrantCards + '</div>' +
      '<div class="admin-game-row"><span class="admin-game-name">Sectores ' +
      'registrados</span><span class="admin-game-value">' +
      adminFormatNumber(totalQuadrants) + '</span></div>' +
      '<div class="admin-game-row"><span class="admin-game-name">Tiles ' +
      'controlados</span><span class="admin-game-value">' +
      adminFormatNumber(totalTiles) + '</span></div>' +
      '<div class="admin-game-row"><span class="admin-game-name">Sectores ' +
      'mixtos</span><span class="admin-game-value">' +
      adminFormatNumber(contestedSectors) + '</span></div></div>' +
      '<div class="admin-panel"><h3>Resumen</h3>' +
      '<div class="admin-game-row"><span class="admin-game-name">Influencia ' +
      'total</span><span class="admin-game-value">' +
      adminFormatNumber(Object.keys(influence).reduce(function (s, k) {
        return s + (typeof influence[k] === 'number' ? influence[k] : 0);
      }, 0)) + '</span></div>' +
      '<div class="admin-game-row"><span class="admin-game-name">CheMario ' +
      'total</span><span class="admin-game-value">' +
      adminFormatNumber(introTotals.totalInfluence || 0) + '</span></div>' +
      '<div class="admin-game-row"><span class="admin-game-name">FPS ' +
      'total</span><span class="admin-game-value">' +
      adminFormatNumber(fpsTotals.totalInfluence || 0) + '</span></div>' +
      '</div>' +
      '<div class="admin-panel" id="admin-top-players">' +
      '<h3>Mejores jugadores</h3>' +
      '<div class="admin-empty">Cargando ranking...</div>' +
      '</div>' +
      legacyNote);

    loadTopPlayers(games, factions);

    var btn = document.getElementById('purge-legacy-btn');
    if (btn) {
      btn.addEventListener('click', function () {
        if (!confirm('¿Purgar datos legacy? Esta acción no se puede deshacer.')) return;
        var status = document.getElementById('purge-legacy-status');
        if (status) status.textContent = 'Purgando...';
        var fn = firebase.functions().httpsCallable('adminPurgeLegacy');
        fn({ action: 'legacy-faction-scores' }).then(function (res) {
          if (status) status.textContent = 'Listo: ' + (res.data.deleted || []).join(', ');
        }).catch(function (err) {
          console.error(err);
          if (status) status.textContent = 'Error: ' + (err.message || err);
        });
      });
    }
  }).catch(function (error) {
    console.error('Error fetching world state:', error);
    container.html('<div class="alert alert-danger">No se pudo leer el estado ' +
      'del mundo.</div>');
  });
}

/* ==================================================
   SALAS — FPS / online (RTDB)
   ================================================== */

function fetchRooms() {
  setPage('Salas', 'Salas online activas y limpieza del servidor.');
  var container = $('#content');
  container.html(
    '<div class="admin-toolbar">' +
    '<button class="btn btn-sm btn-info" id="admin-rooms-refresh">Actualizar</button>' +
    '<span class="admin-toolbar-spacer"></span>' +
    '<label class="admin-toolbar-label" for="admin-stale-minutes">' +
    'Antigüedad mínima (min)</label>' +
    '<input type="number" id="admin-stale-minutes" class="form-control form-control-sm" ' +
    'min="1" max="1440" value="30" style="width:90px;">' +
    '<button class="btn btn-sm btn-danger" id="admin-rooms-cleanup">' +
    'Limpiar salas viejas</button>' +
    '</div>' +
    '<div id="admin-rooms-list"><div class="admin-empty">Cargando salas...</div></div>');

  loadRooms();
}

function loadRooms() {
  var list = document.getElementById('admin-rooms-list');
  if (!list) return;
  list.innerHTML = '<div class="admin-empty">Cargando salas...</div>';
  firebase.functions().httpsCallable('adminRooms')({ action: 'list' })
    .then(function (result) {
      renderRooms((result.data && result.data.rooms) || []);
    })
    .catch(function (error) {
      console.error('Error listing rooms:', error);
      list.innerHTML = '<div class="alert alert-danger">No se pudieron leer ' +
        'las salas. Verificá que la Function adminRooms esté desplegada.</div>';
    });
}

function roomStatusLabel(status) {
  if (status === 'playing') return 'Jugando';
  if (status === 'waiting') return 'Esperando';
  if (status === 'ended') return 'Terminada';
  if (!status || status === 'unknown') return 'Sin estado';
  return status;
}

function renderRooms(rooms) {
  var list = document.getElementById('admin-rooms-list');
  if (!list) return;
  if (!rooms.length) {
    list.innerHTML = '<div class="admin-empty">No hay salas online. ' +
      'El servidor está limpio.</div>';
    return;
  }

  var cards = rooms.map(function (room) {
    var stale = room.status === 'ended' ||
      room.ageMinutes == null || room.ageMinutes > 60;
    var players = (room.players || []).map(function (player) {
      return '<span class="admin-room-player">' +
        escapeHtmlAdmin(player.name || player.uid) + '</span>';
    }).join('') || '<span class="admin-room-player">sin jugadores</span>';
    var age = room.ageMinutes == null ? 'sin datos' : room.ageMinutes + ' min';
    return '<div class="admin-room-card' + (stale ? ' is-stale' : '') + '">' +
      '<div class="admin-room-head">' +
      '<span class="admin-room-code">' +
      escapeHtmlAdmin(room.code || room.roomId) + '</span>' +
      '<span class="admin-room-status' + (room.status === 'ended' ?
        ' is-ended' : '') + '">' + escapeHtmlAdmin(roomStatusLabel(room.status)) +
      '</span>' +
      '</div>' +
      '<div class="admin-room-meta">' +
      '<span>Nivel: <strong>' + escapeHtmlAdmin(room.levelId || '—') +
      '</strong></span>' +
      '<span>Modo: <strong>' + escapeHtmlAdmin(room.mode || '—') +
      '</strong></span>' +
      '<span>Jugadores: <strong>' + (room.playerCount || 0) + '/' +
      (room.maxPlayers || '?') + '</strong></span>' +
      '<span>Actividad: <strong>' + escapeHtmlAdmin(age) + '</strong></span>' +
      '<span>Host: <strong>' + escapeHtmlAdmin(room.host || '—') +
      '</strong></span>' +
      '<span>ID: <strong>' + escapeHtmlAdmin(room.roomId) + '</strong></span>' +
      '</div>' +
      '<div class="admin-room-players">' + players + '</div>' +
      '<div class="admin-room-actions">' +
      '<button class="btn btn-sm btn-outline-danger admin-room-delete" ' +
      'data-room-id="' + escapeHtmlAdmin(room.roomId) + '">Eliminar sala</button>' +
      '</div>' +
      '</div>';
  }).join('');

  list.innerHTML = '<p class="admin-note">' + rooms.length +
    ' sala(s) en RTDB. Las marcadas en rojo están terminadas o sin ' +
    'actividad reciente.</p><div class="admin-room-grid">' + cards + '</div>';
}

function deleteRoom(roomId) {
  if (!roomId) return;
  if (!confirm('¿Eliminar la sala ' + roomId + '? Esta acción no se puede deshacer.')) {
    return;
  }
  firebase.functions().httpsCallable('adminRooms')({
    action: 'delete',
    roomId: roomId
  }).then(function () {
    loadRooms();
  }).catch(function (error) {
    console.error('Error deleting room:', error);
    alert((error && error.message) || 'No se pudo eliminar la sala.');
  });
}

function cleanupRooms() {
  var input = document.getElementById('admin-stale-minutes');
  var minutes = Math.max(1, Math.min(1440, Number(input && input.value) || 30));
  if (!confirm('¿Eliminar salas terminadas o sin actividad hace más de ' +
    minutes + ' minutos?')) {
    return;
  }
  firebase.functions().httpsCallable('adminRooms')({
    action: 'cleanup',
    staleMinutes: minutes
  }).then(function (result) {
    var deleted = (result.data && result.data.deleted) || [];
    var codes = (result.data && result.data.deletedCodes) || 0;
    alert(deleted.length || codes ?
      'Salas eliminadas: ' + deleted.length +
      (codes ? ' · códigos huérfanos: ' + codes : '') :
      'No había salas para limpiar.');
    loadRooms();
  }).catch(function (error) {
    console.error('Error cleaning rooms:', error);
    alert((error && error.message) || 'No se pudo limpiar el servidor.');
  });
}

$(document).on('click', '#admin-rooms-refresh', function () {
  loadRooms();
});

$(document).on('click', '#admin-rooms-cleanup', function () {
  cleanupRooms();
});

$(document).on('click', '.admin-room-delete', function () {
  deleteRoom($(this).data('room-id'));
});

// NOTA: los handlers viejos de la tabla de usuarios quedaron sin uso al
// pasar a la vista de tarjetas. Se dejan comentados como referencia.
// $(document).on('click', '#refresh-users', function() { fetchUsers(); });
// $(document).on('click', '#show-all-users', function() { fetchUsers(); });
// $(document).on('click', '#filter-admins', function() {
//   firebase.firestore().collection('users').where('isAdmin', '==', true).get()
//     .then(function (qs) { /* ...tabla vieja de usuarios... */ });
// });
