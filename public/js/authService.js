// authService.js
// Preferí lagrietaFirebase.js (LAGRIETA_FIREBASE_CONFIG) si ya cargó.

var firebaseConfig = (typeof window !== 'undefined' && window.LAGRIETA_FIREBASE_CONFIG)
    ? window.LAGRIETA_FIREBASE_CONFIG
    : {
        apiKey: "AIzaSyDmRGzi6Vfekya8GkylXpmgMOzqa7npm24",
        authDomain: "jugandoenlagrieta.firebaseapp.com",
        databaseURL: "https://jugandoenlagrieta.firebaseio.com",
        projectId: "jugandoenlagrieta",
        storageBucket: "jugandoenlagrieta.appspot.com",
        messagingSenderId: "675383101263",
        appId: "1:675383101263:web:1f2e7115af91909d3b673a",
        measurementId: "G-RPB387PVLE"
    };

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
try {
    firebase.auth().setPersistence(firebase.auth.Auth.Persistence.LOCAL);
} catch (ePersist) {}

var uiConfig = {
    signInFlow: 'popup',
    callbacks: {
        signInSuccessWithAuthResult: function (authResult, redirectUrl) {
            //console.log(authResult);

            var user = authResult.user;
            var uid = authResult.user.uid;
            var userData = authResult.additionalUserInfo;
            var isNewUser = authResult.additionalUserInfo.isNewUser;

            var providerId = authResult.additionalUserInfo.providerId;
            var emailVerified = user.emailVerified;
            var phoneNumberVerified = false;
            if (user.phoneNumber) {
                phoneNumberVerified = true;
            }

            var name = user.displayName;
            var accessToken = "";

            if (providerId == "phone" || providerId == "password") {
                accessToken = user.l;
            } else {
                var credential = authResult.credential;
                accessToken = (credential && credential.accessToken) || "";
            }

            //console.log(user);
            //console.log(authResult);
            //console.log(redirectUrl);
            document.getElementById('profile').style.display = 'none';
            document.getElementById('content').style.display = 'none';
            document.getElementById('loader').style.display = 'inline-block';
            document.getElementById('header').style.display = 'inline-block';
            document.getElementById('login').style.display = 'none';

            $('#firebaseui-auth-container').html("<b>" + name + "</b>");

            //crear perfil 
            $('#login-title').html("<b>BIENVENIDO</b>");
            //$('#profile').html("<b>Crea tu Perfil.</b>");
            document.getElementById('profile').style.display = 'inline-block';

            // Create User and update login counter
            var docRef = getUsers().doc(uid);

            docRef.get().then(function (doc) {
                if (!doc.exists) {
                    getUsers().doc(uid).set({
                        name: name,
                        email: user.email,
                        phone: user.phoneNumber,
                        provider: providerId,
                        emailVerified: emailVerified,
                        phoneNumberVerified: phoneNumberVerified,
                        loginCount: 1,
                        lastLogin: firebase.firestore.Timestamp.now()
                    })
                        .then(() => {
                            console.log("Usuario creado!");
                            loadProfile();
                        })
                        .catch((error) => {
                            console.error("Error creando usuario: ", error);
                        });
                } else {
                    var loginCount = doc.data().loginCount || 0;
                    loginCount += 1;

                    // Update login count and last login timestamp
                    docRef.update({
                        loginCount: loginCount,
                        lastLogin: firebase.firestore.Timestamp.now()
                    })
                        .then(() => {
                            console.log("Login count updated!");
                            loadProfile();
                        })
                        .catch((error) => {
                            console.error("Error updating login count: ", error);
                        });
                }
            });


            if (isNewUser) {
                console.log("Bienvenido nuevo jugador");
            } else {
                console.log("Jugador recurrente");
            }

            return false;
        },
        uiShown: function () {
            // The widget is rendered.
            // Hide the loader.
            document.getElementById('loader').style.display = 'none';
        },
        signInFailure: function (error) {
            // Some unrecoverable error occurred during sign-in.
            $('#firebaseui-auth-container').html(error);
            return handleUIError(error);
        }
    },
    //signInSuccessUrl: '/app2.php?action=firebase_auth',
    signInOptions: [
        // Leave the lines as is for the providers you want to offer your users.
        firebase.auth.GoogleAuthProvider.PROVIDER_ID,
        firebase.auth.FacebookAuthProvider.PROVIDER_ID,
        firebase.auth.EmailAuthProvider.PROVIDER_ID
    ],
    // tosUrl and privacyPolicyUrl accept either url string or a callback function.
    // Terms of service url/callback.
    tosUrl: 'tos.html',
    // Privacy policy url/callback.
    privacyPolicyUrl: function () {
        window.location.assign('pp.html');
    }
};

function handleUIError(error) {
    console.error("Sign-in error:", error);
    try {
        var msg = (error && error.message) || error;
        var content = document.getElementById('alertContent');
        if (content) {
            content.innerHTML = "<b>Error al ingresar:</b> " + msg;
        }
        var box = document.getElementById('alertMessage');
        if (box) box.style.display = 'block';
        var loader = document.getElementById('loader');
        if (loader) loader.style.display = 'none';
        var login = document.getElementById('login');
        if (login) login.style.display = 'block';
    } catch (e) {}
}

// Initialize FirebaseUI
var ui = new firebaseui.auth.AuthUI(firebase.auth());

// Function to check authentication status
function checkAuthStatus() {
    firebase.auth().onAuthStateChanged(function (user) {
        if (user) {
            // User is signed in, handle it accordingly
            handleSignedInUser(user);
        } else {
            // User is signed out, handle it accordingly
            handleSignedOutUser();
        }
    });
}

// Function to handle signed-in user
function handleSignedInUser(user) {
    // Update your UI or perform actions for a signed-in user
    //console.log('User is signed in:', user);
    console.log('User is signed in');
}

// Function to handle signed-out user
function handleSignedOutUser() {
    // Update your UI or perform actions for a signed-out user
    console.log('User is signed out');
}

// Function to initialize FirebaseUI
function initFirebaseUI() {
    ui.start('#firebaseui-auth-container', uiConfig);
}

// Function to sign out the user
function signOut() {
    firebase.auth().signOut();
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

// CSS animator
const animateCSS = (element, animation, prefix = 'animate__') =>
    // We create a Promise and return it
    new Promise((resolve, reject) => {
        const animationName = `${prefix}${animation}`;
        const node = document.querySelector(element);

        node.classList.add(`${prefix}animated`, animationName);

        // When the animation ends, we clean the classes and resolve the Promise
        function handleAnimationEnd(event) {
            event.stopPropagation();
            node.classList.remove(`${prefix}animated`, animationName);
            resolve('Animation ended');
        }

        node.addEventListener('animationend', handleAnimationEnd, { once: true });
    });


// Export the necessary functions for use in the main script
export { checkAuthStatus, initFirebaseUI, signOut };
