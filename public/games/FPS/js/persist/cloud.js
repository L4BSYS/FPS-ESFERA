// js/persist/cloud.js — wrappers finos a Cloud Functions / territorio (cliente).
// La autoridad sigue en functions + rules. Acá solo atajos tipados.
(function (global) {
  'use strict';

  function territoryApi() {
    return global.LaGrietaTerritory || null;
  }

  function functionsHttps(name) {
    try {
      if (!global.firebase || !firebase.apps || !firebase.apps.length) return null;
      return firebase.app().functions('us-central1').httpsCallable(name);
    } catch (e) {
      return null;
    }
  }

  global.LaGrietaCloud = {
    territory: territoryApi,
    callable: functionsHttps,
    startGameSession: function (payload) {
      var fn = functionsHttps('startGameSession');
      if (!fn) return Promise.reject(new Error('functions unavailable'));
      return fn(payload || {});
    }
  };
})(typeof window !== 'undefined' ? window : this);
