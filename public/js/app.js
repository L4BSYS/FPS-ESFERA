// Import authService.js
import { checkAuthStatus, initFirebaseUI, signOut } from './authService.js';
import {
	ensureFactionGate,
	closeFactionGate,
	renderNavBadge,
	getFactionState,
	applyDevFactionState
} from './factionService.js';

// El gate avisa cuando el bando cambia; el header se actualiza sin releer.
document.addEventListener('lagrieta:faction-changed', function () {
	renderNavBadge(getFactionState());
});

/* Admin
   Los códigos técnicos (ids de cuadrante, coordenadas, snippets) sólo se
   muestran a administradores. Se cachea la respuesta por sesión. */
var adminPromise = null;
function isAdmin() {
	if (adminPromise) return adminPromise;
	adminPromise = new Promise(function (resolve) {
		var user = null;
		try { user = firebase.auth().currentUser; } catch (e) { user = null; }
		if (!user) { resolve(false); return; }
		// Tester local: nunca admin real.
		if (user.uid && String(user.uid).indexOf('dev-local-') === 0) {
			resolve(false);
			return;
		}
		var db = null;
		try { db = firebase.firestore(); } catch (e) { resolve(false); return; }
		db.collection('users').doc(user.uid).get()
			.then(function (doc) {
				resolve(!!(doc.exists && doc.data().isAdmin === true));
			})
			.catch(function () { resolve(false); });
	});
	return adminPromise;
}

function isDevAuthActive() {
	var dev = window.LaGrietaDevAuth;
	return !!(dev && typeof dev.isActive === 'function' && dev.isActive());
}

function resolveAuthUser() {
	if (isDevAuthActive()) {
		var devUser = window.LaGrietaDevAuth.getUser();
		if (devUser) return devUser;
	}
	try {
		return firebase.auth().currentUser;
	} catch (e) {
		return null;
	}
}

// Sesión fake: UI logueada + bando + home, sin Firebase Auth.
function applyDevSignedIn() {
	var dev = window.LaGrietaDevAuth;
	if (!dev || !dev.isActive()) return false;
	var user = dev.getUser();
	var alignment = dev.getAlignment() || 'franjaDegrassa';
	if (!user) return false;
	adminPromise = null;
	currentUserId = user.uid;
	applyDevFactionState(user.uid, alignment);
	closeFactionGate();
	renderNavBadge(getFactionState());
	try {
		document.getElementById('account-details').textContent =
			user.displayName || 'Tester Local';
	} catch (e) {}
	setNavPlayLabel(true);
	try { document.querySelector('#bt_user').style.display = 'block'; } catch (e) {}
	try { document.querySelector('#header').style.display = 'block'; } catch (e) {}
	try { document.querySelector('#content').style.display = 'block'; } catch (e) {}
	try { document.getElementById('login').style.display = 'none'; } catch (e) {}
	try { document.getElementById('chatButton').style.display = 'none'; } catch (e) {}
	try { document.getElementById('walletButton').style.display = 'none'; } catch (e) {}
	try { document.getElementById('tokenButton').style.display = 'none'; } catch (e) {}
	if (typeof dev.showBanner === 'function') dev.showBanner();
	loadHome();
	document.dispatchEvent(new CustomEvent('lagrieta:auth-changed', {
		detail: { signedIn: true, uid: user.uid, dev: true }
	}));
	return true;
}

// Puente para scripts clásicos (home.html, juegos embebidos).
window.LaGrietaApp = {
	openLogin: loadLogin,
	loadHome: loadHome,
	loadTimeline: loadTimeline,
	loadMap: loadMap,
	loadProfile: loadProfile,
	openGame: openGame,
	openFps: openFps,
	playGame: playGame,
	openShell: openShell,
	closeFps: closeFps,
	isAdmin: isAdmin,
	/* Splash: handler real vive inline en index.html */
	enterSiteFromSplash: function () {
		if (typeof window.enterSiteFromSplash === 'function') window.enterSiteFromSplash();
	}
};

// El FPS avisa cuando captura un cuadrante. Refrescamos el mapa embebido
// sin recargar el sitio.
window.addEventListener('message', function (event) {
	if (event.origin !== window.location.origin) return;
	var data = event.data || {};
	if (data.type !== 'lagrieta:quadrant-captured') return;
	var frames = document.querySelectorAll('.site-map-frame iframe, #home-map-frame, iframe[data-map]');
	for (var i = 0; i < frames.length; i++) {
		try {
			frames[i].contentWindow.postMessage({ type: 'lagrieta:refresh-controls' }, window.location.origin);
		} catch (e) {}
	}
});

/* MENU FUNCTIONS */
function loadLogin() {
	/* Salir del layout fixed del home; si no, #content tapa el login. */
	try { document.body.classList.remove('lagrieta-home'); } catch (e) {}
	document.getElementById('login').style.display = 'block';
	document.getElementById('content').style.display = 'none';
	document.getElementById('profile').style.display = 'none';
	document.getElementById('loader').style.display = 'none';
	document.getElementById('firebaseui-auth-container').style.display = 'none';
	animateCSS('#home_logo', 'flipOutX').then((message) => {
		document.getElementById('home_logo').style.width = '40%';
		document.getElementById('firebaseui-auth-container').style.display = 'block';
		$('#login-title').html('SELECCIONE ACCESO');
		animateCSS('#firebaseui-auth-container', 'flipInX');
	}).catch(function () {
		document.getElementById('firebaseui-auth-container').style.display = 'block';
		$('#login-title').html('SELECCIONE ACCESO');
	});
}

/* Solo limpia restos del splash DESPUÉS de que el usuario entró.
   Nunca matar el splash desde loadHome (eso dejaba flash → pantalla negra). */
function dismissSplashIfEntered() {
	if (!window.__lagrietaSplashEntered && !window.__lagrietaSplashSkip) return;
	try {
		document.body.classList.remove('lagrieta-splash');
		var splash = document.getElementById('site-splash');
		if (splash) {
			splash.setAttribute('hidden', '');
			splash.style.display = 'none';
			splash.style.pointerEvents = 'none';
		}
	} catch (e) {}
}

function mountHome(output) {
	try { document.getElementById('login').style.display = 'none'; } catch (e) {}
	try { document.getElementById('profile').style.display = 'none'; } catch (e) {}
	try { document.getElementById('loader').style.display = 'none'; } catch (e) {}
	var content = document.getElementById('content');
	if (!content) return;
	content.style.display = 'block';
	content.style.visibility = 'visible';
	content.style.opacity = '1';
	content.classList.remove('animate__animated', 'animate__fadeInDown', 'animate__fadeOut');
	if (typeof output === 'string') {
		content.innerHTML = output;
	}
	/* El home puede montarse detrás del splash; el layout full solo
	   después de entrar, o si el splash fue salteado. */
	var showFull = !!(window.__lagrietaSplashEntered || window.__lagrietaSplashSkip);
	try {
		if (showFull) document.body.classList.add('lagrieta-home');
		if (window.LaGrietaHome && typeof window.LaGrietaHome.refresh === 'function') {
			window.LaGrietaHome.refresh();
		} else if (typeof window.__homeRefresh === 'function') {
			window.__homeRefresh();
		}
		if (showFull) document.body.classList.add('lagrieta-home');
	} catch (e) {
		console.warn('No se pudo refrescar el home:', e);
		if (showFull) document.body.classList.add('lagrieta-home');
	}
	dismissSplashIfEntered();
}

function loadHome() {
	/* NO tocar el splash acá. Siempre vuelve al home (desde login, mapa, historia, etc.). */
	if (document.getElementById('home-root')) {
		mountHome();
		return;
	}
	if (window.__homeLoading) return;
	window.__homeLoading = true;
	loadContentUI();
	$.ajax({
		url: 'home.html?v=15',
		type: 'get',
		dataType: 'html',
		success: function (output) {
			mountHome(output);
		},
		error: function (xhr, status, err) {
			console.error('No se pudo cargar home.html:', status, err);
			var content = document.getElementById('content');
			if (content) {
				content.style.display = 'block';
				content.innerHTML = '<p style="color:#fff;padding:24px;text-align:center">No se pudo cargar el inicio. Revisá la consola o recargá.</p>';
			}
			try { document.getElementById('loader').style.display = 'none'; } catch (e) {}
		},
		complete: function () {
			window.__homeLoading = false;
		}
	});
}

function loadTimeline() {
	/* Historia = libro embebido (paridad Mapa) + archivo wiki opcional. */
	try { document.body.classList.remove('lagrieta-home'); } catch (e) {}
	try { document.getElementById('login').style.display = 'none'; } catch (e) {}
	try { document.getElementById('profile').style.display = 'none'; } catch (e) {}
	var content = document.getElementById('content');
	if (content) {
		content.style.display = 'block';
		content.style.visibility = 'visible';
		content.style.opacity = '1';
		content.classList.remove('animate__animated', 'animate__fadeInDown', 'animate__fadeOut');
	}
	document.getElementById('loader').style.display = 'block';
	window.scrollTo(0, 0);

	var libroSrc = 'historia/libro.html?embed=1&v=10';

	if (!content) {
		document.getElementById('loader').style.display = 'none';
		return;
	}

	content.innerHTML =
		'<section class="site-historia" id="site-historia">' +
			'<div class="site-historia-frame" id="historia-frame">' +
				'<iframe src="' + libroSrc + '" title="Libro interactivo de La Grieta" id="historia-libro-iframe"></iframe>' +
			'</div>' +
		'</section>';

	document.getElementById('loader').style.display = 'none';
	try { animateCSS('#content', 'fadeInDown'); } catch (eAnim) {}
}


// Un solo botón de entrada en el menú: sin sesión dice INGRESAR y abre el
// login; con sesión dice JUGAR y entra al FPS. Evita dos acciones duplicadas.
function setNavPlayLabel(signedIn) {
	var link = document.getElementById('nav-play');
	if (link) link.textContent = signedIn ? 'JUGAR' : 'INGRESAR';
}

function loadMap() {
	document.getElementById('login').style.display = 'none';
	document.getElementById('profile').style.display = 'none';
	try { document.body.classList.remove('lagrieta-home'); } catch (e) {}
	var content = document.getElementById('content');
	content.style.display = 'block';
	document.getElementById('loader').style.display = 'block';
	window.scrollTo(0, 0);
	isAdmin().then(function (admin) {
		var embedSrc = 'mapa/?embed=1&v=9' + (admin ? '&admin=1' : '');
		/* Pestaña nueva: sin embed, con chrome propio + botón cerrar. */
		var tabSrc = 'mapa/?v=9' + (admin ? '&admin=1' : '');
		content.innerHTML =
			'<section class="site-map" id="site-map">' +
				'<div class="site-map-head">' +
					'<div>' +
						'<span class="site-map-eyebrow">Atlas de Argenlandia</span>' +
						'<h1>Mapa de La Grieta</h1>' +
						'<p>Arrastrá, pellizcá y tocá un lugar para leer su historia y ver qué se juega ahí.</p>' +
					'</div>' +
					'<a class="site-map-open" href="' + tabSrc + '" target="_blank" rel="noopener">Abrir en pestaña ↗</a>' +
				'</div>' +
				'<div class="site-map-frame">' +
					'<iframe src="' + embedSrc + '" title="Mapa interactivo de Argenlandia"></iframe>' +
				'</div>' +
			'</section>';
		document.getElementById('loader').style.display = 'none';
		animateCSS('#content', 'fadeInDown');
	});
}

// JUGAR (home / nav): spawnea en la capital de tu facción en mode=defend.
// Peronia→Conurbano Profundo, Chetoslovaquia→Cheto Hills, Franja→Villa Esperanza.
// Sin login o sin bando: gate login → facción → capital.
// openFps() sigue siendo el FPS “pelado” (demos / otros caminos).
function openGame() {
	var user = resolveAuthUser();
	if (!user) {
		loadLogin();
		return;
	}
	var launchAtCapital = function (alignment) {
		var factions = window.LaGrietaFactions;
		var params = factions && factions.playParamsForCapital
			? factions.playParamsForCapital(alignment)
			: null;
		if (!params) {
			console.warn('Sin capital para facción:', alignment, '— no abrir FPS pelado (eso es campaña).');
			try {
				if (typeof showMessage === 'function') {
					showMessage('No hay capital para el bando. Revisá facción / ?devAuth=1.');
				}
			} catch (e) {}
			return;
		}
		// Reanudar en la última posición jugada (espejo local de cloud-save)
		// en vez de caer siempre en la capital, si es reciente.
		try {
			var savedPos = null;
			var rawPos = localStorage.getItem('lagrieta_lastpos_v1');
			if (rawPos) savedPos = JSON.parse(rawPos);
			if (savedPos && savedPos.mode === 'quadrant' && savedPos.quadrantId &&
				(!savedPos.ts || (Date.now() - savedPos.ts) < 30 * 24 * 3600 * 1000)) {
				params = Object.assign({}, params, {
					quadrant: savedPos.quadrantId,
					tile: savedPos.tile,
					px: savedPos.x, pz: savedPos.z, py: savedPos.y, pyaw: savedPos.yaw
				});
				if (savedPos.owner) params.owner = savedPos.owner;
				if (savedPos.place) params.place = savedPos.place;
				else delete params.place;
			}
		} catch (e) {}
		// Betatest local: el iframe del FPS no hereda el patch del sitio;
		// reenviar devAuth/devFaction para wallet + bootstrap in-FPS.
		if (isDevAuthActive()) {
			params = Object.assign({}, params, {
				devAuth: '1',
				devFaction: alignment || (window.LaGrietaDevAuth && window.LaGrietaDevAuth.getAlignment && window.LaGrietaDevAuth.getAlignment()) || 'franjaDegrassa'
			});
		}
		playGame('fps', params);
	};
	var state = getFactionState();
	if (state && state.alignment) {
		launchAtCapital(state.alignment);
		return;
	}
	// Primer clic antes de que termine la lectura del bando: esperamos y,
	// si ya eligió, entramos a la capital. Si no, ensureFactionGate abre el gate.
	ensureFactionGate(user.uid).then(function (fresh) {
		if (fresh && fresh.alignment) launchAtCapital(fresh.alignment);
	}).catch(function (error) {
		console.warn('No se pudo abrir el gate de bando:', error);
	});
}

function openFps() {
	openShell('games/FPS/index.html?v=61', 'FPS: Conurbano Cósmico');
}

// Abre cualquier juego del catálogo en el shell del sitio.
// Sirve para el FPS, CheMario y los juegos que se sumen al mapa.
function openShell(url, title) {
	var shell = document.getElementById('game-shell');
	var frame = document.getElementById('game-shell-frame');
	if (!shell || !frame || !url) return false;
	if (frame.getAttribute('src') !== url) {
		frame.src = url;
	}
	if (title) frame.setAttribute('title', title);
	shell.hidden = false;
	shell.setAttribute('aria-hidden', 'false');
	document.body.classList.add('lagrieta-playing');
	// El iframe necesita el foco de teclado para recibir WASD. Sin esto el
	// juego arranca pero sólo responde después de un clic dentro del iframe.
	focusGameFrame(frame);
	return true;
}

function gameUrl(id, params) {
	var registry = window.LaGrietaGameRegistry;
	var url = registry && registry.urlFor ? registry.urlFor(id, params) : null;
	if (url) return url;
	var catalog = window.LaGrietaGameCatalog;
	var game = catalog && catalog.byId ? catalog.byId(id) : null;
	if (!game || !game.url) return null;
	var query = [];
	Object.keys(params || {}).forEach(function (key) {
		var value = params[key];
		if (value === null || value === undefined || value === '') return;
		query.push(encodeURIComponent(key) + '=' + encodeURIComponent(value));
	});
	return game.url + (query.length ? (game.url.indexOf('?') === -1 ? '?' : '&') + query.join('&') : '');
}

function gameTitle(id) {
	var catalog = window.LaGrietaGameCatalog;
	var game = catalog && catalog.byId ? catalog.byId(id) : null;
	return game && game.title ? game.title : 'La Grieta';
}

// Punto de entrada único para abrir un juego desde el home o el mapa.
// Respeta login y elección de bando antes de lanzar la escena.
var pendingPlay = null;
function playGame(id, params) {
	if (!id) return false;
	var user = resolveAuthUser();
	if (!user) {
		pendingPlay = { id: id, params: params || {} };
		loadLogin();
		return false;
	}
	pendingPlay = null;
	var launch = function () {
		var url = gameUrl(id, params || {});
		if (!url) {
			console.warn('Juego sin URL configurada:', id);
			return false;
		}
		return openShell(url, gameTitle(id));
	};
	var state = getFactionState();
	if (state && state.alignment) return launch();
	ensureFactionGate(user.uid).then(function (fresh) {
		if (fresh && fresh.alignment) launch();
	}).catch(function (error) {
		console.warn('No se pudo abrir el gate de bando:', error);
	});
	return true;
}

// Un enlace del tipo ?play=fps&place=esperanza abre la escena pedida
// después del login. Se limpia de la URL para no relanzar al recargar.
var deepLinkLaunched = false;
function hasDeepLink() {
	try {
		return !!new URLSearchParams(window.location.search).get('play');
	} catch (e) {
		return false;
	}
}
function maybeLaunchFromQuery() {
	if (deepLinkLaunched) return;
	var params;
	try { params = new URLSearchParams(window.location.search); } catch (e) { return; }
	var id = params.get('play');
	if (!id) return;
	var extra = {};
	['place', 'quadrant', 'tile', 'tileOwner', 'arrive', 'world', 'session', 'owner', 'mode', 'region', 'env', 'qplaces'].forEach(function (key) {
		var value = params.get(key);
		if (value) extra[key] = value;
	});
	// Sin sesión no consumimos el enlace: abrimos el login y lo dejamos en la
	// URL para lanzarlo cuando termine la autenticación.
	var user = null;
	try { user = firebase.auth().currentUser; } catch (e) { user = null; }
	if (!user) {
		playGame(id, extra);
		return;
	}
	deepLinkLaunched = true;
	params.delete('play');
	['place', 'quadrant', 'tile', 'tileOwner', 'arrive', 'world', 'session', 'owner', 'mode', 'region', 'env', 'qplaces'].forEach(function (key) {
		params.delete(key);
	});
	var clean = window.location.pathname +
		(params.toString() ? '?' + params.toString() : '') +
		window.location.hash;
	try { window.history.replaceState(null, '', clean); } catch (e) {}
	playGame(id, extra);
}

function focusGameFrame(frame) {
	if (!frame) return;
	try { frame.focus({ preventScroll: true }); } catch (e) {
		try { frame.focus(); } catch (e2) {}
	}
	// Al cargar el documento del juego, el foco puede volver al sitio.
	frame.addEventListener('load', function onGameLoad() {
		frame.removeEventListener('load', onGameLoad);
		try { frame.focus({ preventScroll: true }); } catch (e) {
			try { frame.focus(); } catch (e2) {}
		}
	});
}

function closeFps() {
	var shell = document.getElementById('game-shell');
	var frame = document.getElementById('game-shell-frame');
	if (!shell) return;
	shell.hidden = true;
	shell.setAttribute('aria-hidden', 'true');
	document.body.classList.remove('lagrieta-playing');
	// Salir de pantalla completa si el juego la pidió.
	try {
		if (document.fullscreenElement) document.exitFullscreen();
	} catch (e) {}
	// Cortar el juego para que no siga corriendo en segundo plano.
	if (frame) frame.src = 'about:blank';
	document.dispatchEvent(new CustomEvent('lagrieta:game-exited'));
}

function loadProfile() {
	//alert("Cargar Perfil");
	document.getElementById('login').style.display = 'none';
	document.getElementById('profile').style.display = 'none';
	document.getElementById('loader').style.display = 'block';
	$('#content').html("<b>...</b>");
	animateCSS('#content', 'fadeOutDown');
	document.getElementById('content').style.display = 'none';

	$.ajax({
		url: 'profile.html',
		type: 'get',
		success: function (output) {
			document.getElementById('loader').style.display = 'none';
			$('#profile').html(output);
			document.getElementById('profile').style.display = 'block';
			animateCSS('#profile', 'fadeInDown');
		}
	});

}

function loadContentUI() {
	window.scrollTo(0, 0);
	document.getElementById('login').style.display = 'none';
	document.getElementById('loader').style.display = 'block';
	document.getElementById('profile').style.display = 'none';
	try { document.body.classList.remove('lagrieta-home'); } catch (e) {}
	animateCSS('#content', 'fadeInDown');
	$('#content').html("<b>...</b>");
	document.getElementById('content').style.display = 'block';
}

function reloadHeader() {
	//e.preventDefault();
	document.getElementById('header').style.display = 'block';

}

/* END MENU FUNCTIONS */


// Cookies
function checkCookie() {
	var cookieEnabled = navigator.cookieEnabled;
	if (!cookieEnabled) {
		document.cookie = "testcookie";
		cookieEnabled = document.cookie.indexOf("testcookie") != -1;
	}
	return cookieEnabled || showCookieFail();
}

function showCookieFail() {
	alert("ACTIVA LAS COOKIES. SIN COOKIES, NO HAY DIVERSION.");
}

function clearCookie(name, domain, path) {
	var domain = domain || document.domain;
	var path = path || "/";
	document.cookie = name + "=; expires=" + +new Date + "; domain=" + domain + "; path=" + path;
};

// Cache
async function addToCache(urls) {
	const myCache = await window.caches.open('my-cache');
	await myCache.addAll(urls);
}

$(function () {
	$('[data-toggle="tooltip"]').tooltip()
});


// CSS animator (no deja opacity colgada si no hay animationend)
const animateCSS = (element, animation, prefix = 'animate__') =>
	new Promise((resolve) => {
		const animationName = `${prefix}${animation}`;
		const node = document.querySelector(element);
		if (!node) {
			resolve('missing');
			return;
		}
		function cleanup() {
			node.classList.remove(`${prefix}animated`, animationName);
			node.style.opacity = '';
			resolve('Animation ended');
		}
		node.classList.add(`${prefix}animated`, animationName);
		node.addEventListener('animationend', function (event) {
			event.stopPropagation();
			cleanup();
		}, { once: true });
		window.setTimeout(cleanup, 900);
	});


//Initial setup 

$(document).ready(function () {
	// Select the navbar
	var navbar = document.getElementById('navbarSupportedContent');

	// Select all the links inside the navbar
	var navbarLinks = navbar.querySelectorAll('a');

	// For each link, add a click event listener
	navbarLinks.forEach(function (link) {
		link.addEventListener('click', function (ev) {
			if (!ev.target.classList.contains('dropdown-toggle')) {
				$('#navbarSupportedContent').collapse('hide');
			}
		});
	});


	$('#sign-out').on('click', function (e) {
		e.preventDefault();
		firebase.auth().signOut().then(() => {
			// Sign-out successful.
			alert("Adios");
			location.reload();  // Reload the application
		}).catch((error) => {
			// An error happened.
			console.error("Error signing out: ", error);
		});
	});


	$('#bt_profile').on('click', function (e) {
		e.preventDefault();
		loadProfile();
	});

	$('.load-something').on('click', function (e) {
		e.preventDefault();
		//$(this).tab('show');
		loadContentUI();
	});

	// Delegación: sobrevive re-renders y no depende del timing del DOM.
	$(document).on('click', '.load-home', function (e) {
		e.preventDefault();
		loadHome();
	});

	$(document).on('click', '.load-map', function (e) {
		e.preventDefault();
		loadMap();
	});

	$(document).on('click', '.load-timeline', function (e) {
		e.preventDefault();
		loadTimeline();
	});


	$(document).on('click', '.open-game', function (e) {
		e.preventDefault();
		openGame();
	});

	$('.load-eljuego').on('click', function (e) {
		e.preventDefault();
		//$(this).tab('show');
		loadContentUI();
	});

	$('.load-downloads').on('click', function (e) {
		e.preventDefault();
		//$(this).tab('show');
		loadContentUI();
	});

	// within a window load,dom ready or something like that place your:
	checkCookie();

	// En modo tester no montamos FirebaseUI (no hace falta).
	if (!isDevAuthActive()) {
		initFirebaseUI();
		checkAuthStatus();
	}

});


var currentUserId = null;  // Define a variable to hold the current user's uid
var initApp = function () {
	firebase.auth().onAuthStateChanged(function (user) {
		adminPromise = null;
		// Modo tester manda sobre cualquier sesión real en localhost.
		if (isDevAuthActive()) {
			applyDevSignedIn();
			return;
		}
		if (user) {

			// User is signed in.
			console.log("user.displayName:", user.displayName);
			var displayName = "USUARIO";
			if (user.displayName) {
				displayName = user.displayName;
			} else if (user.phoneNumber) {
				displayName = user.phoneNumber;
			} else if (user.email) {
				displayName = user.email;
			} else {
				displayName = "JUGADOR";
			}

			var email = user.email;
			var emailVerified = user.emailVerified;
			var photoURL = user.photoURL;
			var uid = user.uid;
			currentUserId = uid;
			maybeLaunchFromQuery();
			if (pendingPlay) {
				var pending = pendingPlay;
				pendingPlay = null;
				playGame(pending.id, pending.params);
			}
			var phoneNumber = user.phoneNumber;
			var providerData = user.providerData;
			user.getIdToken().then(function (accessToken) {
				document.getElementById('account-details').textContent = displayName;
			});


			//Mercado pago backurl check
			var url = new URL(window.location.href);
			var query = url.searchParams;
			var preapprovalId = query.get("preapproval_id");
			var mpReturn = query.get('mpReturn');

			if (preapprovalId && currentUserId) {
				//console.log("Preapproval ID:", preapprovalId);
				//console.log("Current User ID:", currentUserId);

				// Construct the API URL for the MercadoPago API
				var mercadoPagoApiUrl =
					"https://api.mercadopago.com/preapproval/" +
					encodeURIComponent(preapprovalId) +
					""; // Replace with your actual access token

				fetch(mercadoPagoApiUrl)
					.then(response => {
						if (!response.ok) {
							throw new Error(`Network response was not ok, status: ${response.status}`);
						}
						return response.json();
					})
					.then(data => {
						//console.log("Data from MercadoPago:", data);

						// Create a Firestore reference for notifications
						var firestoreRef = getNotifications().doc(preapprovalId);
						var timestamp = firebase.firestore.Timestamp.now();

						// Prepare notification data
						const notificationData = {
							reference: "preapprovalId",
							data: data,  // save the original data received
							timestamp: timestamp,  // current date and time
						};

						// Save the notification data to Firestore
						return firestoreRef.set(notificationData);
					})
					.then(() => {
						console.log("Notification data saved successfully");
					})
					.catch(error => {
						console.log("Error:", error);
					});
			}


			if (mpReturn) {
				// Process the URL parameters
				const data = {
					collectionId: query.get('collection_id'),
					collectionStatus: query.get('collection_status'),
					paymentId: query.get('payment_id'),
					status: query.get('status'),
					externalReference: query.get('external_reference'),
					paymentType: query.get('payment_type'),
					merchantOrderId: query.get('merchant_order_id'),
					preferenceId: query.get('preference_id'),
					siteId: query.get('site_id'),
					processingMode: query.get('processing_mode'),
					merchantAccountId: query.get('merchant_account_id'),
				};

				// Save the data to Firestore
				const docRef = getNotifications().doc(data.collectionId);
				var timestamp = firebase.firestore.Timestamp.now();

				docRef.set({
					reference: "mpReturn",
					data: data,
					timestamp: timestamp,
				}).catch(function (error) {
					// Notifications are server-written now; client write is best-effort only
					console.log("Notification save skipped:", (error && error.code) || error);
				});

				// Open the modal
				$('#walletPopup').modal('show');
			}


			setNavPlayLabel(true);
			document.querySelector('#bt_user').style.display = 'block';
			document.querySelector('#header').style.display = 'block';

			document.querySelector('#content').style.display = 'block';
			document.getElementById('chatButton').style.display = 'block';
			document.getElementById('walletButton').style.display = 'block';
			document.getElementById('login').style.display = 'none';
			/* P.U.T.O. sólo para admin */
			document.getElementById('tokenButton').style.display = 'none';
			isAdmin().then(function (admin) {
				var tokenBtn = document.getElementById('tokenButton');
				if (tokenBtn) tokenBtn.style.display = admin ? 'inline' : 'none';
			}).catch(function () {
				var tokenBtn = document.getElementById('tokenButton');
				if (tokenBtn) tokenBtn.style.display = 'none';
			});

			loadWallet();

			// Gate obligatorio: sin bando no se usa la app completa.
			ensureFactionGate(uid).catch(function (error) {
				console.warn('No se pudo verificar el bando:', error);
			});

			document.dispatchEvent(new CustomEvent('lagrieta:auth-changed', {
				detail: { signedIn: true, uid: uid }
			}));

		} else {
			// Firebase dice "sin sesión". Si el modo tester está activo, no
			// pisamos la UI fake con el estado deslogueado.
			if (isDevAuthActive()) {
				applyDevSignedIn();
				return;
			}
			currentUserId = null;
			document.getElementById('account-details').textContent = "Jugador";
			setNavPlayLabel(false);
			document.querySelector('#bt_user').style.display = 'none';
			document.querySelector('#header').style.display = 'block';

			document.querySelector('#content').style.display = 'block';
			document.querySelector('#profile').style.display = 'none';
			document.getElementById('chatButton').style.display = 'none';
			document.getElementById('tokenButton').style.display = 'none';
			document.getElementById('walletButton').style.display = 'none';
			renderNavBadge({ alignment: null });
			closeFactionGate();

			loadHome();
			if (hasDeepLink()) loadLogin();
			document.dispatchEvent(new CustomEvent('lagrieta:auth-changed', {
				detail: { signedIn: false }
			}));
		}
	}, function (error) {
		console.log(error);
	});
	//reloadHeader();
	if (!isDevAuthActive()) loadHome();
};

window.addEventListener('DOMContentLoaded', function () {
	// Modo tester: ?devAuth=1 en localhost (queda en sessionStorage).
	try {
		var dev = window.LaGrietaDevAuth;
		if (dev && typeof dev.bootstrapFromUrl === 'function') {
			if (dev.bootstrapFromUrl()) {
				dev.patchFirebaseCurrentUser();
			}
		}
	} catch (e) {
		console.warn('devAuth bootstrap:', e);
	}

	// ...determine the list of related URLs for the current page...
	addToCache(['./tos.html', './pp.html']);
	initApp();
	if (isDevAuthActive()) applyDevSignedIn();

	$(function () {
		var header = $(".start-style");
		$(window).scroll(function () {
			var scroll = $(window).scrollTop();

			if (scroll >= 10) {
				header.removeClass('start-style').addClass("scroll-on");
			} else {
				header.removeClass("scroll-on").addClass('start-style');
			}
		});
	});

	// Animation
	$(document).ready(function () {
		$('body.hero-anime').removeClass('hero-anime');
	});

	// Menu On Hover
	$('body').on('mouseenter mouseleave', '.nav-item', function (e) {
		if ($(window).width() > 750) {
			var _d = $(e.target).closest('.nav-item'); _d.addClass('show');
			setTimeout(function () {
				_d[_d.is(':hover') ? 'addClass' : 'removeClass']('show');
			}, 1);
		}
	});

});



//Chat Functions
// Get a reference to the database service
var database = firebase.database();

// Send a new message to the database
function sendMessage(user, text) {
	firebase.database().ref('messages/').push({
		username: user,
		timestamp: Date.now(),
		text: text
	});
}

// Listen for new messages and update the chat
firebase.database().ref('messages/').on('child_added', function (snapshot) {
	var message = snapshot.val();
	appendMessage(message.username, message.text, message.timestamp);
});

// When the send button is clicked, send a new message
$('#sendButton').click(function (e) {
	e.preventDefault();
	var text = $('#messageInput').val().trim(); // remove whitespace from both sides

	// if the message is not empty, send it
	if (text !== "") {
		var user = firebase.auth().currentUser.displayName; // get the current user's name
		sendMessage(user, text);

		// reset the input field
		$('#messageInput').val('');

		// disable the send button
		$('#sendButton').prop('disabled', true);

		// enable the send button after 5 seconds
		setTimeout(function () {
			$('#sendButton').prop('disabled', false);
		}, 5000);  // 5000 milliseconds = 5 seconds
	} else {
		alert('Message cannot be empty');
	}
});

$('#messageInput').on('input', function () {
	var remaining = 255 - $(this).val().length;
	$('#charCount').text(remaining);
});

//Chat append message to modal
function appendMessage(name, message, timestamp) {
	var messageElement = document.createElement('div');
	messageElement.classList.add('chat-message');

	var nameElement = document.createElement('div');
	nameElement.classList.add('chat-name');
	nameElement.textContent = name;

	var textElement = document.createElement('div');
	textElement.classList.add('chat-text');
	textElement.textContent = message;

	// Convert the timestamp from milliseconds to a date string
	var date = new Date(timestamp);
	var dateString = date.toLocaleString();  // Or format it however you like
	// Add a paragraph for the timestamp
	var timestampElement = document.createElement('div');
	timestampElement.classList.add('chat-date');
	timestampElement.textContent = dateString;

	messageElement.appendChild(timestampElement);
	messageElement.appendChild(nameElement);
	messageElement.appendChild(textElement);


	var chatWindow = document.getElementById('chat-window');
	chatWindow.appendChild(messageElement);

	// Scroll to the bottom whenever a new message is added
	chatWindow.scrollTop = chatWindow.scrollHeight;
}

//Mercado Pago Stuff
// Replace YOUR_PUBLIC_KEY with your actual public key
const mp = new MercadoPago((window.MP_PUBLIC_KEY||'TEST-91219d6f-e6d6-4a40-8a7b-14da1bdc99bf'), {
	locale: 'es-AR'
});

// Initialize itemsData with default values
let itemsData = [
	{
		id: "",
		title: "",
		description: "",
		quantity: 1,
		unit_price: 1,
		picture_url: "https://jugandoenlagrieta.web.app/images/wallet-app-icon.png",
		category_id: "",
	},
];

const bricksBuilder = mp.bricks();
const generateRequestBody = (userId, items) => {
	return {
		items,
		purpose: 'wallet_purchase',
		userId,
	};
};

const renderWalletBrick = async (bricksBuilder, userId) => {
	const settings = {
		initialization: {
			redirectMode: 'modal',
		},
		customization: {
			theme: 'default',
			valueProp: 'security_safety',
			customStyle: {
				hideValueProp: true,
				buttonHeight: '48px', // min 48px - max free
				borderRadius: '6px',
				verticalPadding: '16px', // min 16px - max free
				horizontalPadding: '0px', // min 0px - max free
			},
			checkout: {
				theme: {
					elementsColor: '#4287F5', // color hex code
					headerColor: '#4287F5', // color hex code
				},
			},
		},
		callbacks: {
			onReady: () => {
				/*
				Callback called when Brick is ready.
				Here you can hide loadings from your site, for example.
				*/
			},
			onSubmit: (formData) => {
				/*
				Callback called when clicking Wallet Brick
				this is possible because the brick is a button
				at this time of submit, you must create the preference
				*/
				const yourRequestBodyHere = generateRequestBody(userId, itemsData);

				return new Promise((resolve, reject) => {
					fetch('https://us-central1-jugandoenlagrieta.cloudfunctions.net/createPreference', {
						method: 'POST',
						headers: {
							'Content-Type': 'application/json',
						},
						body: JSON.stringify(yourRequestBodyHere),
					})
						.then((response) => response.json())
						.then((response) => {
							// resolve the promise with the ID of the preference
							resolve(response.preference_id);
						})
						.catch((error) => {
							// handle error response when trying to create preference
							reject(error);
						});
				});
			},
		},
	};
	window.walletBrickController = await bricksBuilder.create(
		'wallet',
		'walletBrick_container',
		settings,
	);
};



//Wallet stuff

function loadWallet() {
	const user = firebase.auth().currentUser;

	if (user) {
		const userId = user.uid;
		const userRef = getUsers().doc(userId);

		// Set 100 Soberanos button as default
		document.getElementById('btn100').click();

		// Get current total credits
		userRef.get().then((doc) => {
			if (doc.exists) {
				const userCredits = doc.data().credits || 0;
				document.getElementById('credits_current_total').innerText = `Saldo: ${userCredits}`;
				document.getElementById('current_credit_amount').innerText = `${userCredits}`;
			} else {
				document.getElementById('credits_current_total').innerText = `0`;
				document.getElementById('current_credit_amount').innerText = `0`;
			}
		});

		renderWalletBrick(bricksBuilder, currentUserId);

		const transactionsRef = userRef.collection('transactions');
		transactionsRef.orderBy('timestamp', 'desc').limit(10).get().then((querySnapshot) => {
			$('#transactions').empty();  // Clear old transactions

			if (querySnapshot.size === 0) {
				// No transactions were found, hide the div
				$('#wallet_transactions').hide();
			} else {
				// Transactions were found, show the div
				$('#wallet_transactions').show();
				querySnapshot.forEach((doc) => {
					const transactionData = doc.data();
					const listItem = $('<li></li>')
						.addClass('list-group-item list-group-item-dark')
						.text(`${transactionData.type} ${transactionData.credits} creditos el ${transactionData.timestamp.toDate().toLocaleString()}`);
					$('#transactions').append(listItem);
				});
			}
		});

		loadUserSubscriptions(userId);

	}
}

// Define a function to update the item data for a specific amount
const updateItemData = async (amount) => {

	const doc = await getMainCurrency().get();
	if (!doc.exists) {
		console.log('No such document!');
		return;
	}

	const data = doc.data();
	return [
		{
			id: data.id || '',
			title: amount + ' ' + (data.title || ''),
			description: amount + ' ' + (data.description || ''),
			quantity: amount,
			unit_price: data.unit_price || 0,
			picture_url: data.picture_url || '',
			category_id: data.category_id || '',
		},
	];
};


// Function to update the button styles
function updateButtonStyles(selectedButton) {
	// Get all buttons
	const buttons = document.getElementsByClassName('credload-button');

	// Loop through buttons and update their class
	for (let i = 0; i < buttons.length; i++) {
		if (buttons[i] === selectedButton) {
			buttons[i].className = 'btn btn-success credload-button';
		} else {
			buttons[i].className = 'btn btn-dark credload-button';
		}
	}
}

// Add event listeners to the buttons
document.getElementById('btn100').addEventListener('click', async function () {
	updateButtonStyles(this);
	itemsData = await updateItemData(100);
});
document.getElementById('btn500').addEventListener('click', async function () {
	updateButtonStyles(this);
	itemsData = await updateItemData(500);
});
document.getElementById('btn1000').addEventListener('click', async function () {
	updateButtonStyles(this);
	itemsData = await updateItemData(1000);
});
document.getElementById('btn5000').addEventListener('click', async function () {
	updateButtonStyles(this);
	itemsData = await updateItemData(5000);
});



$('#wallet_transactions-button').click(function (e) {
	$('#wallet_transactions_list').toggle();
});

$('#wallet_subscriptions-button').click(function (e) {
	$('#wallet_subscriptions_list').toggle();
});

function loadUserSubscriptions(userId) {
	const userSubscriptionsRef = getUsers().doc(userId).collection('subscriptions');

	userSubscriptionsRef.get().then(querySnapshot => {
		$('#subscriptions').empty(); // Clear old subscriptions

		if (querySnapshot.size === 0) {
			// No subscriptions were found, hide the div
			$('#wallet_subscriptions').hide();
		} else {
			// Subscriptions were found, show the div
			$('#wallet_subscriptions').show();
			querySnapshot.forEach(doc => {
				displaySubscription(doc.data());
			});
		}
	}).catch(error => {
		console.error("Error fetching user subscriptions: ", error);
	});
}

function displaySubscription(subscription) {
	const subscriptionList = document.getElementById('subscriptions');
	const subscriptionItem = document.createElement('li');
	subscriptionItem.className = 'list-group-item list-group-item-dark';

	const reasonSpan = document.createElement('span');
	reasonSpan.textContent = `Plan: ${subscription.reason} `;

	const statusSpan = document.createElement('span');
	statusSpan.textContent = `Status: ${subscription.status} `;

	const amountSpan = document.createElement('span');
	amountSpan.textContent = `Monto: ${subscription.auto_recurring.currency_id} ${subscription.auto_recurring.transaction_amount} `;

	const unsubscribeBtn = document.createElement('button');
	unsubscribeBtn.textContent = 'CANCELAR';
	unsubscribeBtn.className = 'btn btn-danger btn-sm float-right mr-2'; // Smaller button
	unsubscribeBtn.addEventListener('click', function () {
		unsubscribeFromSubscription(subscription.id);
	});

	const updateSubscriptionBtn = document.createElement('button');
	updateSubscriptionBtn.textContent = 'ACTUALIZAR';
	updateSubscriptionBtn.className = 'btn btn-info btn-sm float-right mr-2'; // Smaller button
	updateSubscriptionBtn.addEventListener('click', function () {
		processSubscriptionPreapproval(subscription.id);
	});

	subscriptionItem.appendChild(reasonSpan);
	subscriptionItem.appendChild(amountSpan);
	subscriptionItem.appendChild(statusSpan);

	if (subscription.status === 'authorized') {
		subscriptionItem.appendChild(unsubscribeBtn);

		const lastChargedAmountSpan = document.createElement('span');
		lastChargedAmountSpan.textContent = `Monto: ${subscription.summarized.last_charged_amount} `;

		const lastChargedDateSpan = document.createElement('span');
		lastChargedDateSpan.textContent = `Fecha: ${new Date(subscription.summarized.last_charged_date).toLocaleDateString()} `;

		const nextPaymentDateSpan = document.createElement('span');
		nextPaymentDateSpan.textContent = `Proximo: ${new Date(subscription.next_payment_date).toLocaleDateString()} `;

		subscriptionItem.appendChild(lastChargedAmountSpan);
		subscriptionItem.appendChild(lastChargedDateSpan);
		subscriptionItem.appendChild(nextPaymentDateSpan);
		subscriptionItem.appendChild(unsubscribeBtn);
	}
	if (subscription.status === 'pending') {
		subscriptionItem.appendChild(updateSubscriptionBtn);
	}
	if (subscription.status === 'cancelled') {
		//btn delete subscription from firebase
	}
	if (subscription.status === 'paused') {
		subscriptionItem.appendChild(updateSubscriptionBtn);
	}
	subscriptionList.appendChild(subscriptionItem);
}


function unsubscribeFromSubscription(subscriptionId) {
	const unsubscribeFunction = firebase.functions().httpsCallable('unsubscribeSubscription');
	unsubscribeFunction({ subscriptionId: subscriptionId })
		.then((result) => {
			console.log("Subscription cancelled:", result.data);
			const userId = firebase.auth().currentUser.uid;
			loadUserSubscriptions(userId); // Reload subscriptions to reflect the changes
		})
		.catch(error => {
			console.error("Error unsubscribing: ", error);
		});
}


function processSubscriptionPreapproval(subscriptionId) {
	const updateFunction = firebase.functions().httpsCallable('callProcessSubscriptionPreapproval');
	updateFunction({ subscriptionId: subscriptionId })
		.then((result) => {
			console.log("Subscription updated:", result.data);
			const userId = firebase.auth().currentUser.uid;
			loadUserSubscriptions(userId); // Reload subscriptions to reflect the changes
		})
		.catch(error => {
			console.error("Error updating subscription: ", error);
		});
}




// Token generation stuff **** 
$(document).ready(function () {
	const generateTokenButton = $('#generateTokenButton');
	const tokenBadge = $('#tokenBadge');
	const fillBar = $('#fillBar');
	const countdownValues = $('#countdown .values');
	const countdownSetValues = $('#countdown_set');
	const tokenList = $('#tokenList ul');
	const cooldownInput = $('#cooldownInput');

	const generateTokenFunction = firebase.functions().httpsCallable('generateCustomToken');

	function loadPreviousToken() {
		const token = localStorage.getItem('userToken');
		const expiration = localStorage.getItem('tokenExpiration');
		if (token && expiration && Date.now() < Number(expiration)) {
			tokenBadge.text(token);
			const remainingTime = Number(expiration) - Date.now();
			countdownValues.show();
			startCooldown(remainingTime);
			generateTokenButton.hide();
			countdownSetValues.hide();
			tokenBadge.show();
		} else {
			generateTokenButton.show();
			countdownValues.hide();
			countdownSetValues.show();
			tokenBadge.hide();
		}
	}

	function startCooldown(duration) {
		countdownValues.show();
		let startTime = Date.now();
		let interval = setInterval(() => {
			let elapsedTime = Date.now() - startTime;
			let remainingTime = duration - elapsedTime;
			let percentage = (remainingTime / duration) * 100;

			fillBar.width(`${percentage}%`);
			countdownValues.html(formatTime(remainingTime));

			if (remainingTime <= 0) {
				clearInterval(interval);
				fillBar.width('0%');

				tokenBadge.text("Expirado");
				tokenBadge.removeClass('badge-success').addClass('badge-secondary');
				tokenBadge.hide();

				generateTokenButton.prop('disabled', false);
				generateTokenButton.text("GENERAR CODIGO");
				generateTokenButton.show();

				countdownSetValues.show();
				countdownValues.hide();
			}
		}, 1000); // Update every second
	}

	function formatTime(milliseconds) {
		const seconds = Math.floor(milliseconds / 1000);
		const formattedSeconds = String(seconds % 60).padStart(2, '0');
		const formattedMinutes = String(Math.floor(seconds / 60)).padStart(2, '0');
		return `${formattedMinutes}:${formattedSeconds}`;
	}

	function addTokenToHistory(token, creationDate, expirationDate) {
		const tokenItem = `<li><strong>${token}</strong> - Activo desde ${creationDate} hasta ${expirationDate}</li>`;
		tokenList.prepend(tokenItem);
	}

	generateTokenButton.on('click', function () {
		generateTokenButton.prop('disabled', true).text("GENERANDO...");
		//generateTokenButton.hide();
		countdownSetValues.hide();

		const cooldownTime = parseInt(cooldownInput.val()) * 1000;

		generateTokenFunction({ cooldownTime: cooldownTime }).then(result => {
			const token = result.data.token;
			tokenBadge.show();
			tokenBadge.text(token).removeClass('badge-danger badge-secondary').addClass('badge-success');

			const creationDate = new Date().toLocaleString();
			const expirationDate = new Date(Date.now() + cooldownTime).toLocaleString();

			localStorage.setItem('userToken', token);
			localStorage.setItem('tokenExpiration', Date.now() + cooldownTime);

			startCooldown(cooldownTime);
			addTokenToHistory(token, creationDate, expirationDate);
		}).catch(error => {
			console.error("Error generating token:", error);
			tokenBadge.text("ERROR")
				.removeClass('badge-success badge-secondary').addClass('badge-danger');
		}).finally(() => {
			generateTokenButton.hide();
		});
	});

	loadPreviousToken();
});

var timer = new easytimer.Timer();
timer.addEventListener('secondsUpdated', function (e) {
	countdownValues.html(timer.getTimeValues().toString());
});

timer.addEventListener('targetAchieved', function (e) {
	countdownValues.html('Codigo expirado, genere uno nuevo.');
	tokenBadge.hide();
	generateTokenButton.show();
});

// **** END
