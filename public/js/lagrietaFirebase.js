// lagrietaFirebase.js — config + initializeApp idempotente (sitio + FPS).
// Classic script (no module). Debe cargarse después de firebase-app.js.
(function (global) {
  'use strict';

  var CONFIG = {
    apiKey: 'AIzaSyDmRGzi6Vfekya8GkylXpmgMOzqa7npm24',
    authDomain: 'jugandoenlagrieta.firebaseapp.com',
    databaseURL: 'https://jugandoenlagrieta.firebaseio.com',
    projectId: 'jugandoenlagrieta',
    storageBucket: 'jugandoenlagrieta.appspot.com',
    messagingSenderId: '675383101263',
    appId: '1:675383101263:web:1f2e7115af91909d3b673a',
    measurementId: 'G-RPB387PVLE'
  };

  global.LAGRIETA_FIREBASE_CONFIG = CONFIG;

  function initLagrietaFirebase() {
    if (!global.firebase || !firebase.apps) {
      console.error('[lagrietaFirebase] firebase-app.js missing');
      return null;
    }
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(CONFIG);
      }
    } catch (e) {
      console.error('[lagrietaFirebase] initializeApp failed:', e);
      return null;
    }
    return firebase.app();
  }

  global.initLagrietaFirebase = initLagrietaFirebase;
  initLagrietaFirebase();
})(typeof window !== 'undefined' ? window : this);
