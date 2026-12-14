const el = id => document.getElementById(id);

let accessToken = null;
let currentRoles = [];
let pendingBooking = null;
let chosen = null;
let deadline = 0;
let timer = null;
let generation = 0;
let busy = false;

let category = 'All dresses';
let onlyFav = false;

let favorites = new Set();

try {
    favorites = new Set(
        JSON.parse(
            localStorage.getItem('belle-favorites') || '[]'
        )
    );
} catch {}

// 15 beautiful dresses

const dresses = [
    {
        id: 1,
        name: 'Rose Enchantée',
        category: 'Ball gowns',
        price: 18000,
        sizes: ['XS', 'S', 'M'],
        tag: 'Princess favorite'
    },
    {
        id: 2,
        name: 'Midnight Cinderella',
        category: 'Ball gowns',
        price: 22000,
        sizes: ['S', 'M', 'L'],
        tag: 'Fairytale edit'
    },
    {
        id: 3,
        name: 'Golden Belle',
        category: 'Evening',
        price: 19000,
        sizes: ['XS', 'S', 'M'],
        tag: 'New arrival'
    },
    {
        id: 4,
        name: 'Lavender Dream',
        category: 'Evening',
        price: 15000,
        sizes: ['S', 'M', 'L'],
        tag: 'Limited edition'
    },
    {
        id: 5,
        name: 'Pearl Swan',
        category: 'Bridal',
        price: 28000,
        sizes: ['XS', 'S', 'M', 'L'],
        tag: 'Bridal collection'
    },
    {
        id: 6,
        name: 'Ruby Romance',
        category: 'Evening',
        price: 17000,
        sizes: ['S', 'M'],
        tag: 'Most loved'
    },
    {
        id: 7,
        name: 'Garden Fairy',
        category: 'Ball gowns',
        price: 16000,
        sizes: ['XS', 'S', 'M'],
        tag: 'Spring magic'
    },
    {
        id: 8,
        name: 'Blush Vow',
        category: 'Bridal',
        price: 25000,
        sizes: ['S', 'M', 'L'],
        tag: 'Soft romance'
    },
    {
        id: 9,
        name: 'Moonlight Muse',
        category: 'Evening',
        price: 20000,
        sizes: ['XS', 'M', 'L'],
        tag: 'Evening edit'
    },
    {
        id: 10,
        name: 'Emerald Queen',
        category: 'Evening',
        price: 24000,
        sizes: ['S', 'M', 'L'],
        tag: 'Royal collection'
    },
    {
        id: 11,
        name: 'Peach Aurora',
        category: 'Ball gowns',
        price: 21000,
        sizes: ['XS', 'S', 'M'],
        tag: 'New arrival'
    },
    {
        id: 12,
        name: 'Silver Stardust',
        category: 'Evening',
        price: 26000,
        sizes: ['S', 'M', 'L'],
        tag: 'Sparkle edition'
    },
    {
        id: 13,
        name: 'Ivory Duchess',
        category: 'Bridal',
        price: 35000,
        sizes: ['XS', 'S', 'M', 'L'],
        tag: 'Luxury bridal'
    },
    {
        id: 14,
        name: 'Black Velvet',
        category: 'Evening',
        price: 23000,
        sizes: ['S', 'M', 'L'],
        tag: 'Classic elegance'
    },
    {
        id: 15,
        name: 'Floral Fantasy',
        category: 'Ball gowns',
        price: 27000,
        sizes: ['XS', 'S', 'M'],
        tag: 'Garden collection'
    }
];

// Price format

function money(value) {
    return value.toLocaleString('en-US') + ' ₸';
}

// Dress image

function art(dress) {
    return `
        <img class="dress-photo"
             src="/images/dress-${dress.id}.jpg"
             alt="${dress.name}">
    `;
}

// Notifications

function toast(message) {

    el('toast').textContent = message;

    el('toast').style.display = 'block';

    clearTimeout(toast.timer);

    toast.timer = setTimeout(() => {
        el('toast').style.display = 'none';
    }, 4500);
}

// API response

function display(status, message) {

    el('httpStatus').textContent =
        status ? `HTTP ${status}` : 'Network error';

    el('notice').textContent = message;

    el('notice').className =
        status >= 200 && status < 300
            ? 'success'
            : 'error';
}

// Secure API requests

async function api(
    path,
    options = {},
    withToken = true
) {

    const headers = {
        'X-Correlation-Id':
            'web-' + crypto.randomUUID()
    };

    if (options.body) {
        headers['Content-Type'] =
            'application/json';
    }

    if (withToken && accessToken) {
        headers.Authorization =
            'Bearer ' + accessToken;
    }

    try {

        const response = await fetch(path, {
            ...options,
            headers
        });

        const data = await response.json()
            .catch(() => ({}));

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

async function locked(action) {

    if (busy) return;

    busy = true;

    try {
        await action();
    } finally {
        busy = false;
    }
}

// Display catalogue

function catalog() {

    el('favCount').textContent =
        favorites.size;

    const categories = [
        'All dresses',
        'Ball gowns',
        'Evening',
        'Bridal'
    ];

    el('categories').innerHTML =
        categories.map(item => `
            <button
                class="${category === item ? 'active' : ''}"
                data-category="${item}">
                ${item}
            </button>
        `).join('');

    const query =
        el('search').value.toLowerCase();

    const size =
        el('sizeFilter').value;

    const filtered = dresses.filter(dress => {

        return (
                category === 'All dresses'
                || dress.category === category
            )
            && (
                !onlyFav
                || favorites.has(dress.id)
            )
            && dress.name.toLowerCase().includes(query)
            && (
                !size
                || dress.sizes.includes(size)
            );
    });

    el('catalog').innerHTML =
        filtered.map(dress => `

            <article class="dress">

                <div class="dress-art">

                    ${art(dress)}

                    <span class="tag">
                        ${dress.tag}
                    </span>

                    <button class="heart"
                            data-fav="${dress.id}"
                            aria-label="Toggle favorite">
                        ${favorites.has(dress.id) ? '♥' : '♡'}
                    </button>

                </div>

                <div class="dress-info">

                    <small>
                        ${dress.category}
                        · ${dress.sizes.join(' / ')}
                    </small>

                    <h3>${dress.name}</h3>

                    <span class="price">
                        ${money(dress.price)}
                    </span>

                    <small>/ rental</small>

                    <button data-book="${dress.id}">
                        Reserve this dress ♡
                    </button>

                </div>

            </article>

        `).join('')
        || '<p>No dresses found.</p>';
}

// Categories

el('categories').onclick = event => {

    if (event.target.dataset.category) {

        category = event.target.dataset.category;

        catalog();
    }
};

el('search').oninput = catalog;

el('sizeFilter').onchange = catalog;

// Favorites

el('favorites').onclick = () => {

    onlyFav = !onlyFav;

    category = 'All dresses';

    catalog();

    el('collection').scrollIntoView();
};

function toggleFavorite(id) {

    if (favorites.has(id)) {
        favorites.delete(id);
    } else {
        favorites.add(id);
    }

    try {
        localStorage.setItem(
            'belle-favorites',
            JSON.stringify([...favorites])
        );
    } catch {}

    catalog();
}

// Booking window

function todayDate() {

    const now = new Date();

    return new Date(
        now.getTime()
        - now.getTimezoneOffset() * 60000
    ).toISOString().slice(0, 10);
}

function openBooking(id) {

    chosen = dresses.find(dress => dress.id === id);

    if (!chosen) return;

    el('bookingArt').innerHTML = art(chosen);

    el('bookingName').textContent =
        chosen.name;

    el('bookingPrice').textContent =
        money(chosen.price) + ' / rental';

    el('bookingSize').innerHTML =
        chosen.sizes.map(size =>
            `<option>${size}</option>`
        ).join('');

    const today = todayDate();

    el('bookingDate').min = today;
    el('bookingDate').value = today;

    el('returnDate').min = today;
    el('returnDate').value = today;

    const staff = currentRoles.includes('ROLE_STAFF');
    el('staffCustomerField').hidden = !staff;
    el('staffCustomerEmail').required = staff;
    el('staffCustomerEmail').value = '';
    el('booking').showModal();
}

el('catalog').onclick = event => {

    const favorite =
        event.target.dataset.fav;

    const booking =
        event.target.dataset.book;

    if (favorite !== undefined) {
        toggleFavorite(Number(favorite));
    }

    if (booking !== undefined) {
        openBooking(Number(booking));
    }
};

el('closeBooking').onclick = () => {
    el('booking').close();
};

el('bookingDate').onchange = () => {

    el('returnDate').min =
        el('bookingDate').value;

    if (
        el('returnDate').value
        < el('bookingDate').value
    ) {
        el('returnDate').value =
            el('bookingDate').value;
    }
};

// Registration and login tabs

function showLogin() {

    el('loginPane').hidden = false;

    el('registerPane').hidden = true;

    el('showLogin').className = '';

    el('showRegister').className =
        'secondary';
}

function showRegister() {

    el('loginPane').hidden = true;

    el('registerPane').hidden = false;

    el('showLogin').className =
        'secondary';

    el('showRegister').className = '';
}

el('showLogin').onclick = showLogin;

el('showRegister').onclick = showRegister;

// Registration

el('registerForm').onsubmit = event => {

    event.preventDefault();

    locked(async () => {

        const response = await api(
            '/api/v1/auth/register',
            {
                method: 'POST',
                body: JSON.stringify({

                    fullName:
                        el('regName').value.trim(),

                    email:
                        el('regEmail').value
                            .trim()
                            .toLowerCase(),

                    phone:
                        el('regPhone').value.trim(),

                    password:
                    el('regPassword').value
                })
            },
            false
        );

        if (response.status === 201) {

            display(
                201,
                'Account created! Please sign in.'
            );

            toast('Welcome to Belle & Bloom! ♡');

            el('username').value =
                response.data.username;

            el('registerForm').reset();

            showLogin();

            el('password').focus();

        } else {

            display(
                response.status,
                response.data.message
                || 'Registration failed'
            );
        }
    });
};

// Login

el('loginForm').onsubmit = event => {

    event.preventDefault();

    locked(async () => {

        const g = generation;

        const response = await api(
            '/api/v1/auth/login',
            {
                method: 'POST',
                body: JSON.stringify({

                    username:
                        el('username').value.trim(),

                    password:
                    el('password').value
                })
            },
            false
        );

        if (g !== generation) return;

        if (
            response.status !== 200
            || !response.data.accessToken
        ) {

            display(
                response.status,
                response.data.message
                || 'Incorrect username or password'
            );

            return;
        }

        accessToken =
            response.data.accessToken;

        const me = await api('/api/me');

        if (g !== generation) return;

        if (me.status !== 200) {

            logout();

            display(
                me.status,
                'Cannot load account'
            );

            return;
        }

        currentRoles =
            me.data.authorities || [];

        el('who').textContent =
            me.data.username;

        el('role').textContent =
            currentRoles.join(', ');

        el('authPane').hidden = true;

        el('sessionPane').hidden = false;
        updateRoleInterface();

        el('password').value = '';

        deadline =
            Date.now()
            + Number(
                response.data.expiresIn || 900
            ) * 1000;

        clearInterval(timer);

        timer = setInterval(tick, 1000);

        tick();

        display(
            200,
            'Successfully signed in!'
        );

        toast('Welcome back, princess!');

        await refreshBookings();

        if (pendingBooking) {

            const booking = pendingBooking;

            pendingBooking = null;

            if (currentRoles.includes('ROLE_STAFF')) {
                openBooking(booking.dressId);
            } else {
                await submitBooking(booking);
            }
        }
    });
};

// JWT session timer

function tick() {

    const seconds = Math.max(
        0,
        Math.ceil(
            (deadline - Date.now()) / 1000
        )
    );

    const minutes = Math.floor(seconds / 60);

    const remaining =
        String(seconds % 60).padStart(2, '0');

    el('expiry').textContent =
        `Session: ${minutes}:${remaining}`;

    if (seconds === 0) {
        logout('Session expired. Sign in again.');
    }
}

// Logout

function logout(message = 'Signed out') {

    generation++;

    accessToken = null;

    currentRoles = [];
    updateRoleInterface();

    pendingBooking = null;

    clearInterval(timer);

    deadline = 0;

    el('authPane').hidden = false;

    el('sessionPane').hidden = true;

    el('myBookings').replaceChildren();

    el('password').value = '';

    el('who').textContent = '';

    el('role').textContent = '';

    el('expiry').textContent = '';

    showLogin();

    display(200, message);
}

el('logout').onclick = () => logout();

// Submit reservation

async function submitBooking(booking) {

    const g = generation;

    const response = await api(
        '/api/v1/customer/bookings',
        {
            method: 'POST',
            body: JSON.stringify(booking)
        }
    );

    if (g !== generation) return;

    if (response.status === 401) {

        logout('Please sign in again.');

        return;
    }

    if (response.status === 201) {

        display(
            201,
            'Your dress has been reserved!'
        );

        toast('Reservation successful! ♡');

        await refreshBookings();

    } else {

        display(
            response.status,
            response.data.message
            || 'Reservation failed'
        );

        toast(
            response.data.message
            || 'Reservation failed'
        );
    }
}

el('bookingForm').onsubmit = event => {

    event.preventDefault();

    if (!chosen) return;

    const booking = {

        dressId: chosen.id,

        size:
        el('bookingSize').value,

        pickup:
        el('bookingDate').value,

        due:
        el('returnDate').value
    };

    if (currentRoles.includes('ROLE_STAFF')) {
        booking.customerEmail = el('staffCustomerEmail').value.trim();
    }

    if (booking.due < booking.pickup) {

        toast('Please select valid dates.');

        return;
    }

    el('booking').close();

    el('studio').scrollIntoView();

    if (!accessToken) {

        pendingBooking = booking;

        toast('Sign in or create an account.');

        return;
    }

    locked(() => submitBooking(booking));
};

// Status names

function statusLabel(status) {

    const labels = {

        BOOKED: 'Reserved',

        RENTED: 'Currently rented',

        RETURNED: 'Returned'
    };

    return labels[status] || status;
}

// Rental actions

function actionButton(label, path) {

    const button =
        document.createElement('button');

    button.textContent = label;

    button.onclick = () => {

        locked(async () => {

            const g = generation;

            const response = await api(
                path,
                {method: 'POST'}
            );

            if (g !== generation) return;

            if (response.status === 401) {

                logout('Please sign in again.');

                return;
            }

            display(
                response.status,
                response.data.message
                || (
                    response.status === 200
                        ? 'Operation successful'
                        : 'Operation failed'
                )
            );

            await refreshBookings();
        });
    };

    return button;
}

// My bookings

async function refreshBookings() {

    if (!accessToken) return;

    const g = generation;

    const response = await api(
        '/api/v1/customer/bookings'
    );

    if (g !== generation) return;

    const root = el('myBookings');

    root.replaceChildren();

    if (response.status === 401) {

        logout('Session expired.');

        return;
    }

    if (response.status !== 200) {

        root.textContent =
            'Cannot load reservations.';

        return;
    }

    if (
        !Array.isArray(response.data)
        || response.data.length === 0
    ) {

        root.textContent =
            'You have no reservations yet.';

        return;
    }

    const customer =
        currentRoles.includes('ROLE_CUSTOMER');

    const staff =
        currentRoles.includes('ROLE_STAFF');

    for (const booking of response.data) {

        const card =
            document.createElement('article');

        card.className = 'booking-card';

        const title =
            document.createElement('h3');

        title.textContent = booking.title;

        card.append(title);

        const status =
            document.createElement('span');

        status.className =
            'booking-status ' + booking.status;

        status.textContent =
            statusLabel(booking.status);

        card.append(status);

        const dates =
            document.createElement('p');

        dates.textContent =
            `Pickup: ${booking.pickup} · Return: ${booking.due}`;

        card.append(dates);

        if (staff) {

            const owner =
                document.createElement('p');

            owner.textContent =
                'Customer: ' + booking.username;

            card.append(owner);
        }

        if (booking.return_requested) {

            const note =
                document.createElement('p');

            note.textContent =
                'Return request submitted';

            note.className = 'success';

            card.append(note);
        }

        // Customer requests a return

        if (
            customer
            && booking.status === 'RENTED'
            && !booking.return_requested
        ) {

            card.append(
                actionButton(
                    'Request return ♡',
                    '/api/v1/customer/bookings/'
                    + booking.id
                    + '/return'
                )
            );
        }

        // Staff hands over the dress

        if (
            (staff)
            && booking.status === 'BOOKED'
        ) {

            card.append(
                actionButton(
                    'Hand over dress',
                    '/api/v1/rentals/'
                    + booking.id
                    + '/start'
                )
            );
        }

        // Staff confirms the return

        if (
            staff
            && booking.status === 'RENTED'
        ) {

            card.append(
                actionButton(
                    'Confirm return',
                    '/api/v1/rentals/'
                    + booking.id
                    + '/complete'
                )
            );
        }

        root.append(card);
    }
}

el('refreshBookings').onclick = () => {
    locked(refreshBookings);
};

// Initial page

el('heroArt').innerHTML = art(dresses[0]);

catalog();
function updateRoleInterface() {
    const staff = currentRoles.includes('ROLE_STAFF');
    document.body.classList.toggle('staff-mode', staff);
    el('dashboardTitle').textContent = staff ? 'Staff Dashboard' : 'My rental dashboard';
    el('reservationsTitle').textContent = staff ? 'All customer reservations' : 'My reservations';
    el('dashboardCatalog').textContent = staff ? 'Create customer booking' : 'Find another dress ♡';
}
