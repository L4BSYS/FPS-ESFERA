// Firestore Collections DB
function getUsers() {
    return firebase.firestore().collection('users');
}

function getMainCurrency() {
    return firebase.firestore().collection('configuration').doc('credits').collection('currencies').doc('Soberanos');
}

function getCurrencies() {
    return firebase.firestore().collection('configuration').doc('products').collection('currencies');
}

function getCategories() {
    return firebase.firestore().collection('configuration').doc('products').collection('categories');
}

function getMarketItems() {
    return firebase.firestore().collection('products').doc('shop').collection('items');
}

function getSubscriptions() {
    return firebase.firestore().collection('products').doc('subscriptions').collection('mecenas');
}

function getNotifications() {
    return firebase.firestore().collection('notifications');
}

function getPayments() {
    return firebase.firestore().collection('cashflow');
}


