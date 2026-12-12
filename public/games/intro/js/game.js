var canvas = document.getElementById("game");
var ctx = canvas.getContext("2d");

var ticks = 0;
var spriteMap = new Image;
var actors;
var items;
var debug = false;

// default theme and level
var theme = 'suse'
var current_level = levels[0];
var current_level_index = 0; // Index of the current level
var checkpoint_level = 0;

// Add this variable to track the game state
var gamePaused = false;
var gameStarted = false;
var gameInterval;
var score = 0;
var kills = 0;

// Variable to track if the current run should be saved
var saveCurrentRun = false;

// Add these variables at the top of your script
var gameStartTime;
var timerInterval;
var elapsedTime = 0;
var pausedAt = 0;

// position displayed level
var scroll_x = 0;
var scroll_y = 0;
// scroll position at the beginning of the game loop
var scroll_x_start = 0;
// 5 free lines on top, 13 lines of level content
var line_offset_y = 5;
var level_height_px = 0;

// jump feel helpers
var jumpBufferUntil = 0;
var lastGroundedTime = 0;
var lastProgressSave = 0;
var lastSavedProgress = '';

var held = { left: false, right: false, up: false, down: false };
var collisionMap;

// fps measurement
var filterStrength = 20;
var frameTime = 0, lastLoop = new Date, thisLoop;


// speed, gravity parameters
var speed = {
    player: {
        velocity_x: 1.5,
        velocity_x_jump: 1.5,
        velocity_y: 25,
        gravity: 2,
        friction: 0.8,
        speed_limit_y: 25
    },
    fps: 30
}

// size details
var size = {
    tile: { // size of tiles
        source: { w: 16, h: 16 },
        target: { w: 32, h: 32 }
    },
    tiles: { // number of tiles
        target: { w: 1, h: 1 } // this is set dynamically depending on the canvas size
    },
    canvas: { w: 1, h: 1 } // the canvas size is read from the actual html
};

var yellow_spacer = 1;

player = {
    pos: { x: 0, y: 0 },
    sprite: { x: 0, y: 32 },
    source_size: { w: 32, h: 32 },
    target_size: { w: 32, h: 32 },
    speed: { x: 0, y: 0 },
    spriteMap: new Image,
    lives: 3
};


String.prototype.replaceAt = function (index, characters) {
    return this.substr(0, index) + characters + this.substr(index + characters.length);
}

Number.prototype.inRange = function (a, b) {
    var n = +this;
    return (n >= a && n <= b);
};


function updateCamera() {
    var max_scroll_y = Math.max(0, level_height_px - size.canvas.h);
    if (max_scroll_y <= 0) {
        scroll_y = 0;
        return;
    }
    var target = player.pos.y + player.target_size.h / 2 - size.canvas.h / 2;
    scroll_y = Math.max(0, Math.min(max_scroll_y, target));
}

function drawLevel() {

    // clear the canvas before repainting
    ctx.clearRect(0, 0, size.canvas.w, size.canvas.h);
    collisionMap = [];

    if (scroll_x < 0) {
        scroll_x = 0;
    }
    var max_scroll_x = Math.max(0, current_level.width - size.canvas.w);
    if (scroll_x > max_scroll_x) {
        scroll_x = max_scroll_x;
    }
    scroll_x_start = scroll_x;
    // first tile to display:
    var index_x_start = scroll_x / size.tile.target.w
    var offset_x = scroll_x % size.tile.target.w
    // last tile to show
    var index_x_max = index_x_start + size.tiles.target.w + yellow_spacer

    current_level.level.forEach(function (linecontent, index_y) {
        index_y += line_offset_y;
        for (var index_x = index_x_start; index_x < index_x_max; index_x++) {
            var object = getLevelObject(linecontent.charAt(index_x), index_x, index_y);
            if (object) {
                object.x = index_x * size.tile.target.w - offset_x
                object.y = index_y * size.tile.target.h

                var screen_x = object.x - index_x_start * size.tile.target.w
                var screen_y = object.y - scroll_y

                // workaround failed local image load
                if (object.sprite.src) {
                    ctx.drawImage(object.sprite, screen_x, screen_y)
                } else {
                    ctx.drawImage(spriteMap,
                        object.sx * (size.tile.source.w + yellow_spacer) + 0.5,
                        object.sy * (size.tile.source.h + yellow_spacer) + 0.5,
                        size.tile.source.w - 0.8,
                        size.tile.source.h - 0.8,
                        screen_x, screen_y,
                        size.tile.target.w, size.tile.target.h)
                }

                if (object.type == 'enemy' || object.type == 'coin' || object.type == 'extra_life') {
                    items.push(cloneBlock(object));
                    replaceLevelSprite(index_x, index_y - line_offset_y, " ");
                } else {
                    if (object.collide) {
                        collisionMap.push(cloneBlock(object));
                    }
                    if (object.type == 'hidden_block') {
                        // Draw a transparent part at the hidden block position
                        ctx.clearRect(screen_x, screen_y, size.tile.target.w, size.tile.target.h);
                    }
                }
            }
        }
    }
    );
}

// update position of characters, collision detection
function updateCharacters() {

    actors.forEach(function (actor) {

        var now = (window.performance && performance.now) ? performance.now() : Date.now();

        if (actor.speed.y == 0) {
            if (held.left && actor.speed.y == 0) {
                actor.speed.x -= speed.player.velocity_x;
            } else if (held.right && actor.speed.y == 0) {
                actor.speed.x += speed.player.velocity_x;
            }
        } else {
            if (held.left) {
                actor.speed.x -= speed.player.velocity_x_jump;
            } else if (held.right) {
                actor.speed.x += speed.player.velocity_x_jump;
            }
        }

        // Jump buffering + coyote time: forgiving controls on keyboard, touch and gamepad.
        if (typeof jumpRequestedAt !== 'undefined' && jumpRequestedAt &&
            jumpRequestedAt !== actor.lastJumpRequest) {
            actor.lastJumpRequest = jumpRequestedAt;
            jumpBufferUntil = now + 140;
        }
        var canJump = actor.grounded || (now - lastGroundedTime < 110);
        if (jumpBufferUntil && now <= jumpBufferUntil && canJump) {
            sound_jump();
            actor.speed.y -= speed.player.velocity_y;
            actor.grounded = false;
            lastGroundedTime = -1000;
            jumpBufferUntil = 0;
        }

        // Short jump when the jump button is released early.
        if (actor.speed.y < -8 && typeof isActionDown === 'function' && !isActionDown('up')) {
            actor.speed.y = -8;
        }

        animate_actor(actor);

        // apply gravity.
        actor.speed.y += speed.player.gravity;
        if (Math.abs(actor.speed.x) < 0.8) actor.speed.x = 0;
        if (Math.abs(actor.speed.y) < 0.1) actor.speed.y = 0;

        // apply speed limit when falling down
        if (actor.speed.y > speed.player.speed_limit_y) {
            actor.speed.y = speed.player.speed_limit_y
        }

        actor.pos.x += actor.speed.x;
        actor.pos.y += actor.speed.y;

        // block on level edge
        if (actor.pos.x < 0) {
            actor.pos.x = 0;
        } else if (actor.pos.x + actor.target_size.w > current_level.width) {
            actor.pos.x = current_level.width - actor.target_size.w;
        }
        // die when falling below the level
        if (actor.pos.y > level_height_px + size.tile.target.h * 2) {
            gameOver();
        }

        actor.grounded = false;

        // add visible items + actors to collision check
        // todo: only add visible items
        collisionMap = collisionMap.concat(items);

        collisionMap.forEach(function (object) {

            var collides = checkCollision(actor, object);

            // apply collision to player movement
            // special actions on collisions
            if (object.solid) {
                if (collides.top) {
                    if (object.type == 'block_coin') {
                        replaceLevelSpriteXY(object.x, object.y, "ß");
                        items.push({ sx: 8, sy: 9, x: object.x, y: (object.y - size.tile.target.h), type: 'coin' });
                        sound_pop();
                    } else if (object.type == 'hidden_block') {
                        replaceLevelSpriteXY(object.x, object.y, "ß");
                        //items.push({ sx:8, sy:9, x:object.x, y:(object.y - size.tile.target.h), type:'coin' });
                    } else {
                        actor.pos.y = object.y + size.tile.target.h;
                        actor.speed.y = 1;
                    }
                } else if (collides.bottom && !object.hasBeenJumpedOn) {
                    // jump on enemy
                    if (object.type == 'enemy') {
                        object.deadly = false
                        object.speed = 0
                        object.sx = object.dead.sx
                        score++;
                        kills++;
                        sound_jump_on_enemy();
                        object.hasBeenJumpedOn = true;
                    }
                    actor.pos.y = object.y - actor.target_size.h;
                    actor.speed.y = 0;
                    actor.grounded = true;
                } else if (collides.right) {
                    actor.pos.x = object.x - actor.target_size.w;
                    actor.speed.x = 0;
                } else if (collides.left) {
                    actor.pos.x = object.x + size.tile.target.w;
                    actor.speed.x = 0;
                }
            }

            // collide from any side
            if (collides.top || collides.bottom || collides.right || collides.left) {
                if (object.deadly == true) {
                    items.push({ sx: 3, sy: 8, x: actor.pos.x, y: actor.pos.y, deadly: false, type: 'dead' });
                    gameOver()
                }
                if (object.type == 'exit') {
                    levelWin()
                }
                if (object.type == 'trampoline') {
                    actor.speed.y < 0 ? actor.speed.y = 0 : true
                    sound_jump()
                    actor.speed.y = -0.5 * actor.speed.y - 25
                    actor.grounded = false;
                }
                if (object.type == 'coin') {
                    items.splice(items.indexOf(object), 1)
                    score++
                    sound_coin()
                }
                if (object.type == 'extra_life') {
                    items.splice(items.indexOf(object), 1)
                    player.lives++
                    sound_extra_life()
                }
            }

        })

        if (actor.grounded) {
            lastGroundedTime = now;
        }

        // move the player when the level is at it's border, else move the level
        if (scroll_x <= 0) {
            if (actor.pos.x > (size.canvas.w / 2)) {
                scroll_x = 1;
            }
        } else if (scroll_x >= current_level.width - size.canvas.w && current_level.width > size.canvas.w) {
            scroll_x = current_level.width - size.canvas.w;
            if (actor.pos.x < current_level.width - (size.canvas.w / 2)) {
                scroll_x = current_level.width - size.canvas.w - 1;
            }
        } else if (current_level.width > size.canvas.w) {
            scroll_x += actor.speed.x;
        }

        // move the player when the level is at its border, else move the level
        // Scroll up when player reaches the top quarter of the viewable level
        // Scroll down when player reaches the bottom quarter of the viewable level


        // apply friction
        actor.speed.x *= speed.player.friction;

    });
}


function checkCollision(actor, object) {
    var collides = { top: false, bottom: false, left: false, right: false };
    // we are below or above an object (use the middle of the actor, with tolerance)
    if ((actor.pos.x + actor.target_size.w / 2).inRange(object.x - 0.25 * size.tile.target.w, object.x + 1.25 * size.tile.target.w)) {
        // check bounce bottom:
        if ((actor.pos.y + actor.target_size.h).inRange(object.y, object.y + size.tile.target.h - 1) && actor.pos.y < object.y) {
            collides.bottom = true;
            // check bounce top:
        } else if (actor.pos.y.inRange(object.y, object.y + size.tile.target.h)) {
            collides.top = true;
        }
    }
    // we are right or left of an object
    if ((actor.pos.y + actor.target_size.h / 2).inRange(object.y - 0.25 * size.tile.target.h, object.y + 1.25 * size.tile.target.h)) {
        // check bounce right
        if ((actor.pos.x + actor.target_size.w).inRange(object.x, object.x + size.tile.target.w)) {
            collides.right = true;
        }
        // check bounce left
        if (actor.pos.x.inRange(object.x, object.x + size.tile.target.w)) {
            collides.left = true;
        }
    }
    return collides;
}


function animate_actor(actor) {
    if (actor.speed.x > 0) {
        actor.sprite.y = actor.source_size.h;
    } else if (actor.speed.x < 0) {
        actor.sprite.y = actor.source_size.h * 3;
    }

    if (actor.speed.y != 0) {
        // TODO: jump image is not aligned here
        actor.sprite.x = actor.source_size.w * 5 + 8;
    } else {
        if (actor.speed.x == 0) {
            actor.sprite.x = 0;
        } else if (actor.sprite.x >= actor.source_size.w * 3) {
            actor.sprite.x = actor.source_size.w;
        } else if (Math.abs(actor.speed.x) > 1 && (ticks % 3 == 0)) {
            actor.sprite.x += actor.source_size.w;
        }
    }
    if (held.down) {
        // todo: ducken
    }
}

// update special items, enemies
function updateElements() {
    items.forEach(function (item) {

        if (item.type == 'enemy') {
            // animate
            //console.log(item); 
            if (ticks % 4 === 0) {
                // animate
                if (item.sx === item.initial.sx) {
                    item.sx = item.walking.sx;
                } else if (item.sx === item.walking.sx) {
                    item.sx = item.initial.sx;
                } else if (item.sx === item.dead.sx) {
                    items.splice(items.indexOf(item), 1);
                    //return; // Skip further movement for dead enemy
                }
            }
            // move
            if (item.speed_x > 0) {
                sprite_collide = getLevelSpriteXY(item.x + size.tile.target.w, item.y)
            } else {
                sprite_collide = getLevelSpriteXY(item.x, item.y)
            }
            sprite_bottom = getLevelSpriteXY(item.x + size.tile.target.w / 2, item.y + size.tile.target.h)
            // turn around on collide or above edge
            if ((blocks[sprite_collide] && blocks[sprite_collide].collide) ||
                (!blocks[sprite_bottom] || !blocks[sprite_bottom].collide || blocks[sprite_bottom].deadly) || item.x <= 0) {
                item.speed_x *= -1
            }
            item.x += item.speed_x

        }
    })

}


function drawControls() {
    if (debug) {
        var actor = actors[0];
        ctx.font = '12px edunline'
        if (actor) {
            ctx.fillText("Player: x/y: " + Math.round(actor.pos.x) + "/" + Math.round(actor.pos.y) +
                ", speed x/y: " + Math.round(actor.speed.x) + "/" + Math.round(actor.speed.y) +
                ", animation sprite x/y: " + actor.sprite.x + '/' + actor.sprite.y, size.tile.target.w, size.tile.target.h + 20);
        }
        ctx.fillText("Scroll: " + Math.round(scroll_x) + "px - tile#: " + Math.round(scroll_x / size.tile.target.w), size.tile.target.w, size.tile.target.h + 40);
        ctx.fillText("Objects: " + (collisionMap.length + items.length), size.tile.target.w, size.tile.target.h + 60);
        ctx.fillText("Fps: " + (1000 / frameTime).toFixed(1), size.tile.target.w, size.tile.target.h + 80)
    }
    ctx.font = 'bold 14px edunline'
    ctx.fillText("Puntaje: " + score, size.tile.target.w, size.tile.target.h);
    ctx.fillText('Tiempo: ' + elapsedTime + 's', size.tile.target.w, size.tile.target.h + 20);
    ctx.fillText(player.lives + " Vidas", size.canvas.w - 3 * size.tile.target.w, size.tile.target.h);
}


function drawActors() {
    actors.forEach(function (actor) {
        ctx.drawImage(
            actor.spriteMap,
            actor.sprite.x,
            actor.sprite.y,
            actor.source_size.w,
            actor.source_size.h,
            actor.pos.x - scroll_x_start,
            actor.pos.y - scroll_y,
            actor.target_size.w,
            actor.target_size.h
        );
    });
}


function drawElements() {
    items.forEach(function (item) {
        ctx.drawImage(
            spriteMap,
            item.sx * (size.tile.source.w + yellow_spacer) + 0.5,
            item.sy * (size.tile.source.h + yellow_spacer) + 0.5,
            size.tile.source.w - 0.8,
            size.tile.source.h - 0.8,
            item.x - scroll_x_start,
            item.y - scroll_y,
            size.tile.target.w,
            size.tile.target.h
        );
    });
}


// Initialize the timer when the game starts
function startTimer() {
    window.clearInterval(timerInterval);
    timerInterval = null;
    gameStartTime = new Date().getTime();
    pausedAt = 0;
    elapsedTime = 0;
}

// The game loop updates the timer; it stops advancing while paused.
function updateTimer() {
    if (gamePaused || !gameStarted) return;
    var currentTime = new Date().getTime();
    elapsedTime = Math.floor((currentTime - gameStartTime) / 1000);
}

// Load saved progress from local storage
function loadProgress() {
    var savedLevel = localStorage.getItem('current_level');
    var savedScore = localStorage.getItem('score');
    var savedLives = localStorage.getItem('lives');
    var killedEnemies = localStorage.getItem('kills');
    var checkpointLevel = localStorage.getItem('checkpoint_level');

    if (savedLevel !== null && savedScore !== null && savedLives !== null && killedEnemies !== null && checkpointLevel !== null) {
        current_level_index = parseInt(savedLevel);
        checkpoint_level = parseInt(checkpointLevel);
        score = parseInt(savedScore);
        player.lives = parseInt(savedLives);
        kills = parseInt(killedEnemies);

        // Check if the game was paused, and if so, pause it again
        if (gamePaused) {
            gamePaused = true;
        }
        if (savedLives <= 0) {
            initGame();
            //restartGame();
        }
    }
}
function saveProgress(force) {
    var state = [current_level_index, checkpoint_level, score, player.lives, kills].join('|');
    var now = new Date().getTime();

    // Writing to localStorage 30 times per second is expensive. Only persist
    // when something changed, and at most twice per second unless forced.
    if (!force) {
        if (state === lastSavedProgress) return;
        if (now - lastProgressSave < 500) return;
    }

    localStorage.setItem('current_level', current_level_index);
    localStorage.setItem('checkpoint_level', checkpoint_level);
    localStorage.setItem('score', score);
    localStorage.setItem('lives', player.lives);
    localStorage.setItem('kills', kills);
    lastSavedProgress = state;
    lastProgressSave = now;
}


// Function to move to the next level
// Snapshot de la run para que el guardado no dependa de globals que cambian
// si el jugador elige bando o reinicia antes de que termine el guardado.
function cheMarioSnapshotRun() {
    return {
        score: score,
        kills: kills,
        lives: player.lives,
        time: elapsedTime,
        level: current_level_index,
        checkpoint: checkpoint_level
    };
}

function moveToNextLevel() {
    // Save the remaining lives before moving to the next level
    saveProgress(true);
    console.log("From Level index:" + current_level_index);
    current_level_index++;
    console.log(" to Level index:" + current_level_index);

    if (current_level_index < levels.length) {
        current_level = levels[current_level_index];
        console.log("Next Level");
        // initializeLevel();
        load_level();
    } else {
        console.log("Final Level - Next Game or Editor to make map");
        pauseGame();
        showGameOver();
        gameStarted = false;
        firebase.auth().onAuthStateChanged(function (user) {
            if (user) {
                // Ask the player if they want to save the current run
                var run = cheMarioSnapshotRun();
                if (confirm("Terminaste el Juego! Queres guardar este puntaje? Solo tu mejor marca mueve la grieta.")) {
                    saveScoreToFirestore(run);
                }
                displayLeaderboard();
            }
        });
        
        // For now, let's just reset to the first level.
        // current_level_index = 0;
        // current_level = levels[current_level_index];
        // initializeLevel();
    }
}

function gameOver() {
    sound_dead();
    saveProgress(true);

    if (--player.lives > 0) {
        respawnPlayer();
    } else {
        console.log("Game Over");
        sound_theme();
        pauseGame();
        showGameOver();
        gameStarted = false;
        firebase.auth().onAuthStateChanged(function (user) {
            if (user) {
                // Ask the player if they want to save the current run
                var run = cheMarioSnapshotRun();
                if (confirm("Queres guardar este puntaje? Solo tu mejor marca mueve la grieta.")) {
                    saveScoreToFirestore(run);
                }
                displayLeaderboard();
            }
        });

        // Reset the variable for the next run
        saveCurrentRun = false;
    }
}

function levelWin() {
    saveProgress(true);
    sound_success();
    // Player has completed the level, move to the next level.
    moveToNextLevel();
    // You can add any additional logic here for level completion.
}

function initializeLevel() {
    // clone the level content so we still have the original for a restart
    current_level.level = current_level.template.slice(0)
    current_level.width = current_level.level[0].length * size.tile.target.w;
    items = []
    collisionMap = []
    actors = [player];
    scroll_y = 0;
    jumpBufferUntil = 0;
    lastGroundedTime = 0;
    player.grounded = false;
    resetPlayer()
    scroll_x = player.pos.x - (document.documentElement.clientWidth - 4) / 2
    theme = current_level.theme
    updateCamera();
}

function resetPlayer() {
    //player.lives = 3
    //score = 0
    player.pos.x = 0
    respawnPlayer();
    saveProgress();
}


// todo: re-spawn player at the closest 'y' to the left
function respawnPlayer() {
    var startpos = getLastLevelSpritePosition('y', player.pos.x);
    checkpoint_level = player.pos.x;
    if (startpos) {
        player.pos.x = startpos.x * size.tile.target.w
        if (player.pos.x >= size.canvas.w / 2) {
            scroll_x = startpos.x * size.tile.target.w - size.canvas.w / 2
        } else {
            scroll_x = 0
        }
        player.pos.y = (startpos.y + line_offset_y) * size.tile.target.h
    } else {
        player.pos.x = 2 * size.tile.target.w
        player.pos.y = 5 * size.tile.target.h
        scroll_x = 0
    }
    player.speed.x = 0
    player.speed.y = 0
    player.grounded = false
    jumpBufferUntil = 0
    updateCamera()
}

function initializeTheme() {
    spriteMap.src = 'themes/' + theme + '/images/game_tiles.png';
    player.spriteMap.src = 'themes/' + theme + '/images/player_sprites.png';
    player.sprite.x = 0
    player.sprite.y = 32
    preload_sounds()
    document.getElementById('game').style.backgroundColor = current_level.background;
    prerenderLevelObjects();
}

function gameLoop() {
    if (gamePaused) return;
    ticks++;
    var thisFrameTime = (thisLoop = new Date) - lastLoop;
    frameTime += (thisFrameTime - frameTime) / filterStrength;
    lastLoop = thisLoop;
    updateCamera();
    drawLevel();
    updateCharacters();
    updateElements();
    updateTimer();
    drawElements();
    drawActors();
    drawControls();
    saveProgress();
}


function initGame() {
    window.clearInterval(gameInterval);
    gameInterval = null;
    window.clearInterval(timerInterval);
    timerInterval = null;
    gameStarted = false;
    gamePaused = false;
    pausedAt = 0;
    elapsedTime = 0;
    hideMenus();
    hideControls();
    hidePauseMenu();
    // draw initial level for menu background
    load_level();
    showStartMenu();
    saveProgress(true);
}

function load_level() {
    initializeLevel()
    initDimensions()
    initializeTheme()
    drawLevel()
}

function initDimensions() {
    // re-sizing
    var canvas = document.getElementById("game");
    var browser_w = document.documentElement.clientWidth
    var browser_h = document.documentElement.clientHeight
    size.canvas.w = browser_w - 4
    size.canvas.h = browser_h - 4
    canvas.width = size.canvas.w
    canvas.height = size.canvas.h
    size.tiles.target.w = size.canvas.w / size.tile.target.w
    size.tiles.target.h = size.canvas.h / size.tile.target.h
    // Align the level to the bottom when there is spare room. On short screens
    // (mobile landscape) the vertical camera takes care of the remaining rows.
    line_offset_y = Math.max(0, Math.floor(size.canvas.h / size.tile.target.h - current_level.level.length));
    level_height_px = (line_offset_y + current_level.level.length) * size.tile.target.h;
    updateCamera();
}

function startGame() {
    hideMenus();
    hidePauseMenu();
    registerControls();
    showControls();
    document.body.classList.add('game-running');
    initializeLevel();
    initDimensions();
    initializeTheme();
    sound_extra_life();
    gamePaused = false; // Resume the game
    gameStarted = true;
    lastGroundedTime = 0;
    jumpBufferUntil = 0;
    if (typeof jumpRequestedAt !== 'undefined') jumpRequestedAt = 0;
    player.lastJumpRequest = 0;
    window.clearInterval(gameInterval);
    lastLoop = new Date;
    gameInterval = setInterval(gameLoop, 1000 / speed.fps);
    startTimer(); // Start the timer
    saveProgress(true);
}

function restartGame() {
    // Reset player lives to the default value
    player.lives = 3;
    score = 0;
    kills = 0;
    current_level_index = 0;
    checkpoint_level = 0;
    jumpBufferUntil = 0;
    lastGroundedTime = 0;

    // A playtest only contains the custom level.
    if (levels.length > 0) current_level = levels[0];

    // Save the progress before restarting the game
    saveProgress(true);

    gamePaused = false; // Resume the game
    window.clearInterval(gameInterval);
    initGame();
    startGame();
}

function pauseGame() {
    if (gamePaused || !gameStarted) return;
    // Stop the game loop
    clearInterval(gameInterval);
    gameInterval = null;
    gamePaused = true;
    pausedAt = new Date().getTime();
    showPauseMenu();
}

function resumeGame() {
    if (!gamePaused || !gameStarted) return;
    // Don't count the pause time in the elapsed timer.
    if (pausedAt) {
        gameStartTime += new Date().getTime() - pausedAt;
        pausedAt = 0;
    }
    gamePaused = false;
    hidePauseMenu();
    window.clearInterval(gameInterval);
    lastLoop = new Date;
    gameInterval = setInterval(gameLoop, 1000 / speed.fps);
}

function togglePause() {
    if (!gameStarted) return;
    if (gamePaused) {
        resumeGame();
    } else {
        pauseGame();
    }
}

function loadPlaytestLevel() {
    try {
        var params = new URLSearchParams(window.location.search);
        if (params.get('playtest') !== '1') return;
        var raw = localStorage.getItem('intro_playtest_level');
        if (!raw) return;
        var playtest = JSON.parse(raw);
        if (!playtest || !playtest.template) return;
        if (!playtest.theme) playtest.theme = 'suse';
        if (!playtest.background) playtest.background = '#5c94fc';
        if (!playtest.name) playtest.name = 'Nivel de prueba';
        levels = [playtest];
        current_level_index = 0;
        checkpoint_level = 0;
        current_level = levels[0];
    } catch (err) {
        console.error('No se pudo cargar el nivel de prueba:', err);
    }
}


window.onload = function () {
    loadPlaytestLevel();
    initGame();
    initDimensions();
    window.addEventListener('pagehide', function () {
        if (typeof player !== 'undefined') saveProgress(true);
    }, false);
}

var resizeTimeout;
window.onresize = function () {
    window.clearTimeout(resizeTimeout);
    resizeTimeout = window.setTimeout(function () {
        if (typeof current_level === 'undefined' || !current_level.level) return;
        initDimensions();
        updateCamera();
        drawLevel();
    }, 150);
}

