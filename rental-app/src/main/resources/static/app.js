
"use strict";

/* =========================================
   BELLE & BLOOM
   Minimal Dress Rental
   ========================================= */

const $ = id => document.getElementById(id);

const PAGE = document.body.dataset.page;

const API = {
    login: "/api/v1/auth/login",
    register: "/api/v1/auth/register",
    me: "/api/me",
    dresses: "/api/v1/dresses",
    bookings: "/api/v1/customer/bookings",
    rentals: "/api/v1/rentals",
    adminDresses: "/api/v1/admin/dresses"
};

const TOKEN_KEY = "belle_bloom_token";
const EXPIRY_KEY = "belle_bloom_expiry";
const PENDING_KEY = "belle_bloom_pending_dress";

let accessToken = sessionStorage.getItem(TOKEN_KEY);

let currentUser = null;
let currentRoles = [];

let dresses = [];
let bookings = [];

let selectedDress = null;
let selectedBooking = null;
let selectedDeleteDress = null;

let toastTimer = null;
let sessionTimer = null;


/* =========================================
   1. HELPER FUNCTIONS
   ========================================= */

function on(id, event, handler) {
    const element = $(id);

    if (element) {
        element.addEventListener(event, handler);
    }
}

function text(id, value) {
    const element = $(id);

    if (element) {
        element.textContent = value ?? "";
    }
}

function show(id, visible = true) {
    const element = $(id);

    if (element) {
        element.hidden = !visible;
    }
}

function value(id) {
    return $(id)?.value ?? "";
}

function setValue(id, newValue) {
    if ($(id)) {
        $(id).value = newValue ?? "";
    }
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function money(amount) {
    return new Intl.NumberFormat("ru-RU")
        .format(Number(amount) || 0) + " ₸";
}

function normalize(value) {
    return String(value ?? "")
        .trim()
        .toLowerCase();
}

function safeImage(path) {
    const image = String(path ?? "");

    if (/^\/images\/[a-zA-Z0-9._-]+$/.test(image)) {
        return image;
    }

    return "/images/dress-1.jpg";
}

function dressSizes(dress) {
    if (Array.isArray(dress?.sizes)) {
        return dress.sizes;
    }

    return String(dress?.sizes ?? "")
        .split(/[\s,]+/)
        .filter(Boolean);
}

function today() {
    const date = new Date();

    const year = date.getFullYear();

    const month = String(
        date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function formatDate(date) {
    if (!date) {
        return "—";
    }

    const parsed = new Date(
        String(date).slice(0, 10) + "T00:00:00"
    );

    if (Number.isNaN(parsed.getTime())) {
        return String(date);
    }

    return parsed.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function rentalDays(pickup, due) {
    if (!pickup || !due) {
        return 0;
    }

    const start = Date.parse(
        pickup + "T00:00:00Z"
    );

    const end = Date.parse(
        due + "T00:00:00Z"
    );

    if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        end < start
    ) {
        return 0;
    }

    return Math.round(
        (end - start) / 86400000
    ) + 1;
}

function showError(id, message) {
    text(id, message);
    show(id, true);
}

function clearError(id) {
    text(id, "");
    show(id, false);
}

function setBusy(id, busy, label) {
    const button = $(id);

    if (!button) {
        return;
    }

    if (busy) {
        button.dataset.originalText =
            button.textContent.trim();

        button.disabled = true;
        button.textContent = label || "Please wait...";
    } else {
        button.disabled = false;

        if (button.dataset.originalText) {
            button.textContent =
                button.dataset.originalText;

            delete button.dataset.originalText;
        }
    }
}

function toast(message, type = "success") {
    const element = $("toast");

    if (!element) {
        return;
    }

    clearTimeout(toastTimer);

    element.textContent = message;
    element.className = `toast ${type}`;
    element.hidden = false;

    toastTimer = setTimeout(() => {
        element.hidden = true;
    }, 3500);
}

function openDialog(id) {
    const dialog = $(id);

    if (dialog && !dialog.open) {
        dialog.showModal();
    }
}

function closeDialog(id) {
    const dialog = $(id);

    if (dialog?.open) {
        dialog.close();
    }
}


/* =========================================
   2. BACKEND API
   ========================================= */

async function request(
    url,
    method = "GET",
    body = null,
    authenticated = true
) {
    const headers = {
        "Accept": "application/json"
    };

    if (body !== null) {
        headers["Content-Type"] =
            "application/json";
    }

    if (authenticated && accessToken) {
        headers["Authorization"] =
            `Bearer ${accessToken}`;
    }

    let response;

    try {
        response = await fetch(url, {
            method,
            headers,
            cache: "no-store",

            body: body !== null
                ? JSON.stringify(body)
                : undefined
        });
    } catch (error) {
        throw new Error(
            "Cannot connect to the server."
        );
    }

    const raw = await response.text();

    let data = null;

    if (raw) {
        try {
            data = JSON.parse(raw);
        } catch {
            data = null;
        }
    }

    if (!response.ok) {
        if (
            response.status === 401 &&
            authenticated &&
            accessToken
        ) {
            clearSession();

            if (
                ["customer", "staff", "admin"]
                    .includes(PAGE)
            ) {
                window.location.replace(
                    "/login.html"
                );
            } else {
                updateHeader();
            }
        }

        let message =
            data?.message ||
            data?.detail ||
            data?.error ||
            "";

        if (typeof message !== "string") {
            message = "";
        }

        if (!message) {
            switch (response.status) {
                case 400:
                    message = "Invalid information.";
                    break;

                case 401:
                    message = "Invalid login or password.";
                    break;

                case 403:
                    message = "Access denied.";
                    break;

                case 404:
                    message = "Resource not found.";
                    break;

                case 409:
                    message =
                        "This operation conflicts with existing data.";
                    break;

                default:
                    message =
                        "Server error. Please try again.";
            }
        }

        const error = new Error(message);

        error.status = response.status;

        throw error;
    }

    return data;
}


/* =========================================
   3. JWT SESSION AND ROLES
   ========================================= */

function hasRole(role) {
    return currentRoles.includes(role);
}

function dashboardUrl() {
    if (hasRole("ADMIN")) {
        return "/admin.html";
    }

    if (hasRole("STAFF")) {
        return "/staff.html";
    }

    if (hasRole("CUSTOMER")) {
        return "/customer.html";
    }

    return "/login.html";
}

function clearSession() {
    accessToken = null;
    currentUser = null;
    currentRoles = [];

    clearTimeout(sessionTimer);

    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EXPIRY_KEY);
}

function saveSession(data) {
    if (!data?.accessToken) {
        throw new Error(
            "Server did not return an access token."
        );
    }

    accessToken = data.accessToken;

    const expiresIn =
        Number(data.expiresIn) || 900;

    const expiry =
        Date.now() + expiresIn * 1000;

    sessionStorage.setItem(
        TOKEN_KEY,
        accessToken
    );

    sessionStorage.setItem(
        EXPIRY_KEY,
        String(expiry)
    );

    scheduleExpiry();
}

function scheduleExpiry() {
    clearTimeout(sessionTimer);

    const expiry = Number(
        sessionStorage.getItem(EXPIRY_KEY)
    );

    if (!expiry) {
        return;
    }

    const remaining = expiry - Date.now();

    if (remaining <= 0) {
        expireSession();
        return;
    }

    sessionTimer = setTimeout(
        expireSession,
        remaining
    );
}

function expireSession() {
    clearSession();

    if (
        ["customer", "staff", "admin"]
            .includes(PAGE)
    ) {
        window.location.replace("/login.html");
    } else {
        updateHeader();

        closeDialog("bookingDialog");

        toast(
            "Session expired. Please sign in again.",
            "error"
        );
    }
}

async function loadProfile() {
    if (!accessToken) {
        return false;
    }

    const profile = await request(API.me);

    currentUser = profile;

    const authorities =
        profile.authorities ||
        profile.roles ||
        [];

    currentRoles = authorities
        .map(role => {
            const name =
                typeof role === "string"
                    ? role
                    : role.authority;

            return String(name || "")
                .replace(/^ROLE_/, "")
                .toUpperCase();
        })
        .filter(Boolean);

    if (
        !hasRole("CUSTOMER") &&
        !hasRole("STAFF") &&
        !hasRole("ADMIN")
    ) {
        throw new Error(
            "Your account has no supported role."
        );
    }

    return true;
}

async function restoreSession() {
    if (!accessToken) {
        return false;
    }

    const expiry = Number(
        sessionStorage.getItem(EXPIRY_KEY)
    );

    if (!expiry || Date.now() >= expiry) {
        clearSession();
        return false;
    }

    try {
        await loadProfile();

        scheduleExpiry();

        return true;
    } catch (error) {
        clearSession();

        return false;
    }
}

function updateHeader() {
    const account = $("accountLink");

    if (account) {
        account.textContent = currentUser
            ? "My Account"
            : "Sign in";

        account.href = currentUser
            ? dashboardUrl()
            : "/login.html";
    }

    show("registerLink", !currentUser);
}

function logout() {
    clearSession();

    sessionStorage.removeItem(PENDING_KEY);

    window.location.replace("/index.html");
}

function protectDashboard(requiredRole) {
    if (!currentUser) {
        window.location.replace("/login.html");
        return false;
    }

    if (!hasRole(requiredRole)) {
        window.location.replace(dashboardUrl());
        return false;
    }

    text(
        "userInfo",
        currentUser.username
    );

    show("dashboard", true);

    return true;
}


/* =========================================
   4. LOGIN
   ========================================= */

async function login(event) {
    event.preventDefault();

    clearError("loginError");

    const username =
        value("loginUsername").trim();

    const password =
        value("loginPassword");

    if (!username || !password) {
        showError(
            "loginError",
            "Enter your username and password."
        );

        return;
    }

    setBusy(
        "loginSubmit",
        true,
        "Signing in..."
    );

    try {
        const data = await request(
            API.login,
            "POST",
            {
                username: username.includes("@")
                    ? username.toLowerCase()
                    : username,

                password
            },
            false
        );

        saveSession(data);

        await loadProfile();

        const pendingDress =
            sessionStorage.getItem(PENDING_KEY);

        if (
            pendingDress &&
            hasRole("CUSTOMER")
        ) {
            window.location.replace(
                "/collection.html"
            );

            return;
        }

        sessionStorage.removeItem(PENDING_KEY);

        window.location.replace(
            dashboardUrl()
        );

    } catch (error) {
        clearSession();

        showError(
            "loginError",
            error.message
        );
    } finally {
        setBusy("loginSubmit", false);
    }
}


/* =========================================
   5. REGISTER
   ========================================= */

async function register(event) {
    event.preventDefault();

    clearError("registerError");
    show("registerSuccess", false);

    const fullName =
        value("registerName").trim();

    const email =
        value("registerEmail")
            .trim()
            .toLowerCase();

    const phone =
        value("registerPhone").trim();

    const password =
        value("registerPassword");

    const confirmPassword =
        value("confirmPassword");

    if (!fullName || !email || !phone) {
        showError(
            "registerError",
            "Please complete all fields."
        );

        return;
    }

    if (
        fullName.length > 100 ||
        email.length > 100 ||
        phone.length > 30
    ) {
        showError(
            "registerError",
            "One of the fields is too long."
        );

        return;
    }

    if (
        password.length < 8 ||
        password.length > 64 ||
        new TextEncoder().encode(password).length > 72
    ) {
        showError(
            "registerError",
            "Use a password between 8 and 64 characters, with no more than 72 UTF-8 bytes."
        );

        return;
    }

    if (password !== confirmPassword) {
        showError(
            "registerError",
            "Passwords do not match."
        );

        return;
    }

    setBusy(
        "registerSubmit",
        true,
        "Creating account..."
    );

    try {
        await request(
            API.register,
            "POST",
            {
                email,
                fullName,
                phone,
                password
            },
            false
        );

        text(
            "registerSuccess",
            "Account created successfully!"
        );

        show("registerSuccess", true);

        $("registerForm").reset();

        window.location.replace(
            "/login.html"
        );

    } catch (error) {
        showError(
            "registerError",
            error.message
        );
    } finally {
        setBusy("registerSubmit", false);
    }
}


/* =========================================
   6. LOAD DRESSES FROM DATABASE
   ========================================= */

async function fetchDresses() {
    const data = await request(
        API.dresses,
        "GET",
        null,
        false
    );

    if (!Array.isArray(data)) {
        throw new Error(
            "Invalid dress catalog response."
        );
    }

    dresses = data;

    return dresses;
}

async function loadCatalog() {
    show("catalogLoading", true);
    show("catalogError", false);
    show("emptyState", false);

    if ($("catalog")) {
        $("catalog").innerHTML = "";
    }

    try {
        await fetchDresses();

        renderCatalog();

    } catch (error) {
        show("catalogError", true);

        text(
            "dressCount",
            "Unable to load dresses"
        );

        toast(error.message, "error");

    } finally {
        show("catalogLoading", false);
    }
}


/* =========================================
   7. COLLECTION CARDS
   ========================================= */

function dressCard(dress) {
    const id = Number(dress.id);

    const sizes = dressSizes(dress)
        .map(size => `
            <span>${escapeHtml(size)}</span>
        `)
        .join("");

    const admin = hasRole("ADMIN");

    return `
        <article class="dress-card">

            <a class="dress-image"
               href="${admin
        ? "/admin.html"
        : "/register.html"}"
               data-book="${id}"
               aria-label="Select ${escapeHtml(dress.name)}">

                <img
                    src="${escapeHtml(safeImage(dress.image))}"
                    alt="${escapeHtml(dress.name)}"
                    loading="lazy"
                >

            </a>

            <div class="dress-info">

                <span class="dress-category">
                    ${escapeHtml(dress.category)}
                </span>

                <h3>
                    ${escapeHtml(dress.name)}
                </h3>

                <div class="dress-sizes">
                    ${sizes}
                </div>

                <div class="dress-price">

                    ${money(dress.price)}

                    <small>/ day</small>

                </div>

                <div class="dress-actions">

                    <button
                        type="button"
                        class="btn btn-primary"
                        data-book="${id}">

                        ${admin
        ? "Manage dress"
        : "Book now"}

                    </button>

                </div>

            </div>

        </article>
    `;
}

function renderCatalog() {
    const container = $("catalog");

    if (!container) {
        return;
    }

    const search =
        normalize(value("search"));

    const size =
        value("sizeFilter");

    const sort =
        value("priceSort");

    let filtered = dresses.filter(dress => {
        const matchesSearch =
            !search ||
            normalize(dress.name).includes(search);

        const matchesSize =
            !size ||
            dressSizes(dress).includes(size);

        return matchesSearch && matchesSize;
    });

    if (sort === "asc") {
        filtered.sort(
            (a, b) => Number(a.price) - Number(b.price)
        );
    }

    if (sort === "desc") {
        filtered.sort(
            (a, b) => Number(b.price) - Number(a.price)
        );
    }

    text(
        "dressCount",
        `${filtered.length} dresses`
    );

    show(
        "emptyState",
        filtered.length === 0
    );

    container.innerHTML = filtered
        .map(dressCard)
        .join("");
}

function resetFilters() {
    setValue("search", "");
    setValue("sizeFilter", "");
    setValue("priceSort", "");

    renderCatalog();
}


/* =========================================
   8. SELECT DRESS
   ========================================= */

function selectDress(id) {
    const dress = dresses.find(
        item => Number(item.id) === Number(id)
    );

    if (!dress) {
        toast("Dress not found.", "error");
        return;
    }

    // Guest must register first.

    if (!currentUser) {
        sessionStorage.setItem(
            PENDING_KEY,
            String(id)
        );

        window.location.href =
            "/register.html";

        return;
    }

    // Admin manages the catalog only.

    if (hasRole("ADMIN")) {
        window.location.href =
            "/admin.html";

        return;
    }

    // Customer or Staff can book.

    if (
        hasRole("CUSTOMER") ||
        hasRole("STAFF")
    ) {
        openBooking(dress);
    }
}

function restorePendingDress() {
    const pending =
        sessionStorage.getItem(PENDING_KEY);

    if (!pending || !hasRole("CUSTOMER")) {
        return;
    }

    sessionStorage.removeItem(PENDING_KEY);

    const dress = dresses.find(
        item =>
            Number(item.id) === Number(pending)
    );

    if (dress) {
        openBooking(dress);
    } else {
        toast(
            "The selected dress is no longer available.",
            "error"
        );
    }
}


/* =========================================
   9. BOOKING WINDOW
   ========================================= */

function openBooking(dress) {
    selectedDress = dress;

    clearError("bookingError");

    $("bookingForm")?.reset();

    text("bookingTitle", dress.name);

    text(
        "bookingDressPrice",
        money(dress.price) + " / day"
    );

    if ($("bookingImage")) {
        $("bookingImage").src =
            safeImage(dress.image);

        $("bookingImage").alt =
            dress.name;
    }

    const sizeSelect = $("bookingSize");

    if (sizeSelect) {
        sizeSelect.innerHTML = `
            <option value="">
                Select size
            </option>
        `;

        dressSizes(dress).forEach(size => {
            const option =
                document.createElement("option");

            option.value = size;
            option.textContent = size;

            sizeSelect.appendChild(option);
        });
    }

    const date = today();

    if ($("pickup")) {
        $("pickup").min = date;
        $("pickup").value = date;
    }

    if ($("due")) {
        $("due").min = date;
        $("due").value = date;
    }

    const staff = hasRole("STAFF");

    show("customerEmailBox", staff);

    if ($("customerEmail")) {
        $("customerEmail").required = staff;
        $("customerEmail").value = "";
    }

    updateBookingPrice();

    openDialog("bookingDialog");
}

function updateBookingPrice() {
    if (!selectedDress) {
        return;
    }

    const pickup = value("pickup");

    if ($("due")) {
        $("due").min = pickup || today();

        if (
            pickup &&
            value("due") < pickup
        ) {
            setValue("due", pickup);
        }
    }

    const days = rentalDays(
        value("pickup"),
        value("due")
    );

    const total =
        days * Number(selectedDress.price);

    text(
        "bookingDuration",
        `${days} ${days === 1 ? "day" : "days"}`
    );

    text(
        "bookingPrice",
        money(total)
    );
}


/* =========================================
   10. CREATE RESERVATION
   ========================================= */

async function createBooking(event) {
    event.preventDefault();

    clearError("bookingError");

    if (
        !currentUser ||
        !selectedDress ||
        (
            !hasRole("CUSTOMER") &&
            !hasRole("STAFF")
        )
    ) {
        showError(
            "bookingError",
            "Please sign in first."
        );

        return;
    }

    const size = value("bookingSize");
    const pickup = value("pickup");
    const due = value("due");

    if (
        !size ||
        !dressSizes(selectedDress).includes(size)
    ) {
        showError(
            "bookingError",
            "Select an available size."
        );

        return;
    }

    if (
        !pickup ||
        !due ||
        pickup < today() ||
        due < pickup
    ) {
        showError(
            "bookingError",
            "Select valid rental dates."
        );

        return;
    }

    const body = {
        dressId: Number(selectedDress.id),
        size,
        pickup,
        due
    };

    if (hasRole("STAFF")) {
        const customerEmail =
            value("customerEmail")
                .trim()
                .toLowerCase();

        if (!customerEmail) {
            showError(
                "bookingError",
                "Enter the customer's email."
            );

            return;
        }

        body.customerEmail = customerEmail;
    }

    setBusy(
        "bookingSubmit",
        true,
        "Confirming..."
    );

    try {
        await request(
            API.bookings,
            "POST",
            body
        );

        closeDialog("bookingDialog");

        selectedDress = null;

        const link = $("successAccountLink");

        if (link) {
            link.href = dashboardUrl();
        }

        openDialog("successDialog");

    } catch (error) {
        showError(
            "bookingError",
            error.message
        );
    } finally {
        setBusy("bookingSubmit", false);
    }
}


/* =========================================
   11. RESERVATION DATA
   ========================================= */

function bookingId(booking) {
    return String(
        booking.id ??
        booking.rental_id ??
        booking.rentalId ??
        ""
    );
}

function bookingDressName(booking) {
    return booking.dress_name ||
        booking.dressName ||
        String(booking.title || "Dress")
            .split("|")[0]
            .trim();
}

function bookingSize(booking) {
    return booking.size ||
        String(booking.title || "")
            .split("|")[1]
            ?.trim() ||
        "—";
}

function bookingCustomer(booking) {
    return booking.username ||
        booking.customerEmail ||
        booking.customer_email ||
        "—";
}

function bookingStatus(booking) {
    return String(
        booking.status || ""
    ).toUpperCase();
}

function returnRequested(booking) {
    const requested =
        booking.return_requested ??
        booking.returnRequested;

    return requested === true ||
        requested === "true";
}

function displayStatus(booking) {
    const status = bookingStatus(booking);

    if (
        status === "RENTED" &&
        returnRequested(booking)
    ) {
        return "RETURN_REQUESTED";
    }

    return status;
}

function statusBadge(booking) {
    const status = displayStatus(booking);

    const labels = {
        BOOKED: "Booked",
        RENTED: "Rented",
        RETURNED: "Returned",
        RETURN_REQUESTED: "Return requested"
    };

    const classes = {
        BOOKED: "status-booked",
        RENTED: "status-rented",
        RETURNED: "status-returned",
        RETURN_REQUESTED:
            "status-return-requested"
    };

    return `
        <span class="status ${classes[status] || ""}">
            ${escapeHtml(labels[status] || status)}
        </span>
    `;
}

function findBookingDress(booking) {
    const id =
        booking.dress_id ??
        booking.dressId;

    if (id !== undefined) {
        const found = dresses.find(
            dress =>
                Number(dress.id) === Number(id)
        );

        if (found) {
            return found;
        }
    }

    return dresses.find(
        dress =>
            normalize(dress.name) ===
            normalize(bookingDressName(booking))
    );
}

function bookingImage(booking) {
    const dress = findBookingDress(booking);

    const path =
        booking.dress_image ||
        booking.dressImage ||
        dress?.image;

    if (!path) {
        return "";
    }

    return safeImage(path);
}


/* =========================================
   12. LOAD RESERVATIONS
   ========================================= */

async function loadBookings() {
    show("bookingsLoading", true);
    show("bookingsEmpty", false);
    show("bookingsError", false);
    show("bookingsTable", false);

    if ($("bookings")) {
        $("bookings").innerHTML = "";
    }

    try {
        const data = await request(
            API.bookings
        );

        if (!Array.isArray(data)) {
            throw new Error(
                "Invalid reservations response."
            );
        }

        bookings = data;

        if (PAGE === "customer") {
            renderCustomerBookings();
        }

        if (PAGE === "staff") {
            renderStaffBookings();
        }

    } catch (error) {
        show("bookingsError", true);

        text(
            "bookingCount",
            "Unable to load reservations"
        );

        toast(error.message, "error");

    } finally {
        show("bookingsLoading", false);
    }
}


/* =========================================
   13. CUSTOMER DASHBOARD
   ========================================= */

function customerBookingCard(booking) {
    const id =
        escapeHtml(bookingId(booking));

    const name =
        bookingDressName(booking);

    const image =
        bookingImage(booking);

    const status =
        bookingStatus(booking);

    let action = "";

    if (
        status === "RENTED" &&
        !returnRequested(booking)
    ) {
        action = `
            <button
                type="button"
                class="btn btn-primary btn-small"
                data-return="${id}">

                Request return

            </button>
        `;
    }

    if (
        status === "RENTED" &&
        returnRequested(booking)
    ) {
        action = `
            <small>
                Waiting for staff confirmation
            </small>
        `;
    }

    return `
        <article class="reservation-card">

            ${image ? `
                <img
                    src="${escapeHtml(image)}"
                    alt="${escapeHtml(name)}"
                    loading="lazy"
                >
            ` : ""}

            <div class="reservation-info">

                <h3>
                    ${escapeHtml(name)}
                </h3>

                <p>
                    Size:
                    ${escapeHtml(bookingSize(booking))}
                </p>

                <p>
                    Pickup:
                    ${escapeHtml(formatDate(booking.pickup))}
                </p>

                <p>
                    Return:
                    ${escapeHtml(formatDate(booking.due))}
                </p>

            </div>

            <div class="reservation-actions">

                ${statusBadge(booking)}

                ${action}

            </div>

        </article>
    `;
}

function renderCustomerBookings() {
    const container = $("bookings");

    if (!container) {
        return;
    }

    container.innerHTML = bookings
        .map(customerBookingCard)
        .join("");

    show(
        "bookingsEmpty",
        bookings.length === 0
    );
}


/* =========================================
   14. CUSTOMER RETURN REQUEST
   ========================================= */

function openReturn(id) {
    selectedBooking = bookings.find(
        booking =>
            bookingId(booking) === String(id)
    );

    if (
        !selectedBooking ||
        bookingStatus(selectedBooking) !== "RENTED" ||
        returnRequested(selectedBooking)
    ) {
        toast(
            "This rental cannot be returned.",
            "error"
        );

        return;
    }

    clearError("returnError");

    text(
        "returnDressName",
        bookingDressName(selectedBooking)
    );

    openDialog("returnDialog");
}

async function confirmReturn() {
    if (
        !selectedBooking ||
        !hasRole("CUSTOMER")
    ) {
        return;
    }

    clearError("returnError");

    setBusy(
        "confirmReturn",
        true,
        "Sending..."
    );

    try {
        const id = encodeURIComponent(
            bookingId(selectedBooking)
        );

        await request(
            `${API.bookings}/${id}/return`,
            "POST"
        );

        closeDialog("returnDialog");

        selectedBooking = null;

        toast("Return request sent.");

        await loadBookings();

    } catch (error) {
        showError(
            "returnError",
            error.message
        );
    } finally {
        setBusy("confirmReturn", false);
    }
}


/* =========================================
   15. STAFF DASHBOARD
   ========================================= */

function staffBookingRow(booking) {
    const id =
        escapeHtml(bookingId(booking));

    const status =
        bookingStatus(booking);

    let action = "—";

    if (status === "BOOKED") {
        action = `
            <button
                type="button"
                class="btn btn-primary btn-small"
                data-start="${id}">

                Start rental

            </button>
        `;
    }

    if (status === "RENTED") {
        action = `
            <button
                type="button"
                class="btn btn-primary btn-small"
                data-complete="${id}">

                Complete rental

            </button>
        `;
    }

    return `
        <tr>

            <td>
                ${escapeHtml(bookingCustomer(booking))}
            </td>

            <td>
                <strong>
                    ${escapeHtml(bookingDressName(booking))}
                </strong>
            </td>

            <td>
                ${escapeHtml(bookingSize(booking))}
            </td>

            <td>
                ${escapeHtml(formatDate(booking.pickup))}
            </td>

            <td>
                ${escapeHtml(formatDate(booking.due))}
            </td>

            <td>
                ${statusBadge(booking)}
            </td>

            <td>
                ${action}
            </td>

        </tr>
    `;
}

function renderStaffBookings() {
    const container = $("bookings");

    if (!container) {
        return;
    }

    const search =
        normalize(value("bookingSearch"));

    const status =
        value("statusFilter");

    const filtered = bookings.filter(booking => {
        const matchesSearch =
            !search ||
            normalize(
                bookingCustomer(booking)
            ).includes(search) ||
            normalize(
                bookingDressName(booking)
            ).includes(search);

        const matchesStatus =
            !status ||
            displayStatus(booking) === status;

        return matchesSearch && matchesStatus;
    });

    container.innerHTML = filtered
        .map(staffBookingRow)
        .join("");

    text(
        "bookingCount",
        `${filtered.length} reservations`
    );

    show(
        "bookingsTable",
        filtered.length > 0
    );

    show(
        "bookingsEmpty",
        filtered.length === 0
    );
}


/* =========================================
   16. STAFF START RENTAL
   ========================================= */

function openStartRental(id) {
    selectedBooking = bookings.find(
        booking =>
            bookingId(booking) === String(id)
    );

    if (
        !selectedBooking ||
        bookingStatus(selectedBooking) !== "BOOKED"
    ) {
        toast(
            "Only booked rentals can be started.",
            "error"
        );

        return;
    }

    clearError("startRentalError");

    text(
        "startCustomerName",
        bookingCustomer(selectedBooking)
    );

    text(
        "startDressName",
        bookingDressName(selectedBooking)
    );

    text(
        "startDressSize",
        bookingSize(selectedBooking)
    );

    openDialog("startRentalDialog");
}

async function confirmStartRental() {
    if (
        !selectedBooking ||
        !hasRole("STAFF")
    ) {
        return;
    }

    clearError("startRentalError");

    setBusy(
        "confirmStartRental",
        true,
        "Starting..."
    );

    try {
        const id = encodeURIComponent(
            bookingId(selectedBooking)
        );

        await request(
            `${API.rentals}/${id}/start`,
            "POST"
        );

        closeDialog("startRentalDialog");

        selectedBooking = null;

        toast("Rental started successfully.");

        await loadBookings();

    } catch (error) {
        showError(
            "startRentalError",
            error.message
        );
    } finally {
        setBusy(
            "confirmStartRental",
            false
        );
    }
}


/* =========================================
   17. STAFF COMPLETE RENTAL
   ========================================= */

function openCompleteRental(id) {
    selectedBooking = bookings.find(
        booking =>
            bookingId(booking) === String(id)
    );

    if (
        !selectedBooking ||
        bookingStatus(selectedBooking) !== "RENTED"
    ) {
        toast(
            "Only active rentals can be completed.",
            "error"
        );

        return;
    }

    clearError("completeRentalError");

    text(
        "completeCustomerName",
        bookingCustomer(selectedBooking)
    );

    text(
        "completeDressName",
        bookingDressName(selectedBooking)
    );

    text(
        "completeDressSize",
        bookingSize(selectedBooking)
    );

    openDialog("completeRentalDialog");
}

async function confirmCompleteRental() {
    if (
        !selectedBooking ||
        !hasRole("STAFF")
    ) {
        return;
    }

    clearError("completeRentalError");

    setBusy(
        "confirmCompleteRental",
        true,
        "Completing..."
    );

    try {
        const id = encodeURIComponent(
            bookingId(selectedBooking)
        );

        await request(
            `${API.rentals}/${id}/complete`,
            "POST"
        );

        closeDialog("completeRentalDialog");

        selectedBooking = null;

        toast("Dress returned successfully.");

        await loadBookings();

    } catch (error) {
        showError(
            "completeRentalError",
            error.message
        );
    } finally {
        setBusy(
            "confirmCompleteRental",
            false
        );
    }
}


/* =========================================
   18. ADMIN DASHBOARD
   ========================================= */

async function loadAdminDresses() {
    show("adminLoading", true);
    show("adminError", false);
    show("adminEmpty", false);
    show("adminTable", false);

    try {
        await fetchDresses();

        renderAdminDresses();

    } catch (error) {
        show("adminError", true);

        text(
            "adminDressCount",
            "Unable to load dresses"
        );

        toast(error.message, "error");

    } finally {
        show("adminLoading", false);
    }
}

function adminDressRow(dress) {
    const id = Number(dress.id);

    return `
        <tr>

            <td>

                <img
                    src="${escapeHtml(safeImage(dress.image))}"
                    alt="${escapeHtml(dress.name)}"
                    class="dress-thumbnail"
                    loading="lazy"
                >

            </td>

            <td>
                <strong>
                    ${escapeHtml(dress.name)}
                </strong>
            </td>

            <td>
                ${escapeHtml(dress.category)}
            </td>

            <td>
                ${escapeHtml(dress.color)}
            </td>

            <td>
                ${escapeHtml(dressSizes(dress).join(" "))}
            </td>

            <td>
                ${money(dress.price)}
            </td>

            <td>

                <div class="table-actions">

                    <button
                        type="button"
                        class="edit-button"
                        data-edit="${id}">

                        Edit

                    </button>

                    <button
                        type="button"
                        class="delete-button"
                        data-delete="${id}">

                        Delete

                    </button>

                </div>

            </td>

        </tr>
    `;
}

function renderAdminDresses() {
    const container = $("adminDressList");

    if (!container) {
        return;
    }

    const search =
        normalize(value("adminSearch"));

    const filtered = dresses.filter(dress =>
        !search ||
        normalize(dress.name).includes(search)
    );

    container.innerHTML = filtered
        .map(adminDressRow)
        .join("");

    text(
        "adminDressCount",
        `${filtered.length} dresses`
    );

    show(
        "adminTable",
        filtered.length > 0
    );

    show(
        "adminEmpty",
        filtered.length === 0
    );
}


/* =========================================
   19. ADMIN ADD DRESS
   ========================================= */

function openAddDress() {
    if (!hasRole("ADMIN")) {
        return;
    }

    $("dressForm")?.reset();

    setValue("editDressId", "");

    text(
        "dressFormTitle",
        "Add new dress"
    );

    clearError("dressFormError");

    updateImagePreview();

    openDialog("dressDialog");
}


/* =========================================
   20. ADMIN EDIT DRESS
   ========================================= */

function openEditDress(id) {
    if (!hasRole("ADMIN")) {
        return;
    }

    const dress = dresses.find(
        item =>
            Number(item.id) === Number(id)
    );

    if (!dress) {
        toast("Dress not found.", "error");
        return;
    }

    clearError("dressFormError");

    text(
        "dressFormTitle",
        "Edit dress"
    );

    setValue("editDressId", dress.id);
    setValue("dressName", dress.name);
    setValue("dressCategory", dress.category);
    setValue("dressColor", dress.color);
    setValue("dressPrice", dress.price);

    setValue(
        "dressSizes",
        dressSizes(dress).join(" ")
    );

    setValue("dressImage", dress.image);

    setValue(
        "dressDescription",
        dress.description
    );

    updateImagePreview();

    openDialog("dressDialog");
}

function updateImagePreview() {
    const path =
        value("dressImage").trim();

    const preview =
        $("dressImagePreview");

    if (!preview) {
        return;
    }

    const valid =
        /^\/images\/[a-zA-Z0-9._-]+$/.test(path);

    if (!valid) {
        preview.removeAttribute("src");

        show("dressImagePreview", false);
        show("dressImagePlaceholder", true);

        return;
    }

    preview.src = path;

    show("dressImagePreview", true);
    show("dressImagePlaceholder", false);
}


/* =========================================
   21. ADMIN SAVE DRESS
   ========================================= */

async function saveDress(event) {
    event.preventDefault();

    if (!hasRole("ADMIN")) {
        return;
    }

    clearError("dressFormError");

    const id =
        value("editDressId");

    const sizes = [
        ...new Set(
            value("dressSizes")
                .trim()
                .toUpperCase()
                .split(/[\s,]+/)
                .filter(Boolean)
        )
    ];

    const allowedSizes = [
        "XS", "S", "M", "L", "XL"
    ];

    const body = {
        name: value("dressName").trim(),

        category:
            value("dressCategory").trim(),

        color:
            value("dressColor").trim(),

        price:
            Number(value("dressPrice")),

        sizes:
            sizes.join(" "),

        image:
            value("dressImage").trim(),

        description:
            value("dressDescription").trim()
    };

    if (
        !body.name ||
        !body.category ||
        !body.color
    ) {
        showError(
            "dressFormError",
            "Complete all dress information."
        );

        return;
    }

    if (
        body.name.length > 150 ||
        body.category.length > 50 ||
        body.color.length > 50 ||
        body.description.length > 2000
    ) {
        showError(
            "dressFormError",
            "One of the fields is too long."
        );

        return;
    }

    if (
        !Number.isInteger(body.price) ||
        body.price <= 0 ||
        body.price > 2147483647
    ) {
        showError(
            "dressFormError",
            "Enter a valid positive price."
        );

        return;
    }

    if (
        sizes.length === 0 ||
        sizes.some(
            size => !allowedSizes.includes(size)
        )
    ) {
        showError(
            "dressFormError",
            "Available sizes: XS S M L XL."
        );

        return;
    }

    if (
        !/^\/images\/[a-zA-Z0-9._-]+$/
            .test(body.image)
    ) {
        showError(
            "dressFormError",
            "Use a local image path, for example /images/dress-16.jpg."
        );

        return;
    }

    setBusy(
        "saveDressButton",
        true,
        "Saving..."
    );

    try {
        if (id) {
            await request(
                `${API.adminDresses}/${encodeURIComponent(id)}`,
                "PUT",
                body
            );

            toast("Dress updated successfully.");

        } else {
            await request(
                API.adminDresses,
                "POST",
                body
            );

            toast("New dress added successfully.");
        }

        closeDialog("dressDialog");

        await loadAdminDresses();

    } catch (error) {
        showError(
            "dressFormError",
            error.message
        );
    } finally {
        setBusy("saveDressButton", false);
    }
}


/* =========================================
   22. ADMIN DELETE DRESS
   ========================================= */

function openDeleteDress(id) {
    if (!hasRole("ADMIN")) {
        return;
    }

    selectedDeleteDress = dresses.find(
        dress =>
            Number(dress.id) === Number(id)
    );

    if (!selectedDeleteDress) {
        toast("Dress not found.", "error");
        return;
    }

    clearError("deleteDressError");

    text(
        "deleteDressName",
        selectedDeleteDress.name
    );

    if ($("deleteDressImage")) {
        $("deleteDressImage").src =
            safeImage(selectedDeleteDress.image);

        show("deleteDressImage", true);
    }

    openDialog("deleteDressDialog");
}

async function confirmDeleteDress() {
    if (
        !hasRole("ADMIN") ||
        !selectedDeleteDress
    ) {
        return;
    }

    clearError("deleteDressError");

    setBusy(
        "confirmDeleteDress",
        true,
        "Removing..."
    );

    try {
        const id = encodeURIComponent(
            selectedDeleteDress.id
        );

        await request(
            `${API.adminDresses}/${id}`,
            "DELETE"
        );

        closeDialog("deleteDressDialog");

        selectedDeleteDress = null;

        toast("Dress removed from collection.");

        await loadAdminDresses();

    } catch (error) {
        showError(
            "deleteDressError",
            error.message
        );
    } finally {
        setBusy(
            "confirmDeleteDress",
            false
        );
    }
}


/* =========================================
   23. PASSWORD VISIBILITY
   ========================================= */

function togglePassword(button) {
    const input = $(
        button.dataset.togglePassword
    );

    if (!input) {
        return;
    }

    const visible =
        input.type === "password";

    input.type = visible
        ? "text"
        : "password";

    button.setAttribute(
        "aria-pressed",
        String(visible)
    );

    button.setAttribute(
        "aria-label",
        visible
            ? "Hide password"
            : "Show password"
    );
}


/* =========================================
   24. CLICK EVENTS
   ========================================= */

document.addEventListener("click", event => {

    const close = event.target.closest(
        "[data-close]"
    );

    if (close) {
        closeDialog(
            close.dataset.close
        );

        return;
    }

    const passwordButton =
        event.target.closest(
            "[data-toggle-password]"
        );

    if (passwordButton) {
        togglePassword(passwordButton);
        return;
    }

    const bookButton =
        event.target.closest("[data-book]");

    if (bookButton && PAGE === "collection") {
        event.preventDefault();

        selectDress(
            bookButton.dataset.book
        );

        return;
    }

    const returnButton =
        event.target.closest("[data-return]");

    if (
        returnButton &&
        PAGE === "customer" &&
        hasRole("CUSTOMER")
    ) {
        openReturn(
            returnButton.dataset.return
        );

        return;
    }

    const startButton =
        event.target.closest("[data-start]");

    if (
        startButton &&
        PAGE === "staff" &&
        hasRole("STAFF")
    ) {
        openStartRental(
            startButton.dataset.start
        );

        return;
    }

    const completeButton =
        event.target.closest("[data-complete]");

    if (
        completeButton &&
        PAGE === "staff" &&
        hasRole("STAFF")
    ) {
        openCompleteRental(
            completeButton.dataset.complete
        );

        return;
    }

    const editButton =
        event.target.closest("[data-edit]");

    if (
        editButton &&
        PAGE === "admin" &&
        hasRole("ADMIN")
    ) {
        openEditDress(
            editButton.dataset.edit
        );

        return;
    }

    const deleteButton =
        event.target.closest("[data-delete]");

    if (
        deleteButton &&
        PAGE === "admin" &&
        hasRole("ADMIN")
    ) {
        openDeleteDress(
            deleteButton.dataset.delete
        );
    }
});


/* =========================================
   25. IMAGE ERROR HANDLING
   ========================================= */

document.addEventListener(
    "error",
    event => {

        const image = event.target;

        if (
            !(image instanceof HTMLImageElement)
        ) {
            return;
        }

        if (image.id === "dressImagePreview") {
            show("dressImagePreview", false);
            show("dressImagePlaceholder", true);

            return;
        }

        if (image.dataset.fallback === "true") {
            image.hidden = true;
            return;
        }

        image.dataset.fallback = "true";

        image.src = "/images/dress-1.jpg";

    },
    true
);


/* =========================================
   26. CONNECT PAGE EVENTS
   ========================================= */

function bindEvents() {

    // Login and register.

    on("loginForm", "submit", login);

    on("registerForm", "submit", register);

    // Logout.

    on("logoutButton", "click", logout);

    // Collection filters.

    on("search", "input", renderCatalog);

    on("sizeFilter", "change", renderCatalog);

    on("priceSort", "change", renderCatalog);

    on("resetFilters", "click", resetFilters);

    on("retryCatalog", "click", loadCatalog);

    // Booking.

    on("bookingForm", "submit", createBooking);

    on("pickup", "change", updateBookingPrice);

    on("due", "change", updateBookingPrice);

    // Customer and Staff.

    on("refreshBookings", "click", loadBookings);

    on("retryBookings", "click", loadBookings);

    on("confirmReturn", "click", confirmReturn);

    // Staff filters.

    on(
        "bookingSearch",
        "input",
        renderStaffBookings
    );

    on(
        "statusFilter",
        "change",
        renderStaffBookings
    );

    on(
        "confirmStartRental",
        "click",
        confirmStartRental
    );

    on(
        "confirmCompleteRental",
        "click",
        confirmCompleteRental
    );

    // Admin.

    on(
        "addDressButton",
        "click",
        openAddDress
    );

    on(
        "emptyAddDress",
        "click",
        openAddDress
    );

    on(
        "refreshDresses",
        "click",
        loadAdminDresses
    );

    on(
        "retryAdmin",
        "click",
        loadAdminDresses
    );

    on(
        "adminSearch",
        "input",
        renderAdminDresses
    );

    on(
        "dressImage",
        "input",
        updateImagePreview
    );

    on(
        "dressForm",
        "submit",
        saveDress
    );

    on(
        "confirmDeleteDress",
        "click",
        confirmDeleteDress
    );
}


/* =========================================
   27. INITIALIZE WEBSITE
   ========================================= */

async function initialize() {

    bindEvents();

    await restoreSession();

    updateHeader();

    switch (PAGE) {

        case "home":

            break;


        case "collection":

            await loadCatalog();

            restorePendingDress();

            break;


        case "login":

        case "register":

            if (currentUser) {
                const pending =
                    sessionStorage.getItem(
                        PENDING_KEY
                    );

                if (
                    pending &&
                    hasRole("CUSTOMER")
                ) {
                    window.location.replace(
                        "/collection.html"
                    );
                } else {
                    window.location.replace(
                        dashboardUrl()
                    );
                }
            }

            break;


        case "customer":

            if (!protectDashboard("CUSTOMER")) {
                return;
            }

            // Load dress photos for reservations.

            try {
                await fetchDresses();
            } catch (error) {
                console.warn(
                    "Dress photos unavailable:",
                    error.message
                );
            }

            await loadBookings();

            break;


        case "staff":

            if (!protectDashboard("STAFF")) {
                return;
            }

            await loadBookings();

            break;


        case "admin":

            if (!protectDashboard("ADMIN")) {
                return;
            }

            await loadAdminDresses();

            break;

    }
}

initialize().catch(error => {
    console.error(
        "Application initialization failed:",
        error
    );

    toast(
        error.message || "Application error.",
        "error"
    );
});
