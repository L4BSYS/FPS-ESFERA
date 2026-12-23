// users-admin.js — Usuarios de Firebase Authentication y perfiles de
// Firestore combinados por UID. Usa la Cloud Function adminData (Admin SDK)
// para listar, editar y eliminar cuentas y abrir su documento de Firestore.

(function () {
  'use strict';

  var PAGE_STEP = 100;

  var UA = {
    loaded: false,
    loading: false,
    users: [],
    search: '',
    filter: 'all',
    visible: PAGE_STEP,
    status: '',
    generatedAt: null,
    truncated: false,
    modalUid: null,
    requestSeq: 0
  };

  function q(id) {
    return document.getElementById(id);
  }

  function currentUid() {
    try {
      return (firebase.auth().currentUser && firebase.auth().currentUser.uid) || '';
    } catch (e) {
      return '';
    }
  }

  function findUser(uid) {
    for (var i = 0; i < UA.users.length; i++) {
      if (UA.users[i].uid === uid) return UA.users[i];
    }
    return null;
  }

  function userEmail(user) {
    return (user && user.auth && user.auth.email) ||
      (user && user.profile && user.profile.email) || '';
  }

  function userTitle(user) {
    if (!user) return '';
    return userEmail(user) ||
      (user.auth && user.auth.displayName) ||
      (user.profile && (user.profile.name || user.profile.nickname)) ||
      user.uid;
  }

  function userSortKey(user) {
    return (userEmail(user) || user.uid || '').toLowerCase();
  }

  function sortUsers(list) {
    return list.slice().sort(function (a, b) {
      return userSortKey(a).localeCompare(userSortKey(b)) ||
        String(a.uid).localeCompare(String(b.uid));
    });
  }

  function setStatus(text) {
    UA.status = text || '';
    var el = q('ua-status');
    if (el) el.textContent = UA.status;
  }

  function dateOrDash(value) {
    var formatted = adminFormatDate(value);
    return formatted || '—';
  }

  function relativeOrDash(value) {
    var date = adminToDate(value);
    return date ? adminRelativeTime(date) : '—';
  }

  function displayValue(value) {
    if (value == null || value === '') return '—';
    if (typeof value === 'object') return adminPrettyJson(value);
    return String(value);
  }

  function authBadge(user) {
    if (!user.auth) {
      return '<span class="aw-pill is-muted">Sin Auth</span>';
    }
    var parts = ['<span class="aw-pill">Auth</span>'];
    if (user.auth.disabled) parts.push('<span class="aw-pill is-danger">Deshabilitado</span>');
    if (user.auth.emailVerified) {
      parts.push('<span class="aw-pill is-map">Email verificado</span>');
    }
    return parts.join(' ');
  }

  function profileBadge(user) {
    if (!user.hasProfile) {
      return '<span class="aw-pill is-muted">Sin perfil</span>';
    }
    var parts = ['<span class="aw-pill is-map">Perfil</span>'];
    if (user.profile && user.profile.isAdmin) {
      parts.push('<span class="aw-pill is-capital">Admin</span>');
    }
    return parts.join(' ');
  }

  function userMatchesSearch(user, search) {
    if (!search) return true;
    var auth = user.auth || {};
    var profile = user.profile || {};
    var haystack = [
      user.uid,
      auth.email,
      auth.displayName,
      auth.phoneNumber,
      profile.email,
      profile.name,
      profile.nickname,
      profile.phone,
      profile.role
    ].join(' ').toLowerCase();
    return haystack.indexOf(search) !== -1;
  }

  function userMatchesFilter(user, filter) {
    if (filter === 'auth') return !!user.auth;
    if (filter === 'firestore') return !!user.hasProfile;
    if (filter === 'firestore-only') return !user.auth;
    if (filter === 'auth-only') return !!user.auth && !user.hasProfile;
    if (filter === 'admins') return !!(user.profile && user.profile.isAdmin);
    if (filter === 'disabled') return !!(user.auth && user.auth.disabled);
    return true;
  }

  function filteredUsers() {
    var search = UA.search.trim().toLowerCase();
    return UA.users.filter(function (user) {
      return userMatchesFilter(user, UA.filter) &&
        userMatchesSearch(user, search);
    });
  }

  function renderShell() {
    setPage('Usuarios', 'Cuentas de Firebase Authentication y perfiles de Firestore combinados por UID.');
    var content = $('#content');
    content.html(
      '<div class="admin-toolbar">' +
      '<button type="button" class="btn btn-sm btn-info" id="ua-refresh">Actualizar</button>' +
      '<input type="text" id="ua-search" class="form-control form-control-sm ua-search-input" ' +
      'placeholder="Buscar por email, nombre, teléfono o UID…" value="' +
      escapeHtmlAdmin(UA.search) + '">' +
      '<select id="ua-filter" class="form-control form-control-sm ua-filter-select">' +
      '<option value="all">Todos los usuarios</option>' +
      '<option value="auth">Con cuenta de Authentication</option>' +
      '<option value="auth-only">Sólo Authentication (sin perfil)</option>' +
      '<option value="firestore">Con perfil de Firestore</option>' +
      '<option value="firestore-only">Sólo Firestore (sin Authentication)</option>' +
      '<option value="admins">Administradores</option>' +
      '<option value="disabled">Deshabilitados en Authentication</option>' +
      '</select>' +
      '<span class="admin-toolbar-spacer"></span>' +
      '<span id="ua-status" class="admin-toolbar-label">' +
      escapeHtmlAdmin(UA.status) + '</span>' +
      '</div>' +
      '<div id="ua-stats"></div>' +
      '<div id="ua-body"><div class="admin-empty">Cargando usuarios…</div></div>'
    );
    var filterEl = q('ua-filter');
    if (filterEl) filterEl.value = UA.filter;
  }

  function renderStats() {
    var stats = q('ua-stats');
    if (!stats) return;
    var authCount = 0;
    var profileCount = 0;
    var adminCount = 0;
    var disabledCount = 0;
    var onlyFirestore = 0;
    UA.users.forEach(function (user) {
      if (user.auth) {
        authCount++;
        if (user.auth.disabled) disabledCount++;
      } else {
        onlyFirestore++;
      }
      if (user.hasProfile) {
        profileCount++;
        if (user.profile && user.profile.isAdmin) adminCount++;
      }
    });
    stats.innerHTML =
      '<div class="admin-stat-grid ua-stats-grid">' +
      adminStatCard('Usuarios', adminFormatNumber(UA.users.length),
        'Auth + Firestore combinados') +
      adminStatCard('Authentication', adminFormatNumber(authCount),
        disabledCount + ' deshabilitado(s)') +
      adminStatCard('Perfiles Firestore', adminFormatNumber(profileCount),
        onlyFirestore + ' sólo en Firestore') +
      adminStatCard('Administradores', adminFormatNumber(adminCount),
        'isAdmin = true en users') +
      '</div>';
  }

  function renderBody() {
    var body = q('ua-body');
    if (!body) return;
    renderStats();
    var filtered = filteredUsers();
    var visible = filtered.slice(0, UA.visible);
    var rows = visible.map(function (user) {
      var email = userEmail(user);
      var displayName = (user.auth && user.auth.displayName) ||
        (user.profile && user.profile.name) || '';
      var nickname = (user.profile && user.profile.nickname) || '';
      var subParts = [];
      if (displayName && displayName !== email) subParts.push(displayName);
      if (nickname) subParts.push('@' + nickname);
      var self = user.uid === currentUid();
      var auth = user.auth || {};
      var profile = user.profile || {};
      var profileSub = [];
      if (profile.nickname) profileSub.push('@' + profile.nickname);
      if (profile.role) profileSub.push(profile.role);
      if (profile.credits) profileSub.push(adminFormatNumber(profile.credits) + ' créditos');
      if (profile.alignment) {
        profileSub.push(typeof profile.alignment === 'string' ?
          profile.alignment : adminPrettyJson(profile.alignment));
      }
      var authSub = [];
      if (user.auth) {
        if (auth.providers && auth.providers.length) {
          authSub.push(auth.providers.join(', '));
        }
        if (auth.lastSignInAt) {
          authSub.push('último ingreso ' + relativeOrDash(auth.lastSignInAt));
        } else {
          authSub.push('sin ingresos registrados');
        }
      } else {
        authSub.push('Sólo documento en Firestore');
      }
      return '<tr>' +
        '<td><button type="button" class="aw-link" data-ua-open="' +
        escapeHtmlAdmin(user.uid) + '">' +
        escapeHtmlAdmin(email || displayName || nickname || user.uid) + '</button>' +
        (subParts.length ? '<div class="ua-sub">' + escapeHtmlAdmin(subParts.join(' · ')) + '</div>' : '') +
        (self ? '<div class="ua-sub ua-self">Tu cuenta</div>' : '') +
        '</td>' +
        '<td><code class="ua-uid" title="' + escapeHtmlAdmin(user.uid) + '">' +
        escapeHtmlAdmin(user.uid) + '</code></td>' +
        '<td>' + authBadge(user) +
        '<div class="ua-sub">' + escapeHtmlAdmin(authSub.join(' · ')) + '</div></td>' +
        '<td>' + profileBadge(user) +
        '<div class="ua-sub">' +
        escapeHtmlAdmin(user.hasProfile ? (profileSub.join(' · ') || 'Perfil sin datos extra') :
          'Sin documento users/' + user.uid) + '</div></td>' +
        '<td class="aw-place-actions">' +
        '<button type="button" class="btn btn-sm btn-outline-secondary" ' +
        'data-ua-open="' + escapeHtmlAdmin(user.uid) + '">Gestionar</button>' +
        '<button type="button" class="btn btn-sm btn-outline-danger" ' +
        'data-ua-delete="' + escapeHtmlAdmin(user.uid) + '"' +
        (self ? ' disabled title="No podés eliminar tu propia cuenta"' : '') +
        '>Eliminar</button>' +
        '</td></tr>';
    }).join('');

    var info = '';
    if (UA.generatedAt) {
      info = 'Actualizado ' + adminFormatDate(new Date(UA.generatedAt)) +
        ' · ' + filtered.length + ' de ' + UA.users.length + ' usuario(s)';
      if (UA.truncated) {
        info += ' · la lista se cortó en el máximo de páginas de Authentication';
      }
    }
    body.innerHTML =
      (UA.truncated ?
        '<div class="alert alert-warning ua-warning">Hay más cuentas de Authentication ' +
        'de las que se pueden cargar en una sola consulta; el listado está acotado. ' +
        'Usá la búsqueda o revisá Firestore para el resto.</div>' : '') +
      '<div class="admin-panel ua-panel">' +
      '<div class="admin-toolbar">' +
      '<div><h3>Usuarios (' + filtered.length + ')</h3>' +
      '<p class="admin-note ua-info">' + escapeHtmlAdmin(info || 'Sin datos cargados.') + '</p></div>' +
      '<span class="admin-toolbar-spacer"></span>' +
      '<span class="admin-toolbar-label">Mostrando ' + visible.length +
      ' de ' + filtered.length + '</span>' +
      '</div>' +
      (rows ?
        '<div class="aw-table-wrap ua-table-wrap"><table class="table table-sm aw-table ua-table">' +
        '<thead><tr><th>Usuario</th><th>UID</th><th>Authentication</th>' +
        '<th>Perfil Firestore</th><th></th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>' : '<div class="admin-empty">' +
        (!UA.loaded || UA.loading ? 'Cargando usuarios…' :
          'No hay usuarios que coincidan con el filtro actual.') + '</div>') +
      (filtered.length > visible.length ?
        '<div class="aw-actions"><button type="button" ' +
        'class="btn btn-sm btn-outline-secondary" id="ua-more">Mostrar más ' +
        '(quedan ' + (filtered.length - visible.length) + ')</button></div>' : '') +
      '<p class="admin-note ua-footnote">Los datos salen de Firebase Authentication ' +
      'y de la colección <code>users</code> de Firestore. Para editar el documento ' +
      'completo de un usuario, abrí su ficha y usá “Editar documento en Firestore”.</p>' +
      '</div>';
  }

  function refreshUsers() {
    var seq = ++UA.requestSeq;
    UA.loading = true;
    setStatus('Leyendo Authentication y Firestore…');
    adminDataCall('users.list').then(function (result) {
      if (seq !== UA.requestSeq) return;
      UA.loading = false;
      UA.loaded = true;
      UA.users = sortUsers(result.users || []);
      UA.generatedAt = result.generatedAt || Date.now();
      UA.truncated = !!result.truncated;
      setStatus('Actualizado ' + adminFormatDate(new Date(UA.generatedAt)) +
        ' · ' + UA.users.length + ' usuario(s)');
      renderBody();
      if (UA.modalUid) {
        var current = findUser(UA.modalUid);
        if (current) renderUserModal(current, 'Datos actualizados.');
        else closeModal();
      }
    }).catch(function (error) {
      if (seq !== UA.requestSeq) return;
      UA.loading = false;
      var message = adminErrorMessage(error);
      setStatus('Error: ' + message);
      var body = q('ua-body');
      if (body) {
        body.innerHTML = '<div class="alert alert-danger">No se pudieron cargar ' +
          'los usuarios: ' + escapeHtmlAdmin(message) + '</div>';
      }
    });
  }

  function open() {
    UA.visible = PAGE_STEP;
    UA.status = '';
    UA.loading = true;
    closeModal();
    renderShell();
    renderBody();
    refreshUsers();
  }

  // ------------------------------------------------------------
  //  Modal de gestión de usuario
  // ------------------------------------------------------------
  function ensureModalOverlay() {
    var overlay = q('ua-modal-overlay');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'ua-modal-overlay';
    overlay.className = 'da-modal-overlay ua-modal-overlay';
    overlay.innerHTML = '<div class="da-modal ua-modal" id="ua-modal" role="dialog" aria-modal="true"></div>';
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) closeModal();
    });
    document.body.appendChild(overlay);
    return overlay;
  }

  function closeModal() {
    var overlay = q('ua-modal-overlay');
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    UA.modalUid = null;
  }

  function setModalStatus(text, isError) {
    var el = q('ua-modal-status');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-error', !!isError);
  }

  function renderModalShell(innerHtml) {
    var overlay = ensureModalOverlay();
    var modal = overlay.querySelector('#ua-modal');
    modal.innerHTML = innerHtml;
  }

  function bindModalClose() {
    var overlay = q('ua-modal-overlay');
    if (!overlay) return;
    overlay.querySelectorAll('[data-ua-modal-close]').forEach(function (el) {
      el.addEventListener('click', closeModal);
    });
    var form = q('ua-auth-form');
    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        saveAuth();
      });
    }
    var openDocBtn = q('ua-open-firestore-doc');
    if (openDocBtn) {
      openDocBtn.addEventListener('click', function () {
        openFirestoreDoc(UA.modalUid);
      });
    }
    var deleteBtn = q('ua-delete');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', function () {
        deleteUserFromModal();
      });
    }
  }

  function profileSummaryHtml(profile) {
    if (!profile) return '';
    var fields = [
      ['Nombre', profile.name],
      ['Nickname', profile.nickname],
      ['Email', profile.email],
      ['Teléfono', profile.phone],
      ['Proveedor', profile.provider],
      ['Créditos', adminFormatNumber(profile.credits)],
      ['isAdmin', profile.isAdmin ? 'true' : 'false'],
      ['Rol', profile.role],
      ['Bando', profile.alignment],
      ['Bando bloqueado', profile.alignmentLocked ? 'sí' : 'no'],
      ['Cantidad de ingresos', profile.loginCount],
      ['Último login', dateOrDash(profile.lastLogin)],
      ['Actualizado', dateOrDash(profile.updatedAt)]
    ];
    return '<div class="ua-kv-grid">' + fields.map(function (field) {
      return '<div class="ua-kv"><span>' + escapeHtmlAdmin(field[0]) + '</span>' +
        '<strong>' + escapeHtmlAdmin(displayValue(field[1])) + '</strong></div>';
    }).join('') + '</div>';
  }

  function renderUserModal(user, flash) {
    UA.modalUid = user.uid;
    var self = user.uid === currentUid();
    var title = userTitle(user);
    var auth = user.auth;
    var authHtml;
    if (auth) {
      var claims = auth.customClaims && Object.keys(auth.customClaims).length ?
        adminPrettyJson(auth.customClaims) : '';
      authHtml =
        '<form id="ua-auth-form" autocomplete="off">' +
        '<div class="aw-place-grid ua-auth-grid">' +
        '<label class="aw-field"><span>Email</span>' +
        '<input type="email" id="ua-auth-email" class="form-control form-control-sm" value="' +
        escapeHtmlAdmin(auth.email || '') + '"></label>' +
        '<label class="aw-field"><span>Nombre visible</span>' +
        '<input type="text" id="ua-auth-name" class="form-control form-control-sm" value="' +
        escapeHtmlAdmin(auth.displayName || '') + '"></label>' +
        '<label class="aw-field"><span>Teléfono</span>' +
        '<input type="text" id="ua-auth-phone" class="form-control form-control-sm" ' +
        'placeholder="+54 11 5555-5555" value="' +
        escapeHtmlAdmin(auth.phoneNumber || '') + '"></label>' +
        '<label class="aw-field"><span>Nueva contraseña</span>' +
        '<input type="password" id="ua-auth-password" class="form-control form-control-sm" ' +
        'autocomplete="new-password" placeholder="Dejar vacío para no cambiar"></label>' +
        '</div>' +
        '<div class="ua-checks">' +
        '<label class="admin-toolbar-label aw-check"><input type="checkbox" id="ua-auth-verified"' +
        (auth.emailVerified ? ' checked' : '') + '> Email verificado</label>' +
        '<label class="admin-toolbar-label aw-check"><input type="checkbox" id="ua-auth-disabled"' +
        (auth.disabled ? ' checked' : '') + (self ? ' disabled' : '') +
        '> Cuenta deshabilitada</label>' +
        '</div>' +
        (self ? '<p class="admin-note ua-note">No podés deshabilitar tu propia cuenta desde acá.</p>' : '') +
        '<p class="admin-note ua-meta">Creada: ' + escapeHtmlAdmin(dateOrDash(auth.createdAt)) +
        ' · Último ingreso: ' + escapeHtmlAdmin(dateOrDash(auth.lastSignInAt)) +
        ' · Proveedores: ' + escapeHtmlAdmin((auth.providers || []).join(', ') || '—') +
        '</p>' +
        (claims ? '<p class="admin-note ua-meta">Custom claims: <code>' +
          escapeHtmlAdmin(claims) + '</code></p>' : '') +
        '<div class="aw-actions"><button type="submit" class="btn btn-sm btn-primary" ' +
        'id="ua-save-auth">Guardar Authentication</button></div>' +
        '</form>';
    } else {
      authHtml = '<div class="alert alert-info ua-inline-alert">Este UID no tiene ' +
        'cuenta en Firebase Authentication; sólo existe su documento en Firestore.</div>';
    }

    var deleteDesc;
    if (auth && user.hasProfile) {
      deleteDesc = '<p class="admin-note">Se borra la cuenta de Authentication y, si ' +
        'dejás marcada la opción, también el documento <code>users/' +
        escapeHtmlAdmin(user.uid) + '</code> (sus subcolecciones no se borran).</p>' +
        '<label class="admin-toolbar-label aw-check"><input type="checkbox" ' +
        'id="ua-delete-profile" checked> Borrar también el perfil de Firestore</label>';
    } else if (!auth && user.hasProfile) {
      deleteDesc = '<p class="admin-note">Se borra el documento <code>users/' +
        escapeHtmlAdmin(user.uid) + '</code> de Firestore. No hay cuenta de ' +
        'Authentication asociada.</p>';
    } else {
      deleteDesc = '<p class="admin-note">Se borra la cuenta de Authentication. ' +
        'No tiene perfil de Firestore.</p>';
    }

    renderModalShell(
      '<div class="da-modal-head">' +
      '<div><span class="admin-eyebrow">Usuario</span>' +
      '<h3>' + escapeHtmlAdmin(title) + '</h3>' +
      '<p class="admin-note da-modal-meta">UID: <code>' +
      escapeHtmlAdmin(user.uid) + '</code></p>' +
      '<div class="ua-badges">' + authBadge(user) + ' ' + profileBadge(user) +
      (self ? ' <span class="aw-pill is-capital">Tu cuenta</span>' : '') +
      '</div></div>' +
      '<button type="button" class="da-modal-close" data-ua-modal-close ' +
      'aria-label="Cerrar">×</button></div>' +
      '<div class="da-modal-body">' +
      (flash ? '<div class="alert alert-success ua-inline-alert">' +
        escapeHtmlAdmin(flash) + '</div>' : '') +
      '<div class="ua-section"><h4>Firebase Authentication</h4>' +
      authHtml +
      (auth ? '<p class="admin-note ua-note">Los cambios de Authentication ' +
        'se guardan en la cuenta; el documento <code>users/' +
        escapeHtmlAdmin(user.uid) + '</code> se edita aparte.</p>' : '') +
      '</div>' +
      '<div class="ua-section"><h4>Perfil Firestore</h4>' +
      (user.hasProfile ? profileSummaryHtml(user.profile) :
        '<div class="admin-empty ua-empty-small">No existe el documento <code>users/' +
        escapeHtmlAdmin(user.uid) + '</code>. Podés crearlo desde Firestore.</div>') +
      '<div class="aw-actions"><button type="button" ' +
      'class="btn btn-sm btn-outline-secondary" id="ua-open-firestore-doc">' +
      (user.hasProfile ? 'Editar documento en Firestore' :
        'Crear documento en Firestore') + '</button></div></div>' +
      '<div class="ua-section ua-danger-zone"><h4>Eliminar usuario</h4>' +
      deleteDesc +
      '<div class="aw-actions"><button type="button" ' +
      'class="btn btn-sm btn-outline-danger" id="ua-delete"' +
      (self ? ' disabled' : '') + '>Eliminar usuario</button></div></div>' +
      '<div id="ua-modal-status" class="admin-toolbar-label aw-status"></div>' +
      '</div>' +
      '<div class="da-modal-foot">' +
      '<span class="admin-toolbar-spacer"></span>' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" ' +
      'data-ua-modal-close>Cerrar</button>' +
      '</div>'
    );
    bindModalClose();
  }

  function openUser(uid) {
    var user = findUser(uid);
    if (!user) return;
    renderUserModal(user, '');
  }

  function saveAuth() {
    var uid = UA.modalUid;
    var user = findUser(uid);
    if (!user || !user.auth) return;
    var email = ((q('ua-auth-email') || {}).value || '').trim();
    if (!email) {
      setModalStatus('El email es obligatorio.', true);
      return;
    }
    var password = ((q('ua-auth-password') || {}).value || '');
    if (password && password.length < 6) {
      setModalStatus('La contraseña debe tener al menos 6 caracteres.', true);
      return;
    }
    var payload = {
      uid: uid,
      email: email,
      displayName: ((q('ua-auth-name') || {}).value || '').trim(),
      phoneNumber: ((q('ua-auth-phone') || {}).value || '').trim(),
      emailVerified: !!((q('ua-auth-verified') || {}).checked),
      disabled: !!((q('ua-auth-disabled') || {}).checked)
    };
    if (password) payload.password = password;
    var saveBtn = q('ua-save-auth');
    if (saveBtn) saveBtn.disabled = true;
    setModalStatus('Guardando cambios en Authentication…');
    adminDataCall('users.update', payload).then(function (result) {
      var updated = findUser(uid);
      if (updated) {
        updated.auth = result.user || updated.auth;
        updated.hasProfile = updated.hasProfile || false;
        updated.onlyFirestore = false;
      }
      UA.users = sortUsers(UA.users);
      renderBody();
      var fresh = findUser(uid);
      if (fresh) renderUserModal(fresh, 'Cambios guardados en Authentication.');
    }).catch(function (error) {
      if (saveBtn) saveBtn.disabled = false;
      setModalStatus('Error: ' + adminErrorMessage(error), true);
    });
  }

  function removeUserLocally(uid) {
    UA.users = UA.users.filter(function (user) {
      return user.uid !== uid;
    });
  }

  function performDelete(user, deleteProfile, fromModal) {
    var saveBtn = fromModal ? q('ua-delete') : null;
    if (saveBtn) saveBtn.disabled = true;
    if (fromModal) setModalStatus('Eliminando usuario…');
    adminDataCall('users.delete', {
      uid: user.uid,
      deleteProfile: deleteProfile
    }).then(function () {
      removeUserLocally(user.uid);
      if (fromModal) closeModal();
      setStatus('Usuario eliminado: ' + userTitle(user));
      renderBody();
    }).catch(function (error) {
      var message = adminErrorMessage(error);
      if (fromModal) {
        if (saveBtn) saveBtn.disabled = false;
        setModalStatus('Error: ' + message, true);
      } else {
        alert('No se pudo eliminar el usuario: ' + message);
      }
    });
  }

  function deleteUserFromModal() {
    var user = findUser(UA.modalUid);
    if (!user) return;
    if (user.uid === currentUid()) {
      setModalStatus('No podés eliminar tu propia cuenta.', true);
      return;
    }
    var hasAuth = !!user.auth;
    var hasProfile = !!user.hasProfile;
    var deleteProfile = true;
    if (hasAuth && hasProfile) {
      var checkbox = q('ua-delete-profile');
      deleteProfile = !!(checkbox && checkbox.checked);
    }
    var target = userTitle(user) + ' (' + user.uid + ')';
    var detail = hasAuth && deleteProfile ?
      'Se eliminará la cuenta de Authentication y el perfil de Firestore.' :
      (hasAuth ? 'Se eliminará la cuenta de Authentication (el perfil de Firestore queda).' :
        'Se eliminará el perfil de Firestore.');
    if (!confirm('¿Eliminar el usuario ' + target + '?\n\n' + detail +
        '\n\nEsta acción no se puede deshacer.')) {
      return;
    }
    performDelete(user, deleteProfile, true);
  }

  function deleteUserFromRow(user) {
    if (!user) return;
    if (user.uid === currentUid()) {
      alert('No podés eliminar tu propia cuenta.');
      return;
    }
    var target = userTitle(user) + ' (' + user.uid + ')';
    var detail = user.auth && user.hasProfile ?
      'Se eliminará la cuenta de Authentication y su perfil de Firestore.' :
      (user.auth ? 'Se eliminará la cuenta de Authentication.' :
        'Se eliminará el documento de Firestore.');
    if (!confirm('¿Eliminar el usuario ' + target + '?\n\n' + detail +
        '\n\nEsta acción no se puede deshacer.')) {
      return;
    }
    performDelete(user, true, false);
  }

  function openFirestoreDoc(uid) {
    if (!uid) return;
    var api = window.LaGrietaAdminData;
    if (!api || typeof api.open !== 'function' ||
        typeof api.openDocument !== 'function') {
      setModalStatus('El navegador de Firestore todavía no está disponible.', true);
      return;
    }
    closeModal();
    if (typeof adminSetActiveNav === 'function') adminSetActiveNav('data');
    api.open('users');
    api.openDocument('users/' + uid, {});
  }

  // ------------------------------------------------------------
  //  Eventos delegados
  // ------------------------------------------------------------
  $(document).on('click', '#ua-refresh', function () {
    refreshUsers();
  });

  $(document).on('input', '#ua-search', function () {
    UA.search = this.value || '';
    UA.visible = PAGE_STEP;
    renderBody();
  });

  $(document).on('change', '#ua-filter', function () {
    UA.filter = this.value || 'all';
    UA.visible = PAGE_STEP;
    renderBody();
  });

  $(document).on('click', '#ua-more', function () {
    UA.visible += PAGE_STEP;
    renderBody();
  });

  $(document).on('click', '[data-ua-open]', function () {
    var uid = String($(this).attr('data-ua-open') || '').trim();
    if (uid) openUser(uid);
  });

  $(document).on('click', '[data-ua-delete]', function () {
    var uid = String($(this).attr('data-ua-delete') || '').trim();
    if (uid) deleteUserFromRow(findUser(uid));
  });

  $(document).on('keydown', function (event) {
    if (event.key === 'Escape' && q('ua-modal-overlay')) closeModal();
  });

  window.LaGrietaAdminUsers = {
    open: open,
    refresh: refreshUsers,
    openUser: openUser
  };
})();
