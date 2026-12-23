// data-admin.js — Navegador de colecciones de Firestore y editor de documentos.
// Usa la Cloud Function adminData (Admin SDK) para listar colecciones,
// documentos y leer/guardar/borrar contenido sin depender de rules por ruta.

(function () {
  'use strict';

  var PAGE_SIZE = 100;

  var DA = {
    view: 'collections',
    collections: [],
    collectionSearch: '',
    collectionPath: '',
    docs: [],
    docSearch: '',
    nextCursor: null,
    hasMore: false,
    loading: false,
    status: '',
    generatedAt: null,
    modal: null
  };

  function q(id) {
    return document.getElementById(id);
  }

  function call(action, payload) {
    return adminDataCall(action, payload);
  }

  function setStatus(text) {
    DA.status = text || '';
    var el = q('da-status');
    if (el) el.textContent = DA.status;
  }

  function renderShell() {
    setPage('Firestore', 'Colecciones, documentos y contenido editable de Firestore.');
    var content = $('#content');
    content.html(
      '<div class="admin-toolbar">' +
      '<button type="button" class="btn btn-sm btn-info" id="da-refresh">' +
      'Actualizar</button>' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" id="da-back" ' +
      (DA.view === 'docs' ? '' : 'style="display:none"') + '>← Colecciones</button>' +
      '<input type="text" id="da-path-input" class="form-control form-control-sm da-path-input" ' +
      'placeholder="Ruta de colección (ej. users o users/uid/payments)" ' +
      'value="' + escapeHtmlAdmin(DA.view === 'docs' ? DA.collectionPath : '') + '">' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" id="da-open-path">' +
      'Abrir</button>' +
      '<button type="button" class="btn btn-sm btn-primary" id="da-new-doc">' +
      'Nuevo documento</button>' +
      '<span class="admin-toolbar-spacer"></span>' +
      '<span id="da-status" class="admin-toolbar-label">' +
      escapeHtmlAdmin(DA.status) + '</span>' +
      '</div>' +
      '<div id="da-body"><div class="admin-empty">Cargando…</div></div>'
    );
  }

  function renderCollections() {
    var body = q('da-body');
    if (!body) return;
    var activeEl = document.activeElement;
    var restoreSearch = !!(activeEl && activeEl.id === 'da-search-collections');
    var caret = restoreSearch ? activeEl.selectionStart : 0;
    var search = DA.collectionSearch.trim().toLowerCase();
    var list = DA.collections.filter(function (col) {
      if (!search) return true;
      return String(col.path || '').toLowerCase().indexOf(search) !== -1;
    });
    var rows = list.map(function (col) {
      return '<tr>' +
        '<td><button type="button" class="aw-link" data-da-collection="' +
        escapeHtmlAdmin(col.path) + '">' + escapeHtmlAdmin(col.path) +
        '</button></td>' +
        '<td class="aw-num">' +
        (col.docCount == null ? '—' : escapeHtmlAdmin(adminFormatNumber(col.docCount))) +
        '</td>' +
        '<td class="aw-place-actions">' +
        '<button type="button" class="btn btn-sm btn-outline-secondary" ' +
        'data-da-collection="' + escapeHtmlAdmin(col.path) + '">Abrir</button>' +
        '</td></tr>';
    }).join('');
    body.innerHTML =
      '<div class="admin-panel da-collections-panel">' +
      '<div class="admin-toolbar">' +
      '<h3>Colecciones de Firestore (' + DA.collections.length + ')</h3>' +
      '<span class="admin-toolbar-spacer"></span>' +
      '<input type="text" id="da-search-collections" ' +
      'class="form-control form-control-sm da-search-input" ' +
      'placeholder="Filtrar colecciones…" value="' +
      escapeHtmlAdmin(DA.collectionSearch) + '">' +
      '</div>' +
      (rows ?
        '<div class="aw-table-wrap da-table-wrap"><table class="table table-sm aw-table">' +
        '<thead><tr><th>Colección</th><th class="aw-num">Docs</th><th></th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>' :
        '<div class="admin-empty">No hay colecciones ' +
        (search ? 'que coincidan con el filtro.' :
          'raíz visibles o todavía no se creó ningún documento.') + '</div>') +
      '<p class="admin-note">Cada colección muestra sus documentos raíz. ' +
      'Para entrar a una subcolección, abrí un documento y usá sus subcolecciones. ' +
      'Los conteos usan aggregation queries del Admin SDK.</p>' +
      '</div>';
    if (restoreSearch) {
      var input = q('da-search-collections');
      if (input) {
        input.focus();
        try {
          input.setSelectionRange(caret, caret);
        } catch (e) {}
      }
    }
  }

  function refreshCollections() {
    DA.loading = true;
    setStatus('Leyendo colecciones de Firestore…');
    call('collections.list').then(function (result) {
      DA.loading = false;
      DA.collections = result.collections || [];
      DA.generatedAt = result.generatedAt || Date.now();
      setStatus('Actualizado ' + adminFormatDate(new Date(DA.generatedAt)) +
        ' · ' + DA.collections.length + ' colección(es)');
      if (DA.view === 'collections') renderCollections();
    }).catch(function (error) {
      DA.loading = false;
      var message = adminErrorMessage(error);
      setStatus('Error: ' + message);
      var body = q('da-body');
      if (body) {
        body.innerHTML = '<div class="alert alert-danger">No se pudieron listar ' +
          'las colecciones: ' + escapeHtmlAdmin(message) + '</div>';
      }
    });
  }

  function renderCollectionView() {
    var body = q('da-body');
    if (!body) return;
    var back = q('da-back');
    if (back) back.style.display = '';
    var pathInput = q('da-path-input');
    if (pathInput && document.activeElement !== pathInput) {
      pathInput.value = DA.collectionPath;
    }
    body.innerHTML =
      '<div class="admin-panel da-collection-panel">' +
      '<div class="admin-toolbar">' +
      '<div><h3>Colección <code>' + escapeHtmlAdmin(DA.collectionPath) + '</code></h3>' +
      '<p class="admin-note da-collection-count" id="da-doc-count"></p></div>' +
      '<span class="admin-toolbar-spacer"></span>' +
      '<input type="text" id="da-search-docs" ' +
      'class="form-control form-control-sm da-search-input" ' +
      'placeholder="Filtrar documentos…" value="' +
      escapeHtmlAdmin(DA.docSearch) + '">' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" id="da-refresh-collection">' +
      'Recargar</button>' +
      '</div>' +
      '<div id="da-docs-table-wrap"></div>' +
      '</div>';
    renderDocsTable();
  }

  function renderDocsTable() {
    var wrap = q('da-docs-table-wrap');
    if (!wrap) return;
    var search = DA.docSearch.trim().toLowerCase();
    var docs = DA.docs.filter(function (doc) {
      if (!search) return true;
      var haystack = [doc.id, doc.path, doc.preview].concat(doc.keys || [])
        .join(' ').toLowerCase();
      return haystack.indexOf(search) !== -1;
    });
    var count = q('da-doc-count');
    if (count) {
      count.textContent = DA.docs.length + ' documento(s) cargado(s)' +
        (DA.hasMore ? ' de al menos ' + (DA.docs.length + 1) : '') +
        ' · límite ' + PAGE_SIZE + ' por página';
    }
    var rows = docs.map(function (doc) {
      var keys = (doc.keys || []).map(function (key) {
        return '<span class="da-key">' + escapeHtmlAdmin(key) + '</span>';
      }).join(' ');
      return '<tr>' +
        '<td><button type="button" class="aw-link" data-da-doc-edit="' +
        escapeHtmlAdmin(doc.path) + '">' + escapeHtmlAdmin(doc.id) + '</button></td>' +
        '<td class="da-preview-cell">' + escapeHtmlAdmin(doc.preview || '(sin campos)') +
        '</td>' +
        '<td class="da-keys-cell">' + (keys || '<span class="aw-muted">—</span>') +
        '</td>' +
        '<td class="aw-place-actions">' +
        '<button type="button" class="btn btn-sm btn-outline-secondary" ' +
        'data-da-doc-edit="' + escapeHtmlAdmin(doc.path) + '">Ver / Editar</button>' +
        '<button type="button" class="btn btn-sm btn-outline-danger" ' +
        'data-da-doc-delete="' + escapeHtmlAdmin(doc.path) + '">Borrar</button>' +
        '</td></tr>';
    }).join('');
    wrap.innerHTML =
      (rows ?
        '<div class="aw-table-wrap da-table-wrap"><table class="table table-sm aw-table">' +
        '<thead><tr><th>ID</th><th>Resumen</th><th>Campos</th><th></th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>' :
        '<div class="admin-empty">' +
        (DA.docs.length ? 'No hay documentos que coincidan con el filtro.' :
          'Esta colección no tiene documentos.') + '</div>') +
      (DA.hasMore ?
        '<div class="aw-actions"><button type="button" class="btn btn-sm btn-outline-secondary" ' +
        'id="da-load-more">Cargar más documentos</button>' +
        '<span class="admin-toolbar-label">Quedan más documentos en esta colección.</span>' +
        '</div>' : '');
  }

  function loadDocuments(append) {
    if (!DA.collectionPath) return;
    DA.loading = true;
    var body = q('da-body');
    if (body && !append) {
      body.innerHTML = '<div class="admin-panel da-collection-panel">' +
        '<div class="admin-empty">Cargando documentos de ' +
        escapeHtmlAdmin(DA.collectionPath) + '…</div></div>';
    }
    setStatus('Leyendo documentos…');
    var payload = {collection: DA.collectionPath, limit: PAGE_SIZE};
    if (append && DA.nextCursor) payload.startAfterId = DA.nextCursor;
    call('documents.list', payload).then(function (result) {
      DA.loading = false;
      DA.collectionPath = result.collection || DA.collectionPath;
      var incoming = result.docs || [];
      DA.docs = append ? DA.docs.concat(incoming) : incoming;
      DA.hasMore = !!result.hasMore;
      DA.nextCursor = result.nextCursor || null;
      setStatus('Colección ' + DA.collectionPath + ' · ' +
        DA.docs.length + ' documento(s) cargado(s)' +
        (DA.hasMore ? ' y más disponibles' : ''));
      if (DA.view === 'docs') renderCollectionView();
    }).catch(function (error) {
      DA.loading = false;
      var message = adminErrorMessage(error);
      setStatus('Error: ' + message);
      if (body) {
        body.innerHTML = '<div class="admin-panel da-collection-panel">' +
          '<div class="alert alert-danger">No se pudo listar ' +
          '<code>' + escapeHtmlAdmin(DA.collectionPath) + '</code>: ' +
          escapeHtmlAdmin(message) + '</div>' +
          '<div class="aw-actions"><button type="button" class="btn btn-sm btn-outline-secondary" ' +
          'id="da-back">← Volver a colecciones</button></div></div>';
        var back = q('da-back');
        if (back) back.style.display = '';
      }
    });
  }

  function openCollection(path) {
    DA.view = 'docs';
    DA.collectionPath = String(path || '').trim();
    DA.docs = [];
    DA.docSearch = '';
    DA.nextCursor = null;
    DA.hasMore = false;
    DA.status = '';
    renderShell();
    if (!DA.collectionPath) {
      setStatus('Escribí una ruta de colección.');
      return;
    }
    loadDocuments(false);
  }

  function open(initialCollection) {
    if (typeof initialCollection === 'string' && initialCollection.trim()) {
      openCollection(initialCollection);
      return;
    }
    renderShell();
    if (DA.view === 'docs' && DA.collectionPath) {
      loadDocuments(false);
    } else {
      refreshCollections();
    }
  }

  function refresh() {
    if (DA.view === 'docs' && DA.collectionPath) {
      loadDocuments(false);
    } else {
      refreshCollections();
    }
  }

  // ------------------------------------------------------------
  //  Modal de documento (ver, editar, crear, borrar)
  // ------------------------------------------------------------
  function ensureModalOverlay() {
    var overlay = q('da-modal-overlay');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'da-modal-overlay';
    overlay.className = 'da-modal-overlay';
    overlay.innerHTML = '<div class="da-modal" id="da-modal" role="dialog" aria-modal="true"></div>';
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) closeModal();
    });
    document.body.appendChild(overlay);
    return overlay;
  }

  function closeModal() {
    var overlay = q('da-modal-overlay');
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    DA.modal = null;
  }

  function setModalStatus(text) {
    var el = q('da-modal-status');
    if (el) el.textContent = text || '';
  }

  function renderModalShell(innerHtml) {
    var overlay = ensureModalOverlay();
    var modal = overlay.querySelector('#da-modal');
    modal.innerHTML = innerHtml;
  }

  function renderModalLoading(path) {
    renderModalShell(
      '<div class="da-modal-head">' +
      '<div><span class="admin-eyebrow">Documento Firestore</span>' +
      '<h3>' + escapeHtmlAdmin(path) + '</h3></div>' +
      '<button type="button" class="da-modal-close" data-da-modal-close ' +
      'aria-label="Cerrar">×</button></div>' +
      '<div class="da-modal-body"><div class="admin-empty">Cargando documento…</div></div>'
    );
    bindModalClose();
  }

  function bindModalClose() {
    var overlay = q('da-modal-overlay');
    if (!overlay) return;
    overlay.querySelectorAll('[data-da-modal-close]').forEach(function (el) {
      el.addEventListener('click', closeModal);
    });
  }

  function afterDocChange(path, options) {
    if (options && typeof options.onChanged === 'function') {
      options.onChanged(path);
    }
    if (!document.getElementById('da-body')) return;
    if (DA.view === 'docs' && DA.collectionPath) {
      loadDocuments(false);
    } else {
      refreshCollections();
    }
  }

  function openDocument(path, options) {
    var opts = options || {};
    closeModal();
    DA.modal = {mode: 'edit', path: path, options: opts, data: null};
    renderModalLoading(path);
    call('document.get', {path: path}).then(function (doc) {
      if (!DA.modal || DA.modal.path !== path) return;
      DA.modal.data = doc;
      renderEditModal(doc, opts);
    }).catch(function (error) {
      if (!DA.modal) return;
      renderModalShell(
        '<div class="da-modal-head">' +
        '<div><span class="admin-eyebrow">Documento Firestore</span>' +
        '<h3>' + escapeHtmlAdmin(path) + '</h3></div>' +
        '<button type="button" class="da-modal-close" data-da-modal-close ' +
        'aria-label="Cerrar">×</button></div>' +
        '<div class="da-modal-body"><div class="alert alert-danger">' +
        escapeHtmlAdmin(adminErrorMessage(error)) + '</div></div>'
      );
      bindModalClose();
    });
  }

  function renderEditModal(doc, options) {
    var data = doc.exists ? (doc.data || {}) : {};
    var meta = [];
    if (doc.createTime) meta.push('Creado: ' + adminFormatDate(doc.createTime));
    if (doc.updateTime) meta.push('Actualizado: ' + adminFormatDate(doc.updateTime));
    if (!doc.exists) meta.push('El documento no existe todavía; se creará al guardar.');
    var subcollections = doc.subcollections || [];
    var subHtml = subcollections.length ?
      '<div class="da-modal-subs"><span class="admin-toolbar-label">Subcolecciones:</span> ' +
      subcollections.map(function (sub) {
        return '<button type="button" class="btn btn-sm btn-outline-secondary" ' +
          'data-da-open-subcollection="' + escapeHtmlAdmin(sub.path) + '">' +
          escapeHtmlAdmin(sub.path) + '</button>';
      }).join(' ') + '</div>' : '';
    renderModalShell(
      '<div class="da-modal-head">' +
      '<div><span class="admin-eyebrow">Documento Firestore</span>' +
      '<h3>' + escapeHtmlAdmin(doc.path) + '</h3>' +
      '<p class="admin-note da-modal-meta">' + escapeHtmlAdmin(meta.join(' · ')) + '</p></div>' +
      '<button type="button" class="da-modal-close" data-da-modal-close ' +
      'aria-label="Cerrar">×</button></div>' +
      '<div class="da-modal-body">' +
      '<p class="admin-note">Contenido JSON. Los tipos especiales de Firestore se ' +
      'muestran como <code>{"__type": "timestamp", "value": "ISO"}</code>, ' +
      '<code>geopoint</code>, <code>reference</code> o <code>bytes</code> y se ' +
      'reconstruyen al guardar.</p>' +
      '<textarea id="da-modal-json" class="da-json-editor" spellcheck="false">' +
      escapeHtmlAdmin(adminPrettyJson(data)) + '</textarea>' +
      subHtml +
      '<div id="da-modal-status" class="admin-toolbar-label aw-status"></div>' +
      '</div>' +
      '<div class="da-modal-foot">' +
      '<label class="admin-toolbar-label aw-check da-modal-merge">' +
      '<input type="checkbox" id="da-modal-merge"> Combinar (merge)</label>' +
      '<span class="admin-toolbar-spacer"></span>' +
      (doc.exists ?
        '<button type="button" class="btn btn-sm btn-outline-danger" id="da-modal-delete">' +
        'Borrar documento</button>' : '') +
      '<button type="button" class="btn btn-sm btn-outline-secondary" data-da-modal-close>' +
      'Cerrar</button>' +
      '<button type="button" class="btn btn-sm btn-primary" id="da-modal-save">' +
      'Guardar cambios</button>' +
      '</div>'
    );
    bindModalClose();
    var saveBtn = q('da-modal-save');
    if (saveBtn) saveBtn.addEventListener('click', saveEditModal);
    var deleteBtn = q('da-modal-delete');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', function () {
        deleteDocument(doc.path, options, true);
      });
    }
    var overlay = q('da-modal-overlay');
    if (overlay) {
      overlay.querySelectorAll('[data-da-open-subcollection]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var path = btn.getAttribute('data-da-open-subcollection');
          closeModal();
          if (typeof adminSetActiveNav === 'function') adminSetActiveNav('data');
          openCollection(path);
        });
      });
    }
  }

  function saveEditModal() {
    if (!DA.modal || DA.modal.mode !== 'edit') return;
    var textarea = q('da-modal-json');
    var text = textarea ? textarea.value : '';
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      setModalStatus('JSON inválido: ' + e.message);
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setModalStatus('El documento debe ser un objeto JSON.');
      return;
    }
    var mergeEl = q('da-modal-merge');
    var merge = !!(mergeEl && mergeEl.checked);
    var modal = DA.modal;
    var saveBtn = q('da-modal-save');
    if (saveBtn) saveBtn.disabled = true;
    setModalStatus('Guardando…');
    call('document.set', {path: modal.path, data: parsed, merge: merge})
      .then(function () {
        closeModal();
        DA.status = 'Documento guardado: ' + modal.path;
        afterDocChange(modal.path, modal.options);
        if (document.getElementById('da-body')) setStatus(DA.status);
      })
      .catch(function (error) {
        if (saveBtn) saveBtn.disabled = false;
        setModalStatus('Error: ' + adminErrorMessage(error));
      });
  }

  function openCreateModal(collectionPath, options) {
    var opts = options || {};
    closeModal();
    DA.modal = {
      mode: 'create',
      collection: collectionPath || '',
      options: opts
    };
    renderModalShell(
      '<div class="da-modal-head">' +
      '<div><span class="admin-eyebrow">Nuevo documento Firestore</span>' +
      '<h3>Crear documento</h3></div>' +
      '<button type="button" class="da-modal-close" data-da-modal-close ' +
      'aria-label="Cerrar">×</button></div>' +
      '<div class="da-modal-body">' +
      '<div class="aw-place-grid">' +
      '<label class="aw-field"><span>Colección</span>' +
      '<input type="text" id="da-create-collection" class="form-control form-control-sm" ' +
      'placeholder="users o users/uid/payments" value="' +
      escapeHtmlAdmin(collectionPath || '') + '"></label>' +
      '<label class="aw-field"><span>ID (opcional)</span>' +
      '<input type="text" id="da-create-id" class="form-control form-control-sm" ' +
      'placeholder="Se autogenera si queda vacío" maxlength="200"></label>' +
      '</div>' +
      '<p class="admin-note">Contenido JSON del documento (debe ser un objeto).</p>' +
      '<textarea id="da-modal-json" class="da-json-editor" spellcheck="false">' +
      '{\n  \n}' + '</textarea>' +
      '<div id="da-modal-status" class="admin-toolbar-label aw-status"></div>' +
      '</div>' +
      '<div class="da-modal-foot">' +
      '<span class="admin-toolbar-spacer"></span>' +
      '<button type="button" class="btn btn-sm btn-outline-secondary" data-da-modal-close>' +
      'Cancelar</button>' +
      '<button type="button" class="btn btn-sm btn-primary" id="da-modal-save">' +
      'Crear documento</button>' +
      '</div>'
    );
    bindModalClose();
    var saveBtn = q('da-modal-save');
    if (saveBtn) saveBtn.addEventListener('click', saveCreateModal);
  }

  function saveCreateModal() {
    if (!DA.modal || DA.modal.mode !== 'create') return;
    var collection = (q('da-create-collection') || {}).value || '';
    collection = collection.trim();
    var id = ((q('da-create-id') || {}).value || '').trim();
    var textarea = q('da-modal-json');
    var text = textarea ? textarea.value : '';
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      setModalStatus('JSON inválido: ' + e.message);
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setModalStatus('El documento debe ser un objeto JSON.');
      return;
    }
    if (!collection) {
      setModalStatus('La colección es obligatoria.');
      return;
    }
    var modal = DA.modal;
    var saveBtn = q('da-modal-save');
    if (saveBtn) saveBtn.disabled = true;
    setModalStatus('Creando documento…');
    call('document.create', {collection: collection, id: id, data: parsed})
      .then(function (result) {
        closeModal();
        DA.status = 'Documento creado: ' + result.path;
        if (modal.options && typeof modal.options.onChanged === 'function') {
          modal.options.onChanged(result.path);
        }
        if (document.getElementById('da-body')) {
          if (DA.view === 'docs' && DA.collectionPath === collection) {
            loadDocuments(false);
          } else {
            refreshCollections();
          }
          setStatus(DA.status);
        }
      })
      .catch(function (error) {
        if (saveBtn) saveBtn.disabled = false;
        setModalStatus('Error: ' + adminErrorMessage(error));
      });
  }

  function deleteDocument(path, options, fromModal) {
    if (!confirm('¿Borrar el documento "' + path + '"?\n\n' +
        'Esta acción no se puede deshacer y no borra subcolecciones.')) {
      return;
    }
    call('document.delete', {path: path}).then(function () {
      if (fromModal) closeModal();
      DA.status = 'Documento borrado: ' + path;
      afterDocChange(path, options);
      if (document.getElementById('da-body')) setStatus(DA.status);
    }).catch(function (error) {
      if (fromModal) setModalStatus('Error: ' + adminErrorMessage(error));
      else alert('No se pudo borrar: ' + adminErrorMessage(error));
    });
  }

  // ------------------------------------------------------------
  //  Eventos delegados
  // ------------------------------------------------------------
  $(document).on('click', '#da-refresh', function () {
    refresh();
  });

  $(document).on('click', '#da-back', function () {
    DA.view = 'collections';
    DA.collectionPath = '';
    DA.docs = [];
    DA.status = '';
    renderShell();
    refreshCollections();
  });

  $(document).on('click', '#da-open-path', function () {
    var input = q('da-path-input');
    var path = String((input && input.value) || '').trim();
    if (path) openCollection(path);
  });

  $(document).on('keydown', '#da-path-input', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      $('#da-open-path').trigger('click');
    }
  });

  $(document).on('click', '#da-new-doc', function () {
    var collection = DA.view === 'docs' ? DA.collectionPath : '';
    openCreateModal(collection);
  });

  $(document).on('click', '#da-refresh-collection', function () {
    if (DA.collectionPath) loadDocuments(false);
  });

  $(document).on('click', '[data-da-collection]', function () {
    var path = String($(this).attr('data-da-collection') || '').trim();
    if (path) openCollection(path);
  });

  $(document).on('click', '[data-da-doc-edit]', function () {
    var path = String($(this).attr('data-da-doc-edit') || '').trim();
    if (path) openDocument(path, {});
  });

  $(document).on('click', '[data-da-doc-delete]', function () {
    var path = String($(this).attr('data-da-doc-delete') || '').trim();
    if (path) deleteDocument(path, {}, false);
  });

  $(document).on('click', '#da-load-more', function () {
    if (DA.hasMore && !DA.loading) loadDocuments(true);
  });

  $(document).on('input', '#da-search-collections', function () {
    DA.collectionSearch = this.value || '';
    renderCollections();
  });

  $(document).on('input', '#da-search-docs', function () {
    DA.docSearch = this.value || '';
    renderDocsTable();
  });

  $(document).on('keydown', function (event) {
    if (event.key === 'Escape' && q('da-modal-overlay')) closeModal();
  });

  window.LaGrietaAdminData = {
    open: open,
    refresh: refresh,
    openCollection: openCollection,
    openDocument: openDocument
  };
})();
