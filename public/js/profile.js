
// Get a reference to the Firestore database
var db = firebase.firestore();

// Function to load user profile data from Firestore
function loadProfileData() {
    // Get the current user at call time (auth state may not be ready at load)
    var user = firebase.auth().currentUser;

    // Check if user is authenticated
    if (user) {
        // Get the Firestore document reference for the user
        var userRef = firebase.firestore().collection('users').doc(user.uid);

        // Fetch the user document
        userRef.get().then(function (doc) {
            if (doc.exists) {
                // Extract the user data from the document
                var userData = doc.data();

                // Bando: tarjeta, badge y solicitud de cambio.
                if (window.LaGrietaFactions &&
                    typeof window.LaGrietaFactions.renderProfileFaction === 'function') {
                    window.LaGrietaFactions.renderProfileFaction(
                        'profile-faction-block', userData);
                }

                var checkCount = 0;
                var checkCountExtraData = 0;                

                // PROVIDER - Update the provider badges based on user data
                $('#provider-icon i.fa-question-circle').show();

                if (userData.provider.includes('google.com')) {
                    $('#provider-icon i.fa-google').show();
                    $('#provider-icon i.fa-question-circle').hide();
                } else {
                    $('#provider-icon i.fa-google').hide();
                }

                if (userData.provider.includes('facebook.com')) {
                    $('#provider-icon i.fa-facebook').show();
                    $('#provider-icon i.fa-question-circle').hide();
                } else {
                    $('#provider-icon i.fa-facebook').hide();
                }

                if (userData.provider.includes('twitter.com')) {
                    $('#provider-icon i.fa-twitter').show();
                    $('#provider-icon i.fa-question-circle').hide();
                } else {
                    $('#provider-icon i.fa-twitter').hide();
                }

                if (userData.provider.includes('password')) {
                    $('#provider-icon i.fa-at').show();
                    $('#provider-icon i.fa-question-circle').hide();
                } else {
                    $('#provider-icon i.fa-at').hide();
                }

                // NOT ALLOWED - No se puede iniciar cuanta con telefono, porque no permite sumar otras cuentas
                if (userData.provider.includes('phone')) {
                    $('#provider-icon i.fa-mobile-alt').show();
                    $('#enviar-email-confirmacion').hide();
                    if (userData.email != null) {
                        $('#guardar-email').hide();
                        $('#user-email').attr('readonly', true);
                    } else {
                        $('#guardar-email').show();
                        $('#user-email').attr('readonly', false);
                    }
                } else {
                    $('#provider-icon i.fa-mobile-alt').hide();
                }

                // Update the profile fields with the user data
                if (userData.name == null) {
                    $('#user-name').attr('readonly', false);
                    $('#name-check').hide();
                    $('#input-name-save').show();
                    $('#alert-name').show();
                } else {
                    $('#user-name').val(userData.name);
                    $('#user-name').attr('readonly', true);
                    $('#name-check').show();
                    $('#input-name-save').hide();
                    $('#alert-name').hide();
                    checkCount += 1;
                }

                //EMAIL
                if (userData.email == null) {
                    $('#user-email').attr('readonly', false);
                    $('#alert-email').show();
                } else {
                    $('#alert-email').hide();
                    $('#user-email').val(userData.email);
                    checkCount += 1;
                }

                if (userData.emailVerified) {
                    $('.emailVerified').show();
                    $('.emailUnverified').hide();
                    $('#enviar-email-confirmacion').hide();
                    $('#guardar-email').hide();
                    $('#user-email').attr('readonly', true);
                    checkCount += 1;
                } else {
                    $('.emailVerified').hide();
                    $('.emailUnverified').show();
                    $('#user-email').attr('readonly', false);
                }

                //PHONE
                if (userData.phone == null) {
                    $('#user-phone').attr('readonly', false);
                    $('#alert-phone').show();
                } else {
                    $('#alert-phone').hide();
                    $('#user-phone').val(userData.phone);
                    checkCount += 1;
                }

                if (userData.phoneNumberVerified) {
                    $('.phoneVerified').show();
                    $('.phoneUnverified').hide();
                    $('#enviar-phone-confirmacion').hide();
                    $('#guardar-phone').hide();
                    $('#user-phone').attr('readonly', true);
                    checkCount += 1;
                } else {
                    $('.phoneVerified').hide();
                    $('.phoneUnverified').show();
                    $('#user-phone').attr('readonly', false);
                }

                // Player Data
                if (userData.nickname == null) {
                    $('#user-nickname').attr('readonly', false);
                    $('#alert-nickname').show();
                } else {
                    $('#alert-nickname').hide();
                    $('#nickname').val(userData.nickname);
                    checkCount += 1;
                }

                // Other profile fields can be updated similarly
                if(userData.birthdate != null && userData.birthdate != "") {
                    $('#birthdate').val(userData.birthdate);
                    checkCountExtraData += 1;
                }
                if(userData.dni != null && userData.dni != "") {
                    $('#dni').val(userData.dni);
                    checkCountExtraData += 1;
                }
                // Address data
                if(userData.address != null && userData.address != "") {
                    $('#address').val(userData.address);
                    checkCountExtraData += 1;
                } 
                
                if(userData.city != null && userData.city != "") {
                    $('#city').val(userData.city);
                    checkCountExtraData += 1;
                }

                $('#state').val(userData.state);
                $('#country').val(userData.country);
                $('#postcode').val(userData.postcode);
                $('#lat').val(userData.lat);
                $('#lng').val(userData.lng);

                $('#profile-counter-total').html(checkCount+checkCountExtraData);
                $('#profile-counter-target').html("10");

                if ( checkCountExtraData >= 4 ) {
                    $('#alert-otherdata').hide();
                } else {
                    $('#alert-otherdata').show();  
                }

                if ( checkCount >= 4 && checkCountExtraData >= 4 ) { 
                    $('#profile-actions').show();
                    $('#user-maindata').hide();                    
                    $('#user-extradata').hide();
                    $('#profile-counter').hide();
                } else {
                    $('#profile-actions').hide();
                    $('#user-maindata').show();
                    $('#user-extradata').show();
                    $('#profile-counter').show();
                }

                // WALLET - load wallet data
                // Update the current credit amount
                var currentCreditAmount = userData.credits || 0;  // Use 0 if the credits field is not set
                document.getElementById('profile_credits_current_total').innerText = currentCreditAmount;

                // Fetch the transactions
                var transactionsRef = userRef.collection('transactions');
                transactionsRef.orderBy('timestamp', 'desc').limit(10).get().then((querySnapshot) => {
                    const transactionsList = document.getElementById('transactionsList');
                    transactionsList.innerText = '';  // Clear old transactions

                    // Check if the querySnapshot is empty
                    if (querySnapshot.empty) {
                        // Hide the div using jQuery
                        $('#userpref-transactions').hide();
                    } else {
                        querySnapshot.forEach((doc) => {
                            const transactionData = doc.data();
                            const listItem = document.createElement('li');
                            listItem.classList.add('list-group-item');
                            listItem.dataset.id = doc.id;
                            listItem.style.fontWeight = 'bold';
                            listItem.style.padding = '5px';
                            listItem.innerHTML = `
                                <span class="badge badge-dark" style="float: left;">${transactionData.timestamp.toDate().toLocaleString()}</span>
                                <span class="badge badge-light" style="font-size: 16px;">${transactionData.type}</span>
                                <span class="badge badge-success" style="float: right;">$${transactionData.credits}</span>
                            `;
                            transactionsList.appendChild(listItem);
                        });
                        $('#userpref-transactions').show();
                    }
                });



                if (userData.isAdmin) {
                    document.querySelector('#bt_admin').style.display = 'block';
                } else {
                    document.querySelector('#bt_admin').style.display = 'none';
                }

                if (!userData.city) {
                    getGeolocation();
                }

            } else {
                $('#provider-icon i.fa-question-circle').show();
                console.log("User document not found");
            }




        }).catch(function (error) {
            console.log("Error fetching user document:", error);
        });
    }
}

$('#fullprofile-edit-button').click(function (e) {
    $('#user-maindata').toggle();
    $('#user-extradata').toggle();
});


// Function to save user profile data to Firestore
function saveProfileData() {
    return new Promise(function (resolve, reject) {
        // Check if user is authenticated
        var user = firebase.auth().currentUser;
        if (user) {
            // Get the Firestore document reference for the user
            var userRef = firebase.firestore().collection('users').doc(user.uid);

            // Build the user data object from the profile fields
            var userData = {
                birthdate: $('#birthdate').val(),
                dni: $('#dni').val(),
                address: $('#address').val(),
                city: $('#city').val(),
                country: $('#country').val(),
                state: $('#state').val(),
                postcode: $('#postcode').val(),
                lat: $('#lat').val(),
                lng: $('#lng').val(),
                nickname: $('#nickname').val()
            };

            // Update the user document in Firestore
            userRef.set(userData, { merge: true }).then(function () {
                console.log("User profile saved successfully");
                resolve();
            }).catch(function (error) {
                console.log("Error saving user profile:", error);
                reject(error);
            });
        } else {
            reject("User not authenticated");
        }
    });
}


// Load user profile data when the document is ready
$(document).ready(function () {
    loadProfileData();
    // check show and hide buttons required depending on if already set or not, or available to change

});



// for fav
$('.fa-heart').click(function () {
    $(this).toggleClass('text-danger');
    dataid = this.getAttribute("data-id");
    //alert(dataid);
    var current_favs = $('#fav-cats').val();

    if (current_favs == "") {
        var favs = [];
    } else {
        var favs = current_favs.split(",");
    }

    if ($(this).hasClass("text-danger")) {
        favs.push(dataid);
    } else {
        favs.splice(favs.indexOf(dataid), 1);
    }

    $('#fav-cats').val(favs);

});

$('#bt_wallet').click(function () {
    $('#walletPopup').modal('show');
});

// send confirmation email
$('#enviar-email-confirmacion').click(function () {
    var user = firebase.auth().currentUser;
    var user_email = $('#user-email').val();

    if (!user.emailVerified) {
        if (user_email !== "") {
            if (validateEmail(user_email)) {
                user.sendEmailVerification().then(function () {
                    alert("Email enviado a " + user_email);
                    $('#enviar-email-confirmacion').hide();
                }).catch(function (error) {
                    console.log("Error sending email verification:", error);
                });
            } else {
                alert("Por favor, introduce una dirección de correo electrónico válida.");
            }
        } else {
            alert("Por favor, introduce tu dirección de correo electrónico.");
        }
    } else {
        alert("El email ya está verificado.");
    }
});

// save name
$('#guardar-name').click(function () {
    var user = firebase.auth().currentUser;
    var name = $('#user-name').val();

    // Update the user's display name if not already verified
    if (!user.emailVerified) {
        if (name !== "") {
            user.updateProfile({
                displayName: name
            }).then(function () {
                // Update the name in Firestore
                var userRef = firebase.firestore().collection('users').doc(user.uid);
                userRef.update({
                    name: name
                }).then(function () {
                    alert("Nombre Guardado " + name);
                }).catch(function (error) {
                    console.error("Error updating name in Firestore:", error);
                });
            }).catch(function (error) {
                console.log("Error updating display name:", error);
            });
        } else {
            alert("Por favor, introduce tu nombre.");
        }
    } else {
        alert("No puedes actualizar el nombre después de que el email esté verificado.");
    }
});

// Function to validate email format
function validateEmail(email) {
    // Regular expression for email validation
    var re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
}

// save email
$('#guardar-email').click(function () {
    var user = firebase.auth().currentUser;
    var email = $('#user-email').val();

    if (!user.emailVerified) {
        if (email !== "") {
            if (validateEmail(email)) {
                // Update the email in Firestore
                var userRef = firebase.firestore().collection('users').doc(user.uid);
                userRef.update({
                    email: email
                }).then(function () {
                    alert("Email Guardado " + email);
                    $('#guardar-email').hide();
                    $('#user-email').attr('readonly', true);
                }).catch(function (error) {
                    console.error("Error updating email in Firestore:", error);
                });
            } else {
                alert("Por favor, introduce una dirección de correo electrónico válida.");
            }
        } else {
            alert("Por favor, introduce tu dirección de correo electrónico.");
        }
    } else {
        alert("No puedes actualizar el email después de que esté verificado.");
    }
});

// save phone
$('#guardar-phone').click(function () {
    var user = firebase.auth().currentUser;
    var phone = $('#user-phone').val();
    if (phone !== "") {
        if (!user.phoneNumber) {
            var appVerifier = new firebase.auth.RecaptchaVerifier('recaptcha-container'); // Replace with the ID of the reCAPTCHA container

            firebase.auth().signInWithPhoneNumber(phone, appVerifier)
                .then(function (confirmationResult) {
                    // SMS verification code is sent successfully
                    var verificationId = confirmationResult.verificationId;
                    var verificationCode = prompt('Please enter the verification code');

                    var phoneCredential = firebase.auth.PhoneAuthProvider.credential(verificationId, verificationCode);
                    user.linkWithCredential(phoneCredential).then(function () {
                        // Phone number has been linked, now update Firestore
                        var userRef = firebase.firestore().collection('users').doc(user.uid);
                        userRef.update({
                            phoneNumberVerified: true,
                            phone: phone
                        }).then(function () {
                            alert("Teléfono Guardado " + phone);
                            $('#guardar-phone').hide();
                            $('#user-phone').attr('readonly', true);
                        }).catch(function (error) {
                            console.error("Error updating phoneNumberVerified field:", error);
                        });
                    }).catch(function (error) {
                        if (error.code === 'auth/credential-already-in-use') {
                            alert("Este teléfono ya está asociado con otra cuenta de usuario.");
                        } else {
                            console.error('Error linking phone credential:', error);
                        }
                    });
                })
                .catch(function (error) {
                    // Error occurred during phone number authentication
                    if (error.code === 'auth/credential-already-in-use' && error.providerId === 'phone') {
                        alert("Telefono asociado a otra cuenta activa. Contacte administrador.");
                    } else {
                        console.error('Error:', error);
                    }
                });
        } else {
            alert("No puedes actualizar el teléfono después de que esté verificado.");
        }
    } else {
        alert("Por favor, introduce tu telefono. Ej. +5411....");
    }
});


$('#guardar-nickname').click(function () {
    var user = firebase.auth().currentUser;
    var nickname = $('#nickname').val();

    // Check if user is authenticated
    if (user) {
        if (nickname !== "") {
            // Get the Firestore document reference for the user
            var userRef = firebase.firestore().collection('users').doc(user.uid);

            // Update the nickname field in Firestore
            userRef.update({
                nickname: nickname
            }).then(function () {
                console.log("Nickname saved successfully");
                $('#guardar-nickname').hide();
                $('#nickname').attr('readonly', true);
                alert("Apodo Guardado : " + nickname);
            }).catch(function (error) {
                console.error("Error saving nickname:", error);
            });
        } else {
            alert("Por favor, introduce un apodo.");
        }
    }
});


// for fav
$('#crear-avatar').click(function () {
    nickname = $('#nickname').val();
    $('#avatar').attr("src", "https://avatars.dicebear.com/v2/avataaars/" + nickname + ".svg");
});


$('#geolocate').click(function () {
    getGeolocation();
});


async function getGeolocation() {
    navigator.geolocation.getCurrentPosition(async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;

        const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`);
        const data = await response.json();

        const country = data.address.country;
        const state = data.address.state;
        const city = data.address.city;
        const postcode = data.address.postcode;
        const address = data.address.road;
        const addressNumber = data.address.house_number;

        $('#lat').val(lat);
        $('#lng').val(lng);
        $('#address').val(address + " " + addressNumber);
        $('#city').val(city);
        $('#country').val(country);
        $('#state').val(state);
        $('#postcode').val(postcode);
    });
}



// Guardar Perfil
$('#btn-guardar-perfil').click(function () {
    saveProfileData()
        .then(function () {
            // Profile data saved successfully
            console.log("Profile data saved successfully");
            // Reload the profile.html file
            $('#profile').load('profile.html', function () {
                // Reloaded profile.html
                console.log("Profile.html reloaded");
                // Re-initialize the profile functionality
                loadProfileData();
                // You can add any additional logic or actions after reloading the profile.html
            });
        })
        .catch(function (error) {
            // Error saving profile data
            console.log("Error saving profile data:", error);
            // You can handle the error as needed
        });
});


// Guardar Perfil
$('#btn-cerrar-perfil').click(function () {
    animateCSS('#profile', 'bounceOutLeft', function () {
        document.getElementById('profile').style.display = 'none';
        document.getElementById('loader').style.display = 'block';
        //document.getElementById('load-something').style.display = 'block';
        $('#profile').html("");
        alert("y ahora?");
    });
});

$(function () {
    $('[data-toggle="tooltip"]').tooltip()
});


$('#loadProfiler').click(function () {
    fetch('profiler.html')
        .then(response => response.text())
        .then(data => {
            document.getElementById('avatar').innerHTML = data;
            // Load the JavaScript code after the HTML has been inserted
            var script = document.createElement('script');
            script.src = 'js/profiler.js';
            document.body.appendChild(script);
        });
});


$('#CategoryList').sortable({
    // SortableJS options go here
    // See: (https://github.com/SortableJS/Sortable#options)
    handle: '.handle', // handle's class
    multiDrag: true, // Enable multi-drag
    selectedClass: 'selected', // The class applied to the selected items
    animation: 150
});


(function ($) {
    "use strict";

    //Switch light/dark

    $("#switch").on('click', function () {
        if ($("body").hasClass("dark")) {
            $("body").removeClass("dark");
            $("#switch").removeClass("switched");
        }
        else {
            $("body").addClass("dark");
            $("#switch").addClass("switched");
        }
    });

})(jQuery);


// El gate puede cambiar el bando con el perfil abierto: re-renderizamos.
if (!window.__lagrietaProfileFactionListener) {
    window.__lagrietaProfileFactionListener = true;
    document.addEventListener('lagrieta:faction-changed', function () {
        if (!document.getElementById('profile-faction-block')) return;
        if (window.LaGrietaFactions &&
            typeof window.LaGrietaFactions.renderProfileFaction === 'function') {
            window.LaGrietaFactions.renderProfileFaction('profile-faction-block');
        }
    });
}

