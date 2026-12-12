// Function to draw the timer on the canvas
function drawTimer() {
    ctx.font = 'bold 24px edunline';
    ctx.fillStyle = 'white';
    ctx.fillText('Tiempo: ' + elapsedTime + ' seg.', size.canvas.w / 2 - 80, size.canvas.h / 2 + 20);
}
// Function to draw the score on the canvas
function drawScore() {
    ctx.font = 'bold 24px edunline';
    ctx.fillStyle = 'white';
    ctx.fillText('Puntaje: ' + score, size.canvas.w / 2 - 80, size.canvas.h / 2);
}

// Salir de CheMario y volver a La Grieta. Cuando el juego corre dentro del
// shell del sitio cierra el overlay; abierto solo, vuelve a la home.
function exitToSite() {
    try {
        if (window.parent && window.parent !== window &&
            window.parent.LaGrietaApp &&
            typeof window.parent.LaGrietaApp.closeFps === 'function') {
            window.parent.LaGrietaApp.closeFps();
            return;
        }
    } catch (e) {}
    try { window.location.href = '../../index.html'; } catch (e) {}
}

function hideMenus() {
    hideStartMenu()
    hideGameOver()
}

// Main menu

var button;
if (button = document.getElementById("button-play")) {
    button.addEventListener('click', function (event) {
        //current_level = levels[0];
        restartGame();
        //loadProgress(); // Load saved progress
        //startGame();
    }, false);

    button.addEventListener('mouseover', function (event) {
        //current_level = levels[0];
        //load_level();
    }, false);
}


var start_menu = document.getElementById("game-menu");
var gameover_menu = document.getElementById("game-over");
var scoreboard_menu = document.getElementById("scoreboard");
var pause_menu = document.getElementById("pause-menu");

function showStartMenu() {
    hideControls()
    start_menu.style.visibility = "visible";
    start_menu.style.display = "block";
    scoreboard_menu.style.visibility = "visible";
}

function hideStartMenu() {
    start_menu.style.visibility = "hidden";
    start_menu.style.display = "none";
    scoreboard_menu.style.visibility = "hidden";
}


// Gameover menu

document.getElementById("button-restart").addEventListener('click', function (event) {
    restartGame();
}, false);

var buttonMenu = document.getElementById("button-menu");
if (buttonMenu) {
    buttonMenu.addEventListener('click', function (event) {
        initGame();
    }, false);
}

var buttonResume = document.getElementById("button-resume");
if (buttonResume) {
    buttonResume.addEventListener('click', function (event) {
        resumeGame();
    }, false);
}

var buttonPauseMenu = document.getElementById("button-pause-menu");
if (buttonPauseMenu) {
    buttonPauseMenu.addEventListener('click', function (event) {
        initGame();
    }, false);
}

var buttonExitMenu = document.getElementById("button-exit-menu");
if (buttonExitMenu) {
    buttonExitMenu.addEventListener('click', function (event) {
        exitToSite();
    }, false);
}

var buttonExitPause = document.getElementById("button-exit-pause");
if (buttonExitPause) {
    buttonExitPause.addEventListener('click', function (event) {
        exitToSite();
    }, false);
}

var buttonExitGame = document.getElementById("button-exit-game");
if (buttonExitGame) {
    buttonExitGame.addEventListener('click', function (event) {
        exitToSite();
    }, false);
}

document.getElementById("button-tienda").addEventListener('click', function (event) {
    window.location.href = "level_editor.html";
}, false);

document.getElementById("login-link").addEventListener('click', function (event) {
    window.open("https://jugandoenlagrieta.web.app/", "_blank");
}, false);



function showPauseMenu() {
    if (!pause_menu) return;
    pause_menu.style.visibility = "visible";
    pause_menu.style.display = "block";
}

function hidePauseMenu() {
    if (!pause_menu) return;
    pause_menu.style.visibility = "hidden";
    pause_menu.style.display = "none";
}

function showGameOver() {
    hideControls();
    hidePauseMenu();
    gameover_menu.style.visibility = "visible";
    gameover_menu.style.display = "block";
    scoreboard_menu.style.visibility = "visible";
    
    clearInterval(timerInterval); // Stop the timer
    // Additional game over logic
    ctx.clearRect(0, 0, size.canvas.w, size.canvas.h);
    ctx.font = 'bold 33px edunline';
    ctx.fillStyle = 'white';
    ctx.fillText('JUEGO TERMINADO', size.canvas.w / 2 - 150, size.canvas.h / 2 - 20);
    drawTimer(); // Call the drawTimer function here
    drawScore();
}

function hideGameOver() {
    gameover_menu.style.visibility = "hidden";
    gameover_menu.style.display = "none";
    scoreboard_menu.style.visibility = "hidden";
    // El desglose de influencia es por run: no debe quedar pegado.
    var breakdown = document.getElementById('influence-breakdown');
    if (breakdown) {
        breakdown.innerHTML = '';
        breakdown.style.display = 'none';
    }
}
