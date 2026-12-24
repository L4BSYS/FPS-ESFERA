// influenceClient.js
//
// Puente entre los juegos y la línea temporal global de La Grieta.
// Cualquier juego que cargue este script puede reportar su mejor score y
// empujar influencia al bando del jugador.
//
// Requiere Firebase web SDK v8 ya inicializado (app/auth/firestore/functions).
// La escritura real la hace la Cloud Function reportGameScore: el cliente
// nunca toca influence/current ni los scores acreditados.

(function (global) {
    'use strict';

    // Debe coincidir con functions/index.js (INFLUENCE_GAMES).
    var GAMES = {
        intro: {
            id: 'intro',
            label: 'CheMario',
            weight: 0.01,
            maxScore: 100000000
        },
        fps: {
            id: 'fps',
            label: 'FPS Conurbano',
            weight: 0.01,
            maxScore: 100000000
        }
    };

    function firestore() {
        return firebase.firestore();
    }

    function currentUser() {
        try {
            return firebase.auth().currentUser;
        } catch (e) {
            return null;
        }
    }

    function gameById(gameId) {
        return GAMES[String(gameId || '').toLowerCase()] || null;
    }

    /**
     * Reporta el score de una partida. Es idempotente: sólo acredita mejoras.
     *
     * @param {string} gameId Id del juego (intro, fps).
     * @param {number} score Puntaje crudo de la partida.
     * @param {object} meta Datos extra para el leaderboard.
     * @return {Promise<object>} Resultado de la Cloud Function.
     */
    function report(gameId, score, meta) {
        var game = gameById(gameId);
        if (!game) {
            return Promise.reject(new Error('Juego desconocido: ' + gameId));
        }
        if (!currentUser()) {
            return Promise.reject(new Error('Necesitás iniciar sesión.'));
        }
        if (!global.firebase || !firebase.functions) {
            return Promise.reject(new Error('Firebase Functions no disponible.'));
        }
        var value = Math.max(0, Math.min(game.maxScore, Number(score) || 0));
        return firebase.functions().httpsCallable('reportGameScore')({
            gameId: game.id,
            score: value,
            meta: meta || {}
        }).then(function (result) {
            return result.data || {};
        });
    }

    /**
     * Lee la línea temporal global.
     *
     * @return {Promise<object>} Documento influence/current.
     */
    function getInfluence() {
        return firestore().collection('influence').doc('current').get()
            .then(function (doc) {
                return doc.exists ? doc.data() : {};
            });
    }

    /**
     * Lee los totales de un juego.
     *
     * @param {string} gameId Id del juego.
     * @return {Promise<object>} Documento de totales.
     */
    function getGameTotals(gameId) {
        return firestore().collection('gameScores').doc(gameId)
            .collection('totals').doc('current').get()
            .then(function (doc) {
                return doc.exists ? doc.data() : {};
            });
    }

    /**
     * Lee el mejor score del jugador actual en un juego.
     *
     * @param {string} gameId Id del juego.
     * @return {Promise<object>} Documento del jugador o null.
     */
    function getMyBest(gameId) {
        var user = currentUser();
        if (!user) return Promise.resolve(null);
        if (String(gameId).toLowerCase() === 'intro') {
            // CheMario guarda su histórico en game/intro/scores.
            return firestore().collection('game').doc('intro')
                .collection('scores').doc(user.uid).get()
                .then(function (doc) {
                    if (!doc.exists) return null;
                    var data = doc.data() || {};
                    if (data.bestScore == null && data.score != null) {
                        data.bestScore = data.score;
                    }
                    return data;
                });
        }
        return firestore().collection('gameScores').doc(gameId)
            .collection('scores').doc(user.uid).get()
            .then(function (doc) {
                return doc.exists ? doc.data() : null;
            });
    }

    global.LaGrietaInfluence = {
        GAMES: GAMES,
        report: report,
        getInfluence: getInfluence,
        getGameTotals: getGameTotals,
        getMyBest: getMyBest,
        gameById: gameById
    };
})(window);
