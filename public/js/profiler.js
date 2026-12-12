
var QUESTION_SET = [
    { "inverted": false, "facet": "ansiedad", "index": "1", "question": "Me preocupo por las cosas.", "alpha": 0.83, "aspect": "neurosis" },
    { "inverted": true, "facet": "ansiedad", "index": "2", "question": "No me preocupo por cosas pasadas", "alpha": 0.83, "aspect": "neurosis" },
    { "inverted": false, "facet": "hostilidad", "index": "3", "question": "Me enojo fácilmente.", "alpha": 0.88, "aspect": "neurosis" },
    { "inverted": true, "facet": "hostilidad", "index": "4", "question": "No me enojo fácilmente.", "alpha": 0.88, "aspect": "neurosis" },
    { "inverted": false, "facet": "empatia", "index": "5", "question": "Me gusta ayudar a la gente", "alpha": 0.88, "aspect": "actitud" },
    { "inverted": true, "facet": "empatia", "index": "6", "question": "Me jode que me pidan cosas", "alpha": 0.88, "aspect": "actitud" },
    { "inverted": false, "facet": "asertividad", "index": "7", "question": "Me gusta dirigir las cosas", "alpha": 0.88, "aspect": "sociabilidad" },
    { "inverted": true, "facet": "asertividad", "index": "8", "question": "Prefiero seguir ordenes", "alpha": 0.88, "aspect": "sociabilidad" },
    { "inverted": true, "facet": "ansiedad", "index": "9", "question": "El Pasado... PISADO!", "alpha": 0.87, "aspect": "neurosis" },
    { "inverted": false, "facet": "ansiedad", "index": "10", "question": "Siempre estoy alerta.", "alpha": 0.87, "aspect": "neurosis" },
    { "inverted": true, "facet": "orden", "index": "11", "question": "Mi habitación es un quilombo", "alpha": 0.87, "aspect": "conciencia" },
    { "inverted": false, "facet": "orden", "index": "12", "question": "Cada cosa en su lugar.", "alpha": 0.87, "aspect": "conciencia" },
    { "inverted": false, "facet": "imaginacion", "index": "13", "question": "En aprietos?... Algo inventamos!", "alpha": 0.87, "aspect": "mentalidad" },
    { "inverted": true, "facet": "imaginacion", "index": "14", "question": "Mejor algo conocido, que por conocer", "alpha": 0.87, "aspect": "mentalidad" },
    { "inverted": true, "facet": "osades", "index": "15", "question": "Mejor malo conocido, que bueno por conocer.", "alpha": 0.87, "aspect": "mentalidad" },
    { "inverted": false, "facet": "osades", "index": "16", "question": "El que no arriesga, no gana.", "alpha": 0.87, "aspect": "mentalidad" },
    { "inverted": true, "facet": "depresion", "index": "17", "question": "Todo va a estar bien.", "alpha": 0.87, "aspect": "neurosis" },
    { "inverted": false, "facet": "depresion", "index": "18", "question": "Se esta yendo todo a la mierda", "alpha": 0.87, "aspect": "neurosis" },
    { "inverted": true, "facet": "etica", "index": "19", "question": "El fin, justifica los medios.", "alpha": 0.87, "aspect": "conciencia" },
    { "inverted": false, "facet": "etica", "index": "20", "question": "El fin, NO justifica los medios.", "alpha": 0.87, "aspect": "conciencia" },
    { "inverted": true, "facet": "actividad", "index": "21", "question": "Prefiero estar echado y tranquilo.", "alpha": 0.87, "aspect": "sociabilidad" },
    { "inverted": false, "facet": "actividad", "index": "22", "question": "Pajaro que comio, Volo!", "alpha": 0.87, "aspect": "sociabilidad" },
    { "inverted": false, "facet": "modestia", "index": "23", "question": "Ante todo, humildad!", "alpha": 0.87, "aspect": "actitud" },
    { "inverted": true, "facet": "modestia", "index": "24", "question": "Soy el MEJOR! Todo el mundo lo sabe.", "alpha": 0.87, "aspect": "actitud" },
    { "inverted": true, "facet": "iniciativa", "index": "25", "question": "Cualquier bondi me deja bien.", "alpha": 0.87, "aspect": "conciencia" },
    { "inverted": false, "facet": "iniciativa", "index": "26", "question": "Lo más importante es tener INICIATIVA!", "alpha": 0.87, "aspect": "conciencia" },
    { "inverted": true, "facet": "depresion", "index": "27", "question": "Vaso medio lleno.", "alpha": 0.87, "aspect": "neurosis" },
    { "inverted": false, "facet": "depresion", "index": "28", "question": "Vaso medio vacio.", "alpha": 0.87, "aspect": "neurosis" },
    { "inverted": true, "facet": "cautela", "index": "29", "question": "Me gusta andar rapido.", "alpha": 0.87, "aspect": "mentalidad" },
    { "inverted": false, "facet": "cautela", "index": "30", "question": "Paso a paso y con cuidado.", "alpha": 0.87, "aspect": "mentalidad" },
    { "inverted": true, "facet": "disciplina", "index": "31", "question": "Me distraigo fácilmente.", "alpha": 0.87, "aspect": "conciencia" },
    { "inverted": false, "facet": "disciplina", "index": "32", "question": "Focalizado hasta la meta.", "alpha": 0.87, "aspect": "conciencia" },
    { "inverted": true, "facet": "intelecto", "index": "33", "question": "No quiero aprender cosas nuevas.", "alpha": 0.87, "aspect": "mentalidad" },
    { "inverted": false, "facet": "intelecto", "index": "34", "question": "Todos los dias se aprende algo nuevo", "alpha": 0.87, "aspect": "mentalidad" },
    { "inverted": true, "facet": "cordialidad", "index": "35", "question": "Hombre de ojalata, sin emociones.", "alpha": 0.88, "aspect": "sociabilidad" },
    { "inverted": false, "facet": "cordialidad", "index": "36", "question": "Soy como piñon fijo, el alma de la fiesta.", "alpha": 0.88, "aspect": "sociabilidad" },
    { "inverted": false, "facet": "gregarismo", "index": "37", "question": "Cuantos más mejor, fieeeeesta!", "alpha": 0.88, "aspect": "sociabilidad" },
    { "inverted": true, "facet": "gregarismo", "index": "38", "question": "Más de 3 personas y me siento incomodo.", "alpha": 0.88, "aspect": "sociabilidad" },
    { "inverted": true, "facet": "moralidad", "index": "39", "question": "Me gustan los chusmerios y puterio.", "alpha": 0.88, "aspect": "actitud" },
    { "inverted": false, "facet": "moralidad", "index": "40", "question": "Digo las cosas de frente.", "alpha": 0.88, "aspect": "actitud" },
    { "inverted": true, "facet": "orden", "index": "41", "question": "Caos organizado.", "alpha": 0.88, "aspect": "conciencia" },
    { "inverted": false, "facet": "orden", "index": "42", "question": "Prefiero las cosas ordenadas y limpias.", "alpha": 0.88, "aspect": "conciencia" },
    { "inverted": true, "facet": "confianza", "index": "43", "question": "Si es muy grande la limosna, hasta el santo desconfía.", "alpha": 0.88, "aspect": "actitud" },
    { "inverted": false, "facet": "confianza", "index": "44", "question": "Si está en internet debe ser verdad.", "alpha": 0.88, "aspect": "actitud" }
];

var WORDS = {
    "neurosis":
    {
        "lo": "no se enoja fácilmente en situaciones estresantes, relajado, resistente, tranquilo"
        , "hi": "experimenta reacciones emocionales negativas y sentimientos de ansiedad, propenso a preocuparse, se enoja fácilmente"
    }, "ansiedad":
    {
        "lo": "tranquilo, relajado, despreocupado"
        , "hi": "preocupado, aprensivo, tenso"
    }, "hostilidad":
    {
        "lo": "tranquilo, paciente, incluso temperado"
        , "hi": "mecha corta, de mal genio, irritable, intenso"
    }, "actitud":
    {
        "lo": "testarudo, escéptico, competitivo, orgulloso, prefiere la competencia a la cooperación"
        , "hi": "compasivo, dispuesto a complacer, afable, prefiere la cooperación a la competencia y el conflicto"
    }, "empatia":
    {
        "lo": "ignora los sentimientos y las emociones, controlado"
        , "hi": "experimenta emociones profundas y variadas, receptivo"
    }, "sociabilidad":
    {
        "lo": "reservado, formal, serio, tranquilo, prefiere trabajar solo, evita roles de liderazgo directo"
        , "hi": "extrovertido, amigable, asertivo, le gusta trabajar con otros, disfruta de roles de liderazgo directo"
    }, "asertividad":
    {
        "lo": "tranquilo, pasivo, sumiso"
        , "hi": "seguro de sí mismo, asertivo, contundente, dominante"
    }, "conciencia":
    {
        "lo": "espontáneo, desorganizado, prefiere planes flexibles, no le gustan los detalles precisos"
        , "hi": "concienzudo, disciplinado, eficiente, bien organizado, le gustan los detalles precisos, fuerte sentido del deber"
    }, "orden":
    {
        "lo": "desorganizado, descuidado"
        , "hi": "limpio, ordenado, metódico, prolijo"
    }, "mentalidad":
    {
        "lo": "tradicionalista, con los pies en la tierra, práctico, conservador, prefiere las perspectivas tradicionales y la resolución técnica de problemas"
        , "hi": "imaginativo, de mente abierta, experimental, prefiere la resolución de problemas conceptual creativa"
    }, "imaginacion":
    {
        "lo": "práctico, las cosas como son"
        , "hi": "inventivo, original, imaginativo, creativo"
    }, "osades":
    {
        "lo": "prefiere metodos probados, rango estrecho de comportamiento, predecible"
        , "hi": "le gusta probar actividades nuevas y variadas, versátil, atrevido, intrépido"
    }, "depresion":
    {
        "lo": "contento, optimista, esperanzado"
        , "hi": "Pesimista, propenso al descontento"
    }, "etica":
    {
        "lo": "casual, poco confiable, irresponsable"
        , "hi": "etico, de principios, confiable"
    }, "actividad":
    {
        "lo": "sedentario, de ritmo lento, inactivo"
        , "hi": "enérgico, ocupado, de ritmo rápido"
    }, "modestia":
    {
        "lo": "arrogante, presumido"
        , "hi": "humilde, modesto, sin pretensiones"
    }, "iniciativa":
    {
        "lo": "indiferente, complaciente, carece de dirección"
        , "hi": "impulsado por lograr, ambicioso, orientado a objetivos, emprendedor"
    }, "cautela":
    {
        "lo": "apresurado, impaciente, impulsivo"
        , "hi": "piensa cuidadosamente, minucioso, cauteloso"
    }, "disciplina":
    {
        "lo": "carece de autodisciplina, desenfocado, procrastina"
        , "hi": "automotivado, perseverante, completa tareas"
    }, "intelecto":
    {
        "lo": "curiosidad limitada, estrechamente enfocada"
        , "hi": "intelectualmente curioso, tiene muchos intereses, de mente abierta"
    }, "cordialidad":
    {
        "lo": "reservado, fresco, formal"
        , "hi": "amistoso, cariñoso, alegre"
    }, "gregarismo":
    {
        "lo": "solitario, le gusta su propia compañía"
        , "hi": "Gregario, necesita y le gusta la gente"
    }, "moralidad":
    {
        "lo": "cauteloso, vigilado, manipulador, indirecto"
        , "hi": "va de frente, sincero, franco, directo"
    }, "confianza":
    {
        "lo": "tendencia a ser escéptico, sospechoso, cínico, desconfiado"
        , "hi": "cree lo que oye y ve, aceptando, perdonando, confiando"
    }
};

var NUM_QUESTIONS = QUESTION_SET.length
    , QUESTIONS = null
    , elem_question = $('#question')
    , elem_completed = $('#completed')
    , elem_facets = $('#result-facets')
    , elem_words = $('#result-words')
    , CURRENT_QUESTION = 0
    , SCORES = {}, QUESTION_DONE = []
    , ASPECTS = {}
    , FACETS = {}
    , QUESTION_ORDER = []
    , PREVIOUS_QUESTIONS = [];


var aspectFacetsMap = {};

// Loop through the QUESTION_SET array to collect aspects and their facets
for (var i = 0; i < QUESTION_SET.length; i++) {
    var question = QUESTION_SET[i];
    var facet = question.facet;
    var aspect = question.aspect;

    // Check if the aspect exists in the mapping object
    if (!aspectFacetsMap.hasOwnProperty(aspect)) {
        aspectFacetsMap[aspect] = []; // Initialize an empty array for the aspect if not present
    }

    // Add the facet to the corresponding aspect in the mapping object
    if (!aspectFacetsMap[aspect].includes(facet)) {
        aspectFacetsMap[aspect].push(facet); // Add the facet to the aspect's array
    }
}

// Displaying aspects and their corresponding facets
for (var aspect in aspectFacetsMap) {
    if (aspectFacetsMap.hasOwnProperty(aspect)) {
        var facets = aspectFacetsMap[aspect];
        //console.log("Aspect:", aspect);
        //console.log("Facets:", facets.join(", "));
    }
}


function shuffle(a) {
    for (var j, x, i = a.length; i; j = parseInt(Math.random() * i), x = a[--i], a[i] = a[j], a[j] = x);
    return a;
}

function askQuestion() {

    //console.log("Current question index:", CURRENT_QUESTION);
    //console.log("Total questions:", QUESTIONS.length);

    if (CURRENT_QUESTION >= QUESTIONS.length || CURRENT_QUESTION < 0) {
        console.error("Invalid CURRENT_QUESTION index:", CURRENT_QUESTION);
        document.getElementById('answer_box').style.display = 'none';
        document.getElementById('bt_results').style.display = 'block';
        return; // Exit the function to avoid further errors
    }

    var questionObj = QUESTIONS[CURRENT_QUESTION];
    //console.log("Current question object:", questionObj);

    if (!questionObj || questionObj.question === undefined) {
        console.error("No question found or missing question property for index:", CURRENT_QUESTION);
        return; // Exit the function to avoid further errors
    }

    elem_completed.text(CURRENT_QUESTION);
    elem_question.text(questionObj.question);

    animateCSS('#question', 'bounceIn');

    //elem_completed.text(CURRENT_QUESTION);

    if (CURRENT_QUESTION >= NUM_QUESTIONS) {
        $('#message_txt').html("NO HAY MAS PREGUNTAS");
        document.getElementById('answer_box').style.display = 'none';
        document.getElementById('bt_results').style.display = 'none';
        document.getElementById('all-results').style.display = 'block';
        document.getElementById('answer').style.display = 'block';
        return;
    }

    elem_question.text(QUESTIONS[CURRENT_QUESTION].question);
}

var throttleTimer;

function throttle(callback, time) {
    // If there's a pending save, clear it.
    if (throttleTimer) {
        clearTimeout(throttleTimer);
    }

    // Set a new timer.
    throttleTimer = setTimeout(callback, time);
}

function answerQuestion(answer) {
    //console.log("Answering question number:", CURRENT_QUESTION);
    //console.log("Total questions:", QUESTIONS.length);
    var question = QUESTIONS[CURRENT_QUESTION];
    //console.log("Current question:", question);

    if (!question) {
        console.error("No question found for index:", CURRENT_QUESTION);
        return; // Exit the function to avoid further errors
    }

    if (CURRENT_QUESTION >= NUM_QUESTIONS) return;

    var question = QUESTIONS[CURRENT_QUESTION]
        , alpha = question.alpha
        , facet = question.facet
        , aspect = question.aspect
        , inverted = question.inverted;

    if (inverted) answer = -answer;


    //Redonear resultados. anwser x alpha limitar decimales
    var facet_value = answer.toFixed(5);

    var aspect_result = answer * alpha;
    var aspect_value = aspect_result.toFixed(5);

    SCORES[facet].push(facet_value);
    SCORES[aspect].push(aspect_value);

    QUESTION_DONE.push(+QUESTIONS[CURRENT_QUESTION].index);
    buildResults();
    $('#progress-box').val(showProgress()).select();
    PREVIOUS_QUESTIONS.push([aspect, facet]);
    CURRENT_QUESTION += 1;
    askQuestion();

    // After answering a question, check if buttons and results need to be displayed
    displayButtonsAndResults();

    // Throttle the save operation to once every 2000 milliseconds (2 seconds)
    throttle(function () {
        saveProfilerDataToFirestore(); // Call your save function
    }, 2000);

}

function begin() {
    var facets = {};

    //$('#all-results').toggle();

    QUESTIONS = QUESTION_SET.slice(0);

    shuffle(QUESTIONS);

    //alert(JSON.stringify(QUESTIONS));

    for (var i = 0; i < QUESTIONS.length; ++i) {
        var question = QUESTIONS[i]
            , facet = question.facet
            , aspect = question.aspect;

        facets[facet] = false;

        if (!SCORES[facet]) SCORES[facet] = [];
        if (!SCORES[aspect]) SCORES[aspect] = [];
    }

    for (var i = 0; i < QUESTIONS.length; ++i) {
        QUESTION_ORDER.push(+QUESTIONS[i].index);
    }

    CURRENT_QUESTION = 0;

    buildResults();
    askQuestion();

    // Initially hide the buttons and results
    displayButtonsAndResults();

}

function beginFrom(datastr) {

    // Make sure the datastr is valid JSON
    try {
        var data = JSON.parse(datastr);
        // Debugging logs
        console.log("Loaded data:", data);
    } catch (error) {
        console.error("Error parsing datastr:", datastr, error);
        return; // Exit the function to avoid further errors
    }

    var data = JSON.parse(datastr)
        , question_order = data.question_order
        , scores = data.scores
        , current_question = data.current_question;

    QUESTIONS = [];
    for (var i = 0; i < question_order.length; ++i) {
        QUESTIONS.push(QUESTION_SET[question_order[i] - 1]); // Adjust if indexing is 1-based
    }
    //console.log("All questions loaded:", QUESTIONS);

    //QUESTIONS = [];

    //for (var i = 0; i < question_order.length; ++i) {
    //  QUESTIONS.push(QUESTION_SET[question_order[i]]);
    //}

    SCORES = scores;
    CURRENT_QUESTION = current_question;
    QUESTION_ORDER = question_order;

    if (!data || !data.question_order || !Array.isArray(data.question_order)) {
        console.error("Invalid data format:", data);
        return; // Exit the function if the data isn't right
    }

    buildResults();
    askQuestion();
}


function showProgress() {

    //save progress in DB
    data = JSON.stringify({ scores: SCORES, done: QUESTION_DONE });

    return JSON.stringify({
        question_order: QUESTION_ORDER, scores: SCORES,
        current_question: CURRENT_QUESTION, done: QUESTION_DONE, aspects: ASPECTS, facets: FACETS
    });

}

function makeScore(answers) {
    if (answers.length == 0) return 0;

    var total = 0
        , count = 0;

    for (var i = 0; i < answers.length; ++i) {
        total += answers[i] * 1;
        count += 1;
    }

    return (total / count);
}

var Z = 1.96
    , Z2 = Z * Z;

function confidence(n) {
    if (n == 0) return 0;

    return (1 + Z2 / (2 * n) - Z * Math.sqrt(Z2 / (4 * n * n))) / (1 + Z2 / n);
}

function getRandomItem(array) {
    return array[Math.floor(Math.random() * array.length)];
}

function addWords(words, added) {
    var randomWord = getRandomItem(added);
    if (words.includes(randomWord)) {
        return;
    }
    words.push(randomWord);
}

function buildResults() {
    var facets = [];

    for (var k in SCORES) {
        var scores = SCORES[k]
            , count = scores.length
            , score = makeScore(scores);

        facets.push([k, count, score]);
    }

    facets.sort(function (a, b) { return Math.abs(b[2]) - Math.abs(a[2]); });

    var aspectsHTML = '';
    var words = [];
    var odd = true;

    for (var i = 0; i < facets.length; ++i) {
        var facet = facets[i];
        var name = facet[0];
        var count = facet[1];
        var value = facet[2];
        var shown = Math.round(value * 100);

        if (value !== 0) {
            var aspectName = name;

            // Check if the aspect is present in the aspectFacetsMap
            if (aspectFacetsMap.hasOwnProperty(name)) {
                var facetsForAspect = aspectFacetsMap[name];
                if (facetsForAspect.length > 0) {
                    aspectName = '<strong>' + name + '</strong>';
                    var facetList = '';

                    facetsForAspect.forEach(function (facetName) {
                        var facetValuePercentage = (SCORES[facetName][SCORES[facetName].length - 1] * 100).toFixed(2) + '%';
                        facetList += `<li class="facet list-group-item d-flex justify-content-between align-items-center">
                                        ${facetName}
                                        <span class="badge badge-primary badge-pill">${facetValuePercentage}</span>
                                      </li>`;
                    });

                    var aspectValuePercentage = (value * 100).toFixed(2) + '%';
                    aspectsHTML += `<div class="card profiler">
                                      <div class="card-header aspect">${aspectName} <span class="badge badge-primary badge-pill">${aspectValuePercentage}</span></div>
                                      <div class="card-body">
                                          <ul class="list-group list-group-flush">
                                              ${facetList} 
                                          </ul>
                                      </div>
                                   </div>`;
                }
            }

            odd = !odd;
        }

        /* */
        if (value >= 0.175) {
            addWords(words, WORDS[name]['hi'].split(", "));
        } else if (value <= -0.175) {
            addWords(words, WORDS[name]['lo'].split(", "));
        }


    }

    elem_facets.html(aspectsHTML);
    elem_words.text(words.join(', '));

}

$('#answer').click(function (e) {
    var click_area_width = $(this).width();
    //alert (Math.max(0, (e.pageX - $('#answer').position().left) / click_area_width) - 0.5);
    //alert (click_area_width);
    //alert ($('#answer').position().left);
    //alert (e.pageX);
    //console.log(e.offsetX, e.offsetY);
    //var x = event.pageX - this.offsetLeft;
    //var y = event.pageY - this.offsetTop;
    //alert("X Coordinate: " + x + " Y Coordinate: " + y );

    var result = 2 * (Math.max(0, e.offsetX / click_area_width) - 0.5);

    //var result = 2 * (Math.max(0, (e.pageX - $('#answer').position().left) / click_area_width) - 0.5);
    //alert(result);
    answerQuestion(result);
});

// Function to handle display of buttons and results based on user progress
function displayButtonsAndResults() {
    var totalQuestions = QUESTION_SET.length;
    if (CURRENT_QUESTION >= totalQuestions) {
        // If all questions are answered
        document.getElementById('bt_results').style.display = 'block'; // Show the button to display results
        document.getElementById('all-results').style.display = 'none'; // Hide the results initially
    } else {
        // If there are questions remaining
        document.getElementById('bt_results').style.display = 'none'; // Hide the button
        document.getElementById('all-results').style.display = 'none'; // Hide the results
    }
}


function saveProfilerDataToFirestore() {
    var user = firebase.auth().currentUser; // Get the current user
    //console.log("Users collection reference: ", getUsers());
    //console.log("Current user: ", user);

    if (user) {
        var userId = user.uid;
        var userProfileRef = getUsers().doc(userId);

        var profilerData = showProgress(); // Get the current state of the profiler data

        userProfileRef.set({ profiler: profilerData }, { merge: true }) // Save the profiler data
            .then(() => {
                console.log("Profiler data saved successfully.");
                // Handle successful save here (e.g., show a message to the user)
            })
            .catch(error => {
                console.error("Error saving profiler data: ", error);
                // Handle errors here (e.g., show a message to the user)
            });
    } else {
        // Handle the case where the user is not authenticated
        console.log("User is not authenticated.");
    }
}

function loadProfilerDataFromFirestore() {
    var user = firebase.auth().currentUser; // Get the current user
    //console.log("Users collection reference: ", getUsers());
    //console.log("Current user: ", user);

    if (user) {
        var userId = user.uid;
        var userProfileRef = getUsers().doc(userId);
        //var userProfileRef = firebase.firestore().collection('users').doc(user.uid); // Reference to the user's Firestore document
        userProfileRef.get().then(doc => {
            if (doc.exists && doc.data().profiler) {
                var profilerData = doc.data().profiler;
                //console.log("Current user profilerData: ", profilerData);
                $('#progress-box').val(profilerData);
                //beginFrom(JSON.stringify(profilerData)); // Resume the profiler with the saved data
                beginFrom(profilerData); // Resume the profiler with the saved data

            } else {
                begin(); // Start from the beginning if there's no saved data
            }
        }).catch(error => {
            console.error("Error loading profiler data: ", error.message, error);
        });
    } else {
        // Handle the case where the user is not authenticated
        console.log("User is not authenticated.");
    }
}

function deleteProfilerDataFromFirestore() {
    var user = firebase.auth().currentUser; // Get the current user

    if (user) {
        var userId = user.uid;
        var userProfileRef = getUsers().doc(userId);

        userProfileRef.update({
            profiler: firebase.firestore.FieldValue.delete()
        })
            .then(() => {
                console.log("Profiler data deleted successfully.");
                // Clear the div content or set it to its default state
                //$('#profilerContainer').html(''); // Clear the div
                // Or you can set it to a default message like:
                document.getElementById('answer_box').style.display = 'block';
                $('#question').html('<p>Perfil borrado con exito.</p>');
                $('#all-results').html('');
                $('#result-words').html('');
                $('#progress-box').val('');
                // Reset the variables here
                SCORES = {};
                QUESTION_DONE = [];
                ASPECTS = {};
                FACETS = {};
                QUESTION_ORDER = [];
                PREVIOUS_QUESTIONS = [];
                // Optionally, you can also call any function that initializes or reloads the profiler
                // initializeProfiler(); // If you have a function to initialize the profiler
                begin();

            })
            .catch(error => {
                console.error("Error deleting profiler data: ", error);
            });
    } else {
        console.log("User is not authenticated.");
    }
}


$('#save-progress').click(function (e) {
    e.preventDefault();
    saveProfilerDataToFirestore();
});

$('#load-progress').click(function (e) {
    e.preventDefault();
    loadProfilerDataFromFirestore();
});

$('#delete-progress').click(function (e) {
    e.preventDefault();
    // Display a confirmation dialog
    var confirmed = confirm("Seguro? no hay vuelta atras, se pierde en la nube.");
    if (confirmed) {
        // If the user clicks "OK", delete the data
        deleteProfilerDataFromFirestore();
    }
    // If the user clicks "Cancel", do nothing
});


// Click event for showing results
$('#bt_results').click(function () {
    document.getElementById('all-results').style.display = 'block'; // Show the results when the button is clicked
    document.getElementById('bt_results').style.display = 'none'; // Hide the button after showing results
});

$('#results-toggle').click(function (e) {
    $('#all-results').toggle();
});

$(document).ready(function () {
    loadProfilerDataFromFirestore(); // Load existing progress or start new
});

