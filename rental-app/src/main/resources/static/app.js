const el = id => document.getElementById(id);

let accessToken = null;
let currentRoles = [];
let currentUsername = '';
let dresses = [];
let favorites = new Set();
let compared = new Set();

let category = 'All dresses';
let onlyFav = false;
let chosen = null;
let reviewDressId = null;
let selectedRating = 0;
let pendingBooking = null;
let sessionTimer = null;
let deadline = 0;
let generation = 0;
let toastTimer = null;

// ==============================
// HELPERS
// ==============================

function escapeHtml(value) {
    return String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function money(value) {
    return Number(value).toLocaleString('ru-RU') + ' ₸';
}

function toast(message) {
    clearTimeout(toastTimer);

    el('toast').textContent = message;
    el('toast').hidden = false;

    toastTimer = setTimeout(() => {
        el('toast').hidden = true;
    }, 3500);
}

function hasRole(role) {
    return currentRoles.includes('ROLE_' + role);
}

function isStaff() {
    return hasRole('STAFF') || hasRole('ADMIN');
}

function today() {
    const date = new Date();

    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')
    ].join('-');
}

function stars(value) {
    const rating = Math.max(
        0,
        Math.min(5, Math.round(Number(value) || 0))
    );

    return '★'.repeat(rating) + '☆'.repeat(5 - rating);
}

// ==============================
// API CONNECTION
// ==============================

async function api(path, options = {}, auth = true) {

    const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {})
    };

    const requestToken = accessToken;

    if (auth && requestToken) {
        headers.Authorization = 'Bearer ' + requestToken;
    }

    try {

        const response = await fetch(path, {
            ...options,
            headers
        });

        const text = await response.text();

        let data = {};

        try {
            data = text ? JSON.parse(text) : {};
        } catch {
            data = { message: text };
        }

        if (response.status === 401
            && auth
            && requestToken
            && requestToken === accessToken) {

            logout(false);
            toast('Your session has expired. Please sign in.');
        }

        return {
            status: response.status,
            data
        };

    } catch {

        return {
            status: 0,
            data: {
                message: 'Cannot connect to server'
            }
        };
    }
}

// ==============================
// LOAD DRESSES
// ==============================

async function loadDresses() {

    const result = await api(
        '/api/v1/dresses',
        {},
        false
    );

    if (result.status !== 200) {
        toast('Cannot load dress collection');
        return;
    }

    dresses = result.data.map(d => ({
        ...d,
        id: Number(d.id),
        price: Number(d.price),
        rating: Number(d.rating || 0),
        review_count: Number(d.review_count || 0),
        sizes: Array.isArray(d.sizes)
            ? d.sizes
            : String(d.sizes).split(' ')
    }));

    catalog();
}

// ==============================
// DRESS CARDS
// ==============================

function dressCard(dress) {

    return `
        <article class="dress">

            <div class="dress-art">

                <img class="dress-photo"
                     src="${escapeHtml(dress.image)}"
                     alt="${escapeHtml(dress.name)}"
                     loading="lazy">

                <span class="tag">
                    ${escapeHtml(dress.category)}
                </span>

                <button class="heart"
                        data-fav="${dress.id}"
                        aria-label="Toggle favorite">
                    ${favorites.has(dress.id) ? '♥' : '♡'}
                </button>

            </div>

            <div class="dress-info">

                <small>
                    ${escapeHtml(dress.color)}
                    · ${escapeHtml(dress.sizes.join(' / '))}
                </small>

                <h3>${escapeHtml(dress.name)}</h3>

                <div class="dress-rating">
                    ${stars(dress.rating)}
                    ${dress.rating.toFixed(1)}
                </div>

                <p>
                    ${escapeHtml(
        dress.description ||
        'An elegant dress for your special moment.'
    )}
                </p>

                <span class="price">
                    ${money(dress.price)}
                </span>

                <small>/ rental</small>

                <button data-book="${dress.id}">
                    Reserve this dress ♡
                </button>

                <button class="review-button"
                        data-review="${dress.id}">
                    Reviews (${dress.review_count})
                </button>

                <button class="outline"
                        data-compare="${dress.id}">
                    ${compared.has(dress.id)
        ? '✓ Selected'
        : '+ Compare dress'}
                </button>

            </div>

        </article>
    `;
}

// ==============================
// CATALOG AND FILTERS
// ==============================

function catalog() {

    el('favCount').textContent = favorites.size;

    const categories = [
        'All dresses',
        'Ball gowns',
        'Evening',
        'Bridal'
    ];

    el('categories').innerHTML = categories.map(item => `
        <button
            class="${category === item ? 'active' : ''}"
            data-category="${item}">
            ${item}
        </button>
    `).join('');

    const search = el('search').value.toLowerCase().trim();
    const size = el('sizeFilter').value;
    const color = el('colorFilter').value;
    const rating = Number(el('ratingFilter').value);
    const sort = el('priceSort').value;

    let filtered = dresses.filter(d =>

        (category === 'All dresses'
            || d.category === category)

        && (!onlyFav || favorites.has(d.id))

        && d.name.toLowerCase().includes(search)

        && (!size || d.sizes.includes(size))

        && (!color || d.color === color)

        && d.rating >= rating
    );

    if (sort === 'asc') {
        filtered.sort((a, b) => a.price - b.price);
    }

    if (sort === 'desc') {
        filtered.sort((a, b) => b.price - a.price);
    }

    el('dressCount').textContent =
        filtered.length + ' beautiful dresses found';

    el('catalog').innerHTML =
        filtered.map(dressCard).join('')
        || '<p>No matching dresses found.</p>';

    el('favoritesButton').setAttribute(
        'aria-pressed',
        String(onlyFav)
    );
}

el('categories').onclick = event => {

    const button = event.target.closest('[data-category]');

    if (!button) return;

    category = button.dataset.category;
    onlyFav = false;

    catalog();
};

el('search').oninput = catalog;
el('sizeFilter').onchange = catalog;
el('colorFilter').onchange = catalog;
el('ratingFilter').onchange = catalog;
el('priceSort').onchange = catalog;

el('resetFilters').onclick = () => {

    category = 'All dresses';
    onlyFav = false;

    el('search').value = '';
    el('sizeFilter').value = '';
    el('colorFilter').value = '';
    el('ratingFilter').value = '0';
    el('priceSort').value = '';

    catalog();
};

// ==============================
// LOGIN
// ==============================

el('loginForm').onsubmit = async event => {

    event.preventDefault();

    const button = event.submitter;
    button.disabled = true;

    try {

        const result = await api(
            '/api/v1/auth/login',
            {
                method: 'POST',
                body: JSON.stringify({
                    username: el('loginUsername').value.trim(),
                    password: el('loginPassword').value
                })
            },
            false
        );

        if (result.status !== 200) {

            toast(result.data.message || 'Login failed');
            return;
        }

        accessToken = result.data.accessToken;

        const token = accessToken;

        const profile = await api('/api/me');

        if (profile.status !== 200
            || accessToken !== token) {

            logout(false);
            toast('Cannot load account');
            return;
        }

        currentUsername =
            profile.data.username
            || profile.data.name
            || el('loginUsername').value.trim();

        currentRoles = (profile.data.roles || [])
            .map(role => {

                const value = typeof role === 'string'
                    ? role
                    : role.authority;

                return value.startsWith('ROLE_')
                    ? value
                    : 'ROLE_' + value;
            });

        el('loginPassword').value = '';

        startSession(result.data.expiresIn || 900);

        updateRoleInterface();

        await loadFavorites();
        await refreshBookings();

        if (hasRole('ADMIN')) {
            await loadAdmin();
        }

        toast('Welcome to Belle & Bloom ♡');

        if (pendingBooking !== null) {

            const id = pendingBooking;
            pendingBooking = null;

            openBooking(id);
        }

    } finally {
        button.disabled = false;
    }
};

// ==============================
// REGISTER
// ==============================

el('registerForm').onsubmit = async event => {

    event.preventDefault();

    const button = event.submitter;
    button.disabled = true;

    try {

        const result = await api(
            '/api/v1/auth/register',
            {
                method: 'POST',
                body: JSON.stringify({
                    fullName: el('registerName').value.trim(),
                    email: el('registerEmail').value.trim(),
                    phone: el('registerPhone').value.trim(),
                    password: el('registerPassword').value
                })
            },
            false
        );

        if (result.status === 201) {

            el('loginUsername').value =
                el('registerEmail').value.trim();

            el('registerForm').reset();

            toast('Account created! Please sign in.');

        } else {

            toast(result.data.message || 'Registration failed');
        }

    } finally {
        button.disabled = false;
    }
};

// ==============================
// SESSION AND LOGOUT
// ==============================

function startSession(seconds) {

    clearInterval(sessionTimer);

    deadline = Date.now() + Number(seconds) * 1000;

    function tick() {

        const left = Math.max(
            0,
            Math.ceil((deadline - Date.now()) / 1000)
        );

        const minutes = Math.floor(left / 60);
        const secs = String(left % 60).padStart(2, '0');

        el('sessionTime').textContent =
            'Session: ' + minutes + ':' + secs;

        if (left === 0) {
            logout(false);
            toast('Session expired');
        }
    }

    sessionTimer = setInterval(tick, 1000);

    tick();
}

function logout(showMessage = true) {

    generation++;

    accessToken = null;
    currentRoles = [];
    currentUsername = '';

    favorites.clear();
    compared.clear();

    onlyFav = false;
    chosen = null;
    pendingBooking = null;

    clearInterval(sessionTimer);

    el('sessionTime').textContent = '';
    el('bookings').replaceChildren();
    el('adminDressList').replaceChildren();
    el('reviewList').replaceChildren();

    clearDressForm();

    document.querySelectorAll('dialog[open]')
        .forEach(dialog => dialog.close());

    updateRoleInterface();
    updateCompare();
    catalog();

    el('stylistResults').replaceChildren();

    if (showMessage) {
        toast('See you soon ♡');
    }
}

el('logoutButton').onclick = () => logout();

function updateRoleInterface() {

    el('authPanel').hidden = !!accessToken;
    el('dashboard').hidden = !accessToken;

    el('adminPanel').hidden = !hasRole('ADMIN');

    el('dashboardTitle').textContent =
        hasRole('ADMIN')
            ? 'Admin Dashboard'
            : isStaff()
                ? 'Staff Dashboard'
                : 'My Rental Dashboard';

    el('userInfo').textContent =
        currentUsername + ' · '
        + currentRoles.map(r => r.replace('ROLE_', '')).join(', ');
}

// ==============================
// FAVORITES
// ==============================

async function loadFavorites() {

    const requestGeneration = generation;

    favorites.clear();

    if (hasRole('CUSTOMER')) {

        const result = await api('/api/v1/favorites');

        if (requestGeneration !== generation) return;

        if (result.status === 200) {

            favorites = new Set(
                result.data.map(Number)
            );
        }
    }

    catalog();
}

async function toggleFavorite(id) {

    if (!hasRole('CUSTOMER')) {

        toast('Sign in as a customer to save favorites');

        el('studio').scrollIntoView({
            behavior: 'smooth'
        });

        return;
    }

    const exists = favorites.has(id);
    const requestGeneration = generation;

    const result = await api(
        `/api/v1/favorites/${id}`,
        {
            method: exists ? 'DELETE' : 'POST'
        }
    );

    if (requestGeneration !== generation) return;

    if (result.status === 200) {

        if (exists) {
            favorites.delete(id);
            toast('Removed from favorites');
        } else {
            favorites.add(id);
            toast('Saved to favorites ♡');
        }

        catalog();

    } else {

        toast(result.data.message || 'Cannot save favorite');
    }
}

el('favoritesButton').onclick = () => {

    if (!hasRole('CUSTOMER')) {

        toast('Please sign in as a customer');

        el('studio').scrollIntoView();

        return;
    }

    onlyFav = !onlyFav;
    category = 'All dresses';

    catalog();

    el('collection').scrollIntoView();
};

// ==============================
// BOOKING
// ==============================

function openBooking(id) {

    if (!accessToken) {

        pendingBooking = id;

        toast('Please sign in to reserve a dress');

        el('studio').scrollIntoView();

        return;
    }

    if (!hasRole('CUSTOMER') && !isStaff()) {
        toast('Your role cannot create reservations');
        return;
    }

    chosen = dresses.find(d => d.id === id);

    if (!chosen) return;

    el('bookingTitle').textContent = chosen.name;

    el('bookingSize').innerHTML =
        chosen.sizes.map(size => `
            <option value="${escapeHtml(size)}">
                ${escapeHtml(size)}
            </option>
        `).join('');

    el('pickup').min = today();
    el('pickup').value = today();

    el('due').min = today();
    el('due').value = today();

    el('customerEmailBox').hidden = !isStaff();
    el('customerEmail').required = isStaff();
    el('customerEmail').value = '';

    el('bookingPrice').textContent =
        'Catalog price: ' + money(chosen.price);

    el('bookingDialog').showModal();
}

el('pickup').onchange = () => {

    el('due').min = el('pickup').value;

    if (el('due').value < el('pickup').value) {
        el('due').value = el('pickup').value;
    }
};

el('bookingForm').onsubmit = async event => {

    event.preventDefault();

    if (!chosen) return;

    const button = event.submitter;
    button.disabled = true;

    try {

        const result = await api(
            '/api/v1/customer/bookings',
            {
                method: 'POST',
                body: JSON.stringify({
                    dressId: chosen.id,
                    size: el('bookingSize').value,
                    pickup: el('pickup').value,
                    due: el('due').value,
                    customerEmail: isStaff()
                        ? el('customerEmail').value.trim()
                        : null
                })
            }
        );

        if (result.status === 201) {

            el('bookingDialog').close();

            toast('Your reservation is confirmed ♡');

            await refreshBookings();

            if (hasRole('ADMIN')) {
                await loadAdmin();
            }

        } else {

            toast(result.data.message || 'Booking failed');
        }

    } finally {
        button.disabled = false;
    }
};

// ==============================
// RENTAL TRACKING
// ==============================

function timeline(status) {

    const stages = ['BOOKED', 'RENTED', 'RETURNED'];
    const current = stages.indexOf(status);

    return `
        <div class="timeline">
            ${stages.map((stage, i) => `
                <span class="${
        i === current
            ? 'current'
            : i < current
                ? 'completed'
                : ''
    }">
                    ${stage}
                </span>
            `).join('')}
        </div>
    `;
}

async function refreshBookings() {

    if (!accessToken) return;

    const requestGeneration = generation;

    const result = await api('/api/v1/customer/bookings');

    if (requestGeneration !== generation) return;

    if (result.status !== 200) {

        toast(result.data.message || 'Cannot load reservations');

        return;
    }

    el('bookings').innerHTML = result.data.map(b => {

        const status = String(b.status).toUpperCase();
        const id = escapeHtml(b.id);

        return `
            <article class="booking-item">

                <h3>${escapeHtml(b.title)}</h3>

                <p>
                    ${escapeHtml(b.pickup)}
                    —
                    ${escapeHtml(b.due)}
                </p>

                ${isStaff()
            ? `<p>Customer: ${escapeHtml(b.username)}</p>`
            : ''}

                ${timeline(status)}

                ${b.return_requested
            ? '<p>Return requested</p>'
            : ''}

                ${isStaff() && status === 'BOOKED'
            ? `<button data-start="${id}">
                        Start rental
                       </button>`
            : ''}

                ${isStaff() && status === 'RENTED'
            ? `<button data-complete="${id}">
                        Complete rental
                       </button>`
            : ''}

                ${hasRole('CUSTOMER')
        && status === 'RENTED'
        && !b.return_requested
            ? `<button data-return="${id}">
                        Request return
                       </button>`
            : ''}

            </article>
        `;

    }).join('') || '<p>No reservations yet.</p>';
}

el('refreshBookings').onclick = refreshBookings;

el('bookings').onclick = async event => {

    const button = event.target.closest('button');

    if (!button) return;

    let path = '';

    if (button.dataset.start) {

        path = '/api/v1/rentals/'
            + encodeURIComponent(button.dataset.start)
            + '/start';
    }

    if (button.dataset.complete) {

        path = '/api/v1/rentals/'
            + encodeURIComponent(button.dataset.complete)
            + '/complete';
    }

    if (button.dataset.return) {

        path = '/api/v1/customer/bookings/'
            + encodeURIComponent(button.dataset.return)
            + '/return';
    }

    if (!path) return;

    button.disabled = true;

    try {

        const result = await api(path, {
            method: 'POST'
        });

        if (result.status >= 200 && result.status < 300) {

            toast('Reservation updated');

            await refreshBookings();

        } else {

            toast(result.data.message || 'Action failed');
        }

    } finally {
        button.disabled = false;
    }
};

// ==============================
// REVIEWS AND RATING
// ==============================

async function openReviews(id) {

    const dress = dresses.find(d => d.id === id);

    if (!dress) return;

    reviewDressId = id;
    selectedRating = 0;

    el('reviewTitle').textContent =
        dress.name + ' — Reviews';

    el('reviewComment').value = '';

    el('reviewForm').hidden = !hasRole('CUSTOMER');

    document.querySelectorAll('[data-star]')
        .forEach(button => {
            button.textContent = '☆';
        });

    const result = await api(
        `/api/v1/dresses/${id}/reviews`,
        {},
        false
    );

    if (result.status !== 200) {
        toast('Cannot load reviews');
        return;
    }

    if (reviewDressId !== id) return;

    el('reviewList').innerHTML = result.data.map(r => `
        <article class="review-item">

            <div class="dress-rating">
                ${stars(r.rating)}
            </div>

            <p>${escapeHtml(r.comment)}</p>

            ${hasRole('ADMIN')
        ? `<button class="delete-button"
                           data-delete-review="${Number(r.id)}">
                    Delete review
                   </button>`
        : ''}

        </article>
    `).join('') || '<p>No reviews yet.</p>';

    if (!el('reviewDialog').open) {
        el('reviewDialog').showModal();
    }
}

el('starPicker').onclick = event => {

    const button = event.target.closest('[data-star]');

    if (!button) return;

    selectedRating = Number(button.dataset.star);

    document.querySelectorAll('[data-star]')
        .forEach(item => {

            item.textContent =
                Number(item.dataset.star) <= selectedRating
                    ? '★'
                    : '☆';
        });
};

el('reviewForm').onsubmit = async event => {

    event.preventDefault();

    if (!selectedRating) {

        toast('Please select a rating');

        return;
    }

    const comment = el('reviewComment').value.trim();

    if (!comment) {
        toast('Please write your review');
        return;
    }

    const button = event.submitter;
    button.disabled = true;

    try {

        const result = await api(
            `/api/v1/dresses/${reviewDressId}/reviews`,
            {
                method: 'POST',
                body: JSON.stringify({
                    rating: selectedRating,
                    comment
                })
            }
        );

        if (result.status === 200) {

            toast('Thank you for your review ♡');

            await loadDresses();
            await openReviews(reviewDressId);

        } else {

            toast(result.data.message || 'Cannot save review');
        }

    } finally {
        button.disabled = false;
    }
};

el('reviewList').onclick = async event => {

    const button = event.target.closest('[data-delete-review]');

    if (!button) return;

    if (!confirm('Delete this review?')) return;

    const result = await api(
        `/api/v1/admin/reviews/${button.dataset.deleteReview}`,
        {
            method: 'DELETE'
        }
    );

    if (result.status === 200) {

        await loadDresses();
        await openReviews(reviewDressId);
        await loadAdmin();

        toast('Review deleted');

    } else {

        toast('Cannot delete review');
    }
};

// ==============================
// ADMIN DASHBOARD
// ==============================

async function loadAdmin() {

    if (!hasRole('ADMIN')) return;

    const requestGeneration = generation;

    const result = await api('/api/v1/admin/statistics');

    if (requestGeneration !== generation) return;

    if (result.status === 200) {

        el('statDresses').textContent =
            result.data.dresses;

        el('statBookings').textContent =
            result.data.bookings;

        el('statReviews').textContent =
            result.data.reviews;

        el('statRating').textContent =
            Number(result.data.average_rating).toFixed(1);
    }

    el('adminDressList').innerHTML = dresses.map(d => `
        <div class="admin-dress-row">

            <img src="${escapeHtml(d.image)}"
                 alt="${escapeHtml(d.name)}">

            <strong>
                ${escapeHtml(d.name)} — ${money(d.price)}
            </strong>

            <button data-edit-dress="${d.id}">
                Edit
            </button>

            <button class="delete-button"
                    data-delete-dress="${d.id}">
                Delete
            </button>

        </div>
    `).join('');
}

function clearDressForm() {

    el('dressForm').reset();

    el('editDressId').value = '';

    el('dressFormTitle').textContent = 'Add new dress';
}

el('cancelEdit').onclick = clearDressForm;

el('dressForm').onsubmit = async event => {

    event.preventDefault();

    const id = el('editDressId').value;

    const dress = {
        name: el('dressName').value.trim(),
        category: el('dressCategory').value,
        color: el('dressColor').value.trim(),
        price: Number(el('dressPrice').value),
        sizes: el('dressSizes').value
            .trim()
            .toUpperCase()
            .replace(/\s+/g, ' '),
        image: el('dressImage').value.trim(),
        description: el('dressDescription').value.trim()
    };

    const button = event.submitter;
    button.disabled = true;

    try {

        const result = await api(
            id
                ? `/api/v1/admin/dresses/${id}`
                : '/api/v1/admin/dresses',
            {
                method: id ? 'PUT' : 'POST',
                body: JSON.stringify(dress)
            }
        );

        if (result.status === 200 || result.status === 201) {

            toast(id ? 'Dress updated ♡' : 'New dress added ♡');

            clearDressForm();

            await loadDresses();
            await loadAdmin();

        } else {

            toast(result.data.message || 'Cannot save dress');
        }

    } finally {
        button.disabled = false;
    }
};

el('adminDressList').onclick = async event => {

    const button = event.target.closest('button');

    if (!button) return;

    if (button.dataset.editDress) {

        const dress = dresses.find(
            d => d.id === Number(button.dataset.editDress)
        );

        if (!dress) return;

        el('editDressId').value = dress.id;
        el('dressName').value = dress.name;
        el('dressCategory').value = dress.category;
        el('dressColor').value = dress.color;
        el('dressPrice').value = dress.price;
        el('dressSizes').value = dress.sizes.join(' ');
        el('dressImage').value = dress.image;
        el('dressDescription').value = dress.description || '';

        el('dressFormTitle').textContent = 'Edit dress';

        el('dressForm').scrollIntoView({
            behavior: 'smooth'
        });
    }

    if (button.dataset.deleteDress) {

        if (!confirm('Remove this dress from the collection?')) {
            return;
        }

        const id = Number(button.dataset.deleteDress);

        const result = await api(
            `/api/v1/admin/dresses/${id}`,
            {
                method: 'DELETE'
            }
        );

        if (result.status === 200) {

            compared.delete(id);

            updateCompare();

            await loadDresses();
            await loadAdmin();

            toast('Dress removed');

        } else {

            toast(result.data.message || 'Cannot remove dress');
        }
    }
};

// ==============================
// PERSONAL STYLIST
// ==============================

el('stylistForm').onsubmit = event => {

    event.preventDefault();

    const occasion = el('stylistCategory').value;
    const size = el('stylistSize').value;
    const budget = Number(el('stylistBudget').value);

    const matches = dresses.filter(d =>

        d.category === occasion

        && d.sizes.includes(size)

        && d.price <= budget

    ).sort((a, b) =>
        b.rating - a.rating || a.price - b.price
    );

    el('stylistResults').innerHTML =
        matches.slice(0, 3).map(dressCard).join('')
        || '<p>No matching dresses. Try another budget or size.</p>';

    toast(
        matches.length
            ? 'Your personal selection is ready ♡'
            : 'Try different preferences'
    );
};

// ==============================
// COMPARE DRESSES
// ==============================

function updateCompare() {

    el('compareCount').textContent = compared.size;

    el('compareButton').hidden = compared.size === 0;
}

function toggleCompare(id) {

    if (compared.has(id)) {

        compared.delete(id);

    } else {

        if (compared.size >= 2) {

            toast('You can compare only two dresses');

            return;
        }

        compared.add(id);
    }

    updateCompare();
    catalog();

    document.querySelectorAll('[data-compare]')
        .forEach(button => {

            button.textContent =
                compared.has(Number(button.dataset.compare))
                    ? '✓ Selected'
                    : '+ Compare dress';
        });
}

el('compareButton').onclick = () => {

    if (compared.size !== 2) {

        toast('Please select two dresses');

        return;
    }

    const selected = dresses.filter(
        d => compared.has(d.id)
    );

    if (selected.length !== 2) {

        toast('One of these dresses is no longer available');

        compared.clear();
        updateCompare();
        catalog();

        return;
    }

    el('compareResults').innerHTML = `
        <div class="compare-grid">

            ${selected.map(d => `
                <article>

                    <img src="${escapeHtml(d.image)}"
                         alt="${escapeHtml(d.name)}">

                    <h3>${escapeHtml(d.name)}</h3>

                    <p>${money(d.price)}</p>

                    <p>Color: ${escapeHtml(d.color)}</p>

                    <p>Sizes: ${escapeHtml(d.sizes.join(', '))}</p>

                    <p>${escapeHtml(d.category)}</p>

                    <div class="dress-rating">
                        ${stars(d.rating)}
                    </div>

                </article>
            `).join('')}

        </div>
    `;

    el('compareDialog').showModal();
};

// ==============================
// GLOBAL BUTTON HANDLERS
// ==============================

document.addEventListener('click', event => {

    const button = event.target.closest('button');

    if (!button) return;

    if (button.dataset.book) {
        openBooking(Number(button.dataset.book));
    }

    if (button.dataset.fav) {
        toggleFavorite(Number(button.dataset.fav));
    }

    if (button.dataset.review) {
        openReviews(Number(button.dataset.review));
    }

    if (button.dataset.compare) {
        toggleCompare(Number(button.dataset.compare));
    }

    if (button.dataset.close) {
        el(button.dataset.close).close();
    }
});

// ==============================
// START APPLICATION
// ==============================

updateRoleInterface();

loadDresses();