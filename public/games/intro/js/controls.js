// Keyboard, gamepad and touch controls.

var inputSources = {
    keyboard: { left: false, right: false, up: false, down: false },
    touch: { left: false, right: false, up: false, down: false },
    gamepad: { left: false, right: false, up: false, down: false }
};

var controlsRegistered = false;
var gamepadInterval = null;
var gamepadStartWasPressed = false;
var gamepadAWasPressed = false;
var upWasDown = false;
var jumpRequestedAt = 0;

function nowMs() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
}

function refreshHeld() {
    held.left = inputSources.keyboard.left || inputSources.touch.left || inputSources.gamepad.left;
    held.right = inputSources.keyboard.right || inputSources.touch.right || inputSources.gamepad.right;
    held.down = inputSources.keyboard.down || inputSources.touch.down || inputSources.gamepad.down;

    var upDown = inputSources.keyboard.up || inputSources.touch.up || inputSources.gamepad.up;
    if (upDown && !upWasDown) {
        jumpRequestedAt = nowMs();
    }
    upWasDown = upDown;
    held.up = upDown;
}

// True while the action is physically held (used for variable jump height).
function isActionDown(action) {
    return !!(inputSources.keyboard[action] || inputSources.touch[action] || inputSources.gamepad[action]);
}

function is_touch_device() {
    return (navigator.maxTouchPoints || 0) > 0 ||
        ('ontouchstart' in window) ||
        (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}

function preventDefault(event) {
    if (event.cancelable) event.preventDefault();
}

// Prevent page scrolling / pull-to-refresh while playing. Don't block
// touchstart, otherwise the pause and fullscreen buttons stop receiving taps.
function disable_default_touch() {
    document.body.addEventListener('touchmove', preventDefault, { passive: false });
}

// re-enable touch events for menu
function enable_default_touch() {
    document.body.removeEventListener('touchmove', preventDefault, false);
}

function hideControls() {
    var pad = document.getElementById("pad-controls");
    if (pad) pad.style.visibility = "hidden";
    document.body.classList.remove('touch-playing');
    document.body.classList.remove('game-running');
    enable_default_touch();
}

function showControls() {
    if (is_touch_device()) {
        var pad = document.getElementById("pad-controls");
        if (pad) pad.style.visibility = "visible";
        document.body.classList.add('touch-playing');
        disable_default_touch();
    }
}

function clearInputs() {
    ['keyboard', 'touch', 'gamepad'].forEach(function (source) {
        inputSources[source].left = false;
        inputSources[source].right = false;
        inputSources[source].up = false;
        inputSources[source].down = false;
    });
    document.querySelectorAll('#pad-controls .pressed').forEach(function (element) {
        element.classList.remove('pressed');
    });
    upWasDown = false;
    refreshHeld();
}

var gameKeys = {
    37: 'left', 38: 'up', 39: 'right', 40: 'down',
    65: 'left', 68: 'right', 87: 'up', 83: 'down',
    32: 'up'
};

function registerControls() {
    if (controlsRegistered) return;
    controlsRegistered = true;

    window.addEventListener('keydown', function (e) {
        if (e.target && /^(input|textarea|select)$/i.test(e.target.tagName)) return;

        // Enter starts the game from the main menu / restarts after game over.
        if ((e.keyCode === 13 || e.keyCode === 32) && !gameStarted) {
            var playButton = document.getElementById('button-play');
            var menu = document.getElementById('game-menu');
            var gameOverMenu = document.getElementById('game-over');
            if (playButton && menu && menu.style.display !== 'none') {
                e.preventDefault();
                playButton.click();
                return;
            }
            if (gameOverMenu && gameOverMenu.style.display === 'block') {
                e.preventDefault();
                restartGame();
                return;
            }
        }

        if (e.keyCode === 27 || e.keyCode === 80) { // Escape / P
            e.preventDefault();
            if (typeof togglePause === 'function') togglePause();
            return;
        }

        if (e.keyCode === 82) { // R: restart
            e.preventDefault();
            if (typeof gameStarted !== 'undefined' && gameStarted &&
                window.confirm('Reiniciar la partida desde el nivel 1?')) {
                restartGame();
            }
            return;
        }

        var action = gameKeys[e.keyCode];
        if (!action) return;

        e.preventDefault();
        if (e.repeat) return;
        inputSources.keyboard[action] = true;
        refreshHeld();
    }, false);

    window.addEventListener('keyup', function (e) {
        var action = gameKeys[e.keyCode];
        if (!action) return;
        if (e.target && /^(input|textarea|select)$/i.test(e.target.tagName)) return;
        e.preventDefault();
        inputSources.keyboard[action] = false;
        refreshHeld();
    }, false);

    // Avoid keys getting stuck when the window loses focus.
    window.addEventListener('blur', clearInputs, false);
    window.addEventListener('pagehide', clearInputs, false);

    document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
            clearInputs();
            if (typeof gameStarted !== 'undefined' && gameStarted &&
                typeof gamePaused !== 'undefined' && !gamePaused &&
                typeof togglePause === 'function') {
                togglePause();
            }
        }
    }, false);

    bindTouchControls();
    bindHudButtons();

    if (navigator.getGamepads) {
        window.addEventListener('gamepadconnected', function () {
            document.body.classList.add('gamepad-connected');
        }, false);
        window.addEventListener('gamepaddisconnected', function () {
            document.body.classList.remove('gamepad-connected');
        }, false);
    }

    window.clearInterval(gamepadInterval);
    gamepadInterval = setInterval(pollGamepad, 1000 / 60);
}

function bindTouchControls() {
    var mappings = [
        ['control-left', 'left'],
        ['control-right', 'right'],
        ['control-up', 'up'],
        ['control-down', 'down']
    ];

    mappings.forEach(function (mapping) {
        var element = document.getElementById(mapping[0]);
        if (!element) return;
        var action = mapping[1];

        function press(event) {
            event.preventDefault();
            if (element.setPointerCapture && event.pointerId !== undefined) {
                try { element.setPointerCapture(event.pointerId); } catch (err) { }
            }
            inputSources.touch[action] = true;
            element.classList.add('pressed');
            refreshHeld();
        }

        function release(event) {
            if (event) event.preventDefault();
            inputSources.touch[action] = false;
            element.classList.remove('pressed');
            refreshHeld();
        }

        element.addEventListener('pointerdown', press, false);
        element.addEventListener('pointerup', release, false);
        element.addEventListener('pointercancel', release, false);
        element.addEventListener('lostpointercapture', release, false);
        element.addEventListener('contextmenu', preventDefault, false);
    });
}

function bindHudButtons() {
    var pauseButton = document.getElementById('button-pause-game');
    if (pauseButton) {
        pauseButton.addEventListener('click', function (event) {
            event.preventDefault();
            if (typeof togglePause === 'function') togglePause();
        }, false);
    }

    var fullscreenButton = document.getElementById('button-fullscreen');
    if (fullscreenButton) {
        fullscreenButton.addEventListener('click', function (event) {
            event.preventDefault();
            toggleFullscreen();
        }, false);
    }
}

function toggleFullscreen() {
    var element = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        if (element.requestFullscreen) {
            element.requestFullscreen().catch(function () { });
        } else if (element.webkitRequestFullscreen) {
            element.webkitRequestFullscreen();
        }
    } else {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
        }
    }
}

function pollGamepad() {
    var pads = navigator.getGamepads ? navigator.getGamepads() : [];
    var pad = null;
    for (var i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i].connected) {
            pad = pads[i];
            break;
        }
    }

    var gp = inputSources.gamepad;

    if (!pad) {
        gp.left = gp.right = gp.up = gp.down = false;
        gamepadStartWasPressed = false;
        gamepadAWasPressed = false;
        refreshHeld();
        return;
    }

    var deadzone = 0.35;
    var axisX = pad.axes[0] || 0;
    var axisY = pad.axes[1] || 0;

    function pressed(index) {
        return !!(pad.buttons[index] && pad.buttons[index].pressed);
    }

    gp.left = pressed(14) || axisX < -deadzone;
    gp.right = pressed(15) || axisX > deadzone;
    gp.up = pressed(0) || pressed(12) || pressed(3); // A / Cross, D-pad up, Y
    gp.down = pressed(13) || pressed(1) || axisY > deadzone; // D-pad down, B
    refreshHeld();

    var startPressed = pressed(9) || pressed(8);
    if (startPressed && !gamepadStartWasPressed && typeof togglePause === 'function') {
        togglePause();
    }
    gamepadStartWasPressed = startPressed;

    // Start / restart with the A button when a menu is visible.
    var aPressed = pressed(0);
    if (aPressed && !gamepadAWasPressed && typeof gameStarted !== 'undefined' && !gameStarted) {
        var playButton = document.getElementById('button-play');
        var menu = document.getElementById('game-menu');
        var gameOverMenu = document.getElementById('game-over');
        if (playButton && menu && menu.style.display !== 'none') {
            playButton.click();
        } else if (gameOverMenu && gameOverMenu.style.display === 'block') {
            restartGame();
        }
    }
    gamepadAWasPressed = aPressed;
}

// Register keyboard/gamepad from the start so they work on the main menu too.
window.addEventListener('load', function () {
    registerControls();
}, false);
