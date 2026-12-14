
"use strict";

/* =========================================
   BELLE & BLOOM — DRESS RENTAL
   Frontend JavaScript — Version 31
   ========================================= */

const API = {
    login: "/api/v1/auth/login",
    register: "/api/v1/auth/register",
    me: "/api/me",
    dresses: "/api/v1/dresses",
    favorites: "/api/v1/favorites",
    bookings: "/api/v1/customer/bookings",
    rentals: "/api/v1/rentals",
    adminDresses: "/api/v1/admin/dresses"
};

const PAGE = document.body.dataset.page || "home";

const TOKEN_KEY = "belle_bloom_token";
const EXPIRY_KEY = "belle_bloom_expiry";
const PENDING_KEY = "belle_bloom_pending_dress";

let accessToken = sessionStorage.getItem(TOKEN_KEY);

let currentUser = null;
let currentRoles = [];

let dresses = [];
let bookings = [];

let favoriteIds = new Set();
let favoriteBusy = new Set();
let favoritesOnly = false;

let selectedDress = null;
let selectedReviewDress = null;
let selectedBooking = null;
let selectedDeleteDress = null;

let selectedRating = 0;
let reviewsRequest = 0;

let toastTimer = null;
let sessionTimer = null;


/* =========================================
   1. COMMON HELPERS
   ========================================= */

const $ = id => document.getElementById(id);

function on(id, event, handler) {
    $(id)?.addEventListener(event, handler);
}

function text(id, content) {
    if ($(id)) {
        $(id).textContent = content ?? "";
    }
}

function show(id, visible = true) {
    if ($(id)) {
        $(id).hidden = !visible;
    }
}

function value(id) {
    return $(id)?.value ?? "";
}

function setValue(id, content) {
    if ($(id)) {
        $(id).value = content ?? "";
    }
}

function escapeHtml(content) {
    return String(content ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function normalize(content) {
    return String(content ?? "")
        .trim()
        .toLowerCase();
}

function money(amount) {
    return new Intl.NumberFormat("ru-KZ")
        .format(Number(amount) || 0) + " ₸";
}

function safeImage(path) {
    const image = String(path ?? "");

    if (/^\/images\/[a-zA-Z0-9._-]+$/.test(image)) {
        return image;
    }

    return "/images/dress-1.jpg";
}

function dressSizes(dress) {
    return String(dress?.sizes ?? "")
        .toUpperCase()
        .split(/[\s,]+/)
        .filter(size =>
            ["XS", "S", "M", "L", "XL"].includes(size)
        );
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

    const parsed = new Date(date);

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
    if (!pickup || !due || due < pickup) {
        return 0;
    }

    const start = Date.parse(
        pickup + "T00:00:00Z"
    );

    const end = Date.parse(
        due + "T00:00:00Z"
    );

    if (!Number.isFinite(start) ||
        !Number.isFinite(end)) {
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

function setBusy(id, busy, label = "Please wait...") {
    const button = $(id);

    if (!button) {
        return;
    }

    if (busy) {
        if (!button.disabled) {
            button.dataset.originalText =
                button.textContent;
        }

        button.disabled = true;
        button.textContent = label;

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
    }, 4500);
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

function findDress(id) {
    return dresses.find(
        dress => Number(dress.id) === Number(id)
    );
}


/* =========================================
   2. CORRELATION ID AND API REQUESTS
   ========================================= */

function correlationId() {
    if (globalThis.crypto?.randomUUID) {
        return crypto.randomUUID();
    }

    return "bb-" +
        Date.now().toString(36) +
        "-" +
        Math.random().toString(36).slice(2);
}

async function request(
    url,
    method = "GET",
    body = null,
    authenticated = true
) {
    const requestId = correlationId();

    const headers = {
        "Accept": "application/json",
        "X-Correlation-Id": requestId
    };

    if (body !== null) {
        headers["Content-Type"] = "application/json";
    }

    if (authenticated && accessToken) {
        headers["Authorization"] =
            `Bearer ${accessToken}`;
    }

    const options = {
        method,
        headers,
        cache: "no-store"
    };

    if (body !== null) {
        options.body = JSON.stringify(body);
    }

    let response;

    try {
        response = await fetch(url, options);

    } catch (error) {
        throw new Error(
            "Cannot connect to the server. " +
            `Correlation ID: ${requestId}`
        );
    }

    const raw = await response.text();

    let data = null;

    if (raw) {
        try {
            data = JSON.parse(raw);

        } catch {
            data = raw;
        }
    }

    const responseId =
        response.headers.get("X-Correlation-Id") ||
        data?.correlationId ||
        requestId;

    if (!response.ok) {

        let message =
            data?.detail ||
            data?.message ||
            data?.title ||
            `Request failed (${response.status})`;

        if (response.status === 400) {
            message =
                data?.detail ||
                data?.message ||
                "Invalid information. Check your input.";
        }

        if (response.status === 401) {

            if (authenticated && accessToken) {
                expireSession();
            }

            message = authenticated
                ? "Your session has expired. Sign in again."
                : "Incorrect username or password.";
        }

        if (response.status === 403) {
            message =
                "Access denied. You do not have permission.";
        }

        if (response.status === 404) {
            message =
                data?.detail ||
                "The requested item was not found.";
        }

        if (response.status === 409) {
            message =
                data?.detail ||
                data?.message ||
                "This action conflicts with existing data.";
        }

        if (response.status >= 500) {
            message =
                "Server error. Please try again later.";
        }

        const error = new Error(
            `${message} | Correlation ID: ${responseId}`
        );

        error.status = response.status;
        error.correlationId = responseId;

        throw error;
    }

    return data;
}


/* =========================================
   3. JWT AND USER SESSION
   ========================================= */

function hasRole(role) {
    return currentRoles.includes(
        String(role).replace(/^ROLE_/, "")
    );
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
    clearTimeout(sessionTimer);

    accessToken = null;
    currentUser = null;
    currentRoles = [];

    favoriteIds.clear();
    favoritesOnly = false;

    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EXPIRY_KEY);
}

function saveSession(data) {
    if (!data?.accessToken) {
        throw new Error(
            "The server did not return an access token."
        );
    }

    accessToken = data.accessToken;

    const expiresIn =
        Number(data.expiresIn) || 900;

    const expiresAt =
        Date.now() + expiresIn * 1000;

    sessionStorage.setItem(
        TOKEN_KEY,
        accessToken
    );

    sessionStorage.setItem(
        EXPIRY_KEY,
        String(expiresAt)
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
        Math.min(remaining, 2147483647)
    );
}

function expireSession() {
    clearSession();

    closeDialog("bookingDialog");
    closeDialog("reviewsDialog");

    updateHeader();

    if (["customer", "staff", "admin"].includes(PAGE)) {
        window.location.replace("/login.html");
        return;
    }

    if (PAGE === "collection") {
        updateFavoritesHeader();
        renderCatalog();
    }

    toast(
        "Session expired. Please sign in again.",
        "error"
    );
}

async function loadProfile() {
    const profile = await request(API.me);

    currentUser = profile.username;

    currentRoles = (
        profile.authorities || []
    ).map(authority =>
        String(authority).replace(/^ROLE_/, "")
    );

    if (!currentRoles.some(role =>
        ["CUSTOMER", "STAFF", "ADMIN"].includes(role)
    )) {
        clearSession();

        throw new Error(
            "Your account has no supported role."
        );
    }

    return profile;
}

async function restoreSession() {
    if (!accessToken) {
        return;
    }

    const expiry = Number(
        sessionStorage.getItem(EXPIRY_KEY)
    );

    if (expiry && expiry <= Date.now()) {
        clearSession();
        return;
    }

    try {
        await loadProfile();
        scheduleExpiry();

    } catch (error) {
        clearSession();

        console.warn(
            "Session restoration failed:",
            error.message
        );
    }
}

function updateHeader() {
    const account = $("accountLink");
    const registerLink = $("registerLink");
    const footerAccount = $("footerAccountLink");

    if (account) {
        account.textContent =
            currentUser ? "My Account" : "Sign in";

        account.href =
            currentUser ? dashboardUrl() : "/login.html";
    }

    if (registerLink) {
        registerLink.hidden = Boolean(currentUser);
    }

    if (footerAccount) {
        footerAccount.href =
            currentUser ? dashboardUrl() : "/login.html";
    }

    if ($("favoritesButton")) {
        show(
            "favoritesButton",
            !currentUser || hasRole("CUSTOMER")
        );
    }

    text(
        "userInfo",
        currentUser || "Guest"
    );
}

function logout() {
    clearSession();

    sessionStorage.removeItem(PENDING_KEY);

    window.location.replace("/index.html");
}

function protectDashboard(role) {
    if (!currentUser) {
        window.location.replace("/login.html");
        return false;
    }

    if (!hasRole(role)) {
        window.location.replace(dashboardUrl());
        return false;
    }

    text("userInfo", currentUser);

    show("dashboard", true);

    return true;
}

function redirectAfterLogin() {
    const pending = sessionStorage.getItem(PENDING_KEY);

    if (pending && hasRole("CUSTOMER")) {
        window.location.replace("/collection.html");

    } else {
        sessionStorage.removeItem(PENDING_KEY);
        window.location.replace(dashboardUrl());
    }
}


/* =========================================
   4. LOGIN
   ========================================= */

async function login(event) {
    event.preventDefault();

    clearError("loginError");

    let username = value("loginUsername").trim();

    if (username.includes("@")) {
        username = username.toLowerCase();
    }

    const password = value("loginPassword");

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
                username,
                password
            },
            false
        );

        saveSession(data);

        await loadProfile();

        redirectAfterLogin();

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
   5. CUSTOMER REGISTRATION
   ========================================= */

async function register(event) {
    event.preventDefault();

    clearError("registerError");
    clearError("registerSuccess");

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

    const confirm =
        value("confirmPassword");

    if (!fullName || !email || !phone || !password) {
        showError(
            "registerError",
            "Complete all required fields."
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
            "Password must contain 8–64 characters " +
            "and no more than 72 UTF-8 bytes."
        );

        return;
    }

    if (password !== confirm) {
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

        showError(
            "registerSuccess",
            "Account created successfully. Signing in..."
        );

        // Automatic login after registration.

        try {
            const data = await request(
                API.login,
                "POST",
                {
                    username: email,
                    password
                },
                false
            );

            saveSession(data);

            await loadProfile();

            redirectAfterLogin();

        } catch {
            clearSession();

            window.location.replace("/login.html");
        }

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
    show("favoritesEmpty", false);

    if ($("catalog")) {
        $("catalog").innerHTML = "";
    }

    try {
        await fetchDresses();

        if (hasRole("CUSTOMER")) {
            try {
                await loadFavorites();

            } catch (error) {
                toast(error.message, "error");
            }
        }

        renderCatalog();

    } catch (error) {
        text("dressCount", "Unable to load dresses");

        show("catalogError", true);

        toast(error.message, "error");

    } finally {
        show("catalogLoading", false);
    }
}


/* =========================================
   7. RATING HELPERS
   ========================================= */

function dressRating(dress) {
    return Math.max(
        0,
        Math.min(5, Number(dress?.rating) || 0)
    );
}

function dressReviewCount(dress) {
    return Math.max(
        0,
        Number(dress?.review_count) || 0
    );
}

function stars(rating) {
    const rounded = Math.max(
        0,
        Math.min(5, Math.round(Number(rating) || 0))
    );

    return "★".repeat(rounded) +
        "☆".repeat(5 - rounded);
}

function ratingMarkup(dress) {
    const rating = dressRating(dress);
    const count = dressReviewCount(dress);

    return `
        <div class="dress-rating">

            <span class="rating-stars"
                  aria-label="${rating.toFixed(1)} out of 5">
                ${stars(rating)}
            </span>

            ${
        count > 0
            ? `
                        <span class="rating-value">
                            ${rating.toFixed(1)}
                        </span>

                        <span class="rating-count">
                            (${count})
                        </span>
                    `
            : `
                        <span class="no-rating">
                            No reviews
                        </span>
                    `
    }

        </div>
    `;
}


/* =========================================
   8. DRESS CARD
   ========================================= */

function dressCard(dress) {
    const id = Number(dress.id);

    const favorite = favoriteIds.has(id);

    const sizes = dressSizes(dress)
        .map(size => `
            <span class="size-tag">
                ${escapeHtml(size)}
            </span>
        `)
        .join("");

    const canFavorite =
        !currentUser || hasRole("CUSTOMER");

    const canBook =
        !currentUser ||
        hasRole("CUSTOMER") ||
        hasRole("STAFF");

    const image = escapeHtml(
        safeImage(dress.image)
    );

    const name = escapeHtml(dress.name);

    return `
        <article class="dress-card">

            <button type="button"
                    class="dress-photo"
                    data-book="${id}"
                    aria-label="Select ${name}">

                <img src="${image}"
                     alt="${name}"
                     loading="lazy">

            </button>

            ${
        canFavorite
            ? `
                        <button type="button"
                                class="favorite-button
                                ${favorite ? "active" : ""}"
                                data-favorite="${id}"
                                aria-label="${
                favorite
                    ? "Remove from favorites"
                    : "Add to favorites"
            }"
                                aria-pressed="${favorite}"
                                ${favoriteBusy.has(id)
                ? "disabled"
                : ""}>

                            ${favorite ? "♥" : "♡"}

                        </button>
                    `
            : ""
    }

            <div class="dress-info">

                <span class="dress-category">
                    ${escapeHtml(dress.category)}
                </span>

                <h3 class="dress-name">
                    ${name}
                </h3>

                ${ratingMarkup(dress)}

                <div class="dress-sizes">
                    ${sizes}
                </div>

                <div class="dress-price">

                    ${money(dress.price)}

                    <small>/ day</small>

                </div>

                <button type="button"
                        class="reviews-button"
                        data-reviews="${id}">

                    Read reviews

                </button>

                <div class="dress-actions">

                    ${
        canBook
            ? `
                                <button type="button"
                                        class="btn btn-primary btn-full"
                                        data-book="${id}">

                                    Book now

                                </button>
                            `
            : `
                                <a href="/admin.html"
                                   class="btn btn-outline btn-full">

                                    Manage dresses

                                </a>
                            `
    }

                </div>

            </div>

        </article>
    `;
}


/* =========================================
   9. SEARCH, SIZE AND RATING FILTERS
   ========================================= */

function renderCatalog() {
    const catalog = $("catalog");

    if (!catalog) {
        return;
    }

    const search = normalize(
        value("search")
    );

    const size = value("sizeFilter");

    const minimumRating =
        Number(value("ratingFilter")) || 0;

    const sort = value("priceSort");

    let filtered = dresses.filter(dress => {

        const searchable = normalize([
            dress.name,
            dress.category,
            dress.color,
            dress.description
        ].join(" "));

        const matchesSearch =
            !search || searchable.includes(search);

        const matchesSize =
            !size || dressSizes(dress).includes(size);

        const matchesRating =
            !minimumRating ||
            dressRating(dress) >= minimumRating;

        const matchesFavorite =
            !favoritesOnly ||
            favoriteIds.has(Number(dress.id));

        return matchesSearch &&
            matchesSize &&
            matchesRating &&
            matchesFavorite;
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

    if (sort === "rating-desc") {
        filtered.sort(
            (a, b) =>
                dressRating(b) - dressRating(a) ||
                dressReviewCount(b) - dressReviewCount(a)
        );
    }

    if (sort === "rating-asc") {
        filtered.sort(
            (a, b) =>
                dressRating(a) - dressRating(b)
        );
    }

    catalog.innerHTML =
        filtered.map(dressCard).join("");

    text(
        "dressCount",
        `${filtered.length} ${
            filtered.length === 1 ? "dress" : "dresses"
        }`
    );

    const noFavorites =
        favoritesOnly && favoriteIds.size === 0;

    show(
        "favoritesEmpty",
        noFavorites
    );

    show(
        "emptyState",
        filtered.length === 0 && !noFavorites
    );

    updateFavoritesHeader();
}

function resetFilters() {
    setValue("search", "");
    setValue("sizeFilter", "");
    setValue("ratingFilter", "");
    setValue("priceSort", "");

    renderCatalog();
}


/* =========================================
   10. FAVORITES — DATABASE
   ========================================= */

async function loadFavorites() {
    if (!hasRole("CUSTOMER")) {
        favoriteIds.clear();
        return;
    }

    const data = await request(
        API.favorites
    );

    if (!Array.isArray(data)) {
        throw new Error(
            "Invalid favorites response."
        );
    }

    // Backend returns List<Integer>.

    favoriteIds = new Set(
        data.map(Number)
    );

    updateFavoritesHeader();
}

function updateFavoritesHeader() {
    const button = $("favoritesButton");

    if (button) {
        button.classList.toggle(
            "active",
            favoritesOnly
        );

        button.setAttribute(
            "aria-pressed",
            String(favoritesOnly)
        );
    }

    text(
        "favoritesCount",
        favoriteIds.size
    );

    show(
        "favoritesCount",
        favoriteIds.size > 0 &&
        hasRole("CUSTOMER")
    );

    show(
        "showAllDresses",
        favoritesOnly
    );

    text(
        "collectionTitle",
        favoritesOnly
            ? "My Favorites"
            : "Our Collection"
    );

    text(
        "collectionSubtitle",
        favoritesOnly
            ? "All the dresses you love."
            : "Find the perfect dress for your special day."
    );
}

async function toggleFavorite(id) {
    id = Number(id);

    if (!currentUser) {
        window.location.href = "/register.html";
        return;
    }

    if (!hasRole("CUSTOMER")) {
        toast(
            "Favorites are available to customers.",
            "error"
        );

        return;
    }

    if (!findDress(id) || favoriteBusy.has(id)) {
        return;
    }

    favoriteBusy.add(id);

    renderCatalog();

    const alreadyFavorite =
        favoriteIds.has(id);

    try {
        await request(
            `${API.favorites}/${id}`,
            alreadyFavorite ? "DELETE" : "POST"
        );

        if (alreadyFavorite) {
            favoriteIds.delete(id);

            toast("Removed from favorites.");

        } else {
            favoriteIds.add(id);

            toast("Added to favorites ♡");
        }

    } catch (error) {
        toast(error.message, "error");

    } finally {
        favoriteBusy.delete(id);
        renderCatalog();
    }
}

async function toggleFavoritesView() {
    if (!currentUser) {
        window.location.href = "/register.html";
        return;
    }

    if (!hasRole("CUSTOMER")) {
        return;
    }

    if (favoritesOnly) {
        showAllDresses();
        return;
    }

    try {
        await loadFavorites();

        favoritesOnly = true;

        resetFilters();

    } catch (error) {
        toast(error.message, "error");
    }
}

function showAllDresses() {
    favoritesOnly = false;

    resetFilters();
}


/* =========================================
   11. REVIEWS — OPEN DIALOG
   ========================================= */

async function openReviews(id) {
    const dress = findDress(id);

    if (!dress) {
        toast("Dress not found.", "error");
        return;
    }

    selectedReviewDress = dress;

    text(
        "reviewDressName",
        dress.name
    );

    if ($("reviewDressImage")) {
        $("reviewDressImage").src =
            safeImage(dress.image);
    }

    updateReviewSummary(dress);

    $("reviewForm")?.reset();

    setRating(0);

    text(
        "reviewCharacterCount",
        "0 / 1000"
    );

    clearError("reviewError");
    clearError("reviewsLoadError");

    show(
        "reviewFormSection",
        hasRole("CUSTOMER")
    );

    show(
        "reviewGuestMessage",
        !currentUser
    );

    openDialog("reviewsDialog");

    await loadReviews(dress.id);
}

function updateReviewSummary(dress) {
    const rating = dressRating(dress);

    const count = dressReviewCount(dress);

    text(
        "reviewAverageStars",
        stars(rating)
    );

    text(
        "reviewAverage",
        count > 0
            ? `${rating.toFixed(1)} / 5`
            : "No ratings yet"
    );

    text(
        "reviewCount",
        `${count} ${count === 1 ? "review" : "reviews"}`
    );
}


/* =========================================
   12. LOAD CUSTOMER REVIEWS
   ========================================= */

function reviewCard(review) {
    return `
        <article class="review-card">

            <div class="review-header">

                <div class="review-user">

                    <span class="review-avatar">
                        ♡
                    </span>

                    <div>

                        <span class="review-name">
                            Customer review
                        </span>

                        <small class="review-date">

                            ${escapeHtml(
        formatDate(review.created_at)
    )}

                        </small>

                    </div>

                </div>

                <span class="rating-stars">

                    ${stars(review.rating)}

                </span>

            </div>

            <p class="review-comment">

                ${escapeHtml(review.comment)}

            </p>

        </article>
    `;
}

async function loadReviews(id) {
    const requestNumber = ++reviewsRequest;

    show("reviewsLoading", true);
    show("reviewsEmpty", false);

    clearError("reviewsLoadError");

    if ($("reviewsList")) {
        $("reviewsList").innerHTML = "";
    }

    try {
        const data = await request(
            `${API.dresses}/${Number(id)}/reviews`,
            "GET",
            null,
            false
        );

        if (requestNumber !== reviewsRequest) {
            return;
        }

        if (!Array.isArray(data)) {
            throw new Error(
                "Invalid reviews response."
            );
        }

        if ($("reviewsList")) {
            $("reviewsList").innerHTML =
                data.map(reviewCard).join("");
        }

        show(
            "reviewsEmpty",
            data.length === 0
        );

        // Calculate average from actual reviews.

        const average = data.length
            ? data.reduce(
            (sum, review) =>
                sum + Number(review.rating),
            0
        ) / data.length
            : 0;

        const dress = findDress(id);

        if (dress) {
            dress.rating = average;
            dress.review_count = data.length;

            updateReviewSummary(dress);

            renderCatalog();
        }

    } catch (error) {
        if (requestNumber === reviewsRequest) {
            showError(
                "reviewsLoadError",
                error.message
            );
        }

    } finally {
        if (requestNumber === reviewsRequest) {
            show("reviewsLoading", false);
        }
    }
}


/* =========================================
   13. SELECT 1–5 STARS
   ========================================= */

function setRating(rating) {
    selectedRating = Math.max(
        0,
        Math.min(5, Math.round(Number(rating) || 0))
    );

    setValue(
        "reviewRating",
        selectedRating
    );

    document.querySelectorAll(
        "#ratingStars [data-rating]"
    ).forEach(button => {

        const number = Number(
            button.dataset.rating
        );

        const active =
            number <= selectedRating;

        button.textContent =
            active ? "★" : "☆";

        button.classList.toggle(
            "active",
            active
        );

        button.setAttribute(
            "aria-pressed",
            String(active)
        );
    });

    const labels = {
        0: "Select your rating",
        1: "1 / 5 — Poor",
        2: "2 / 5 — Fair",
        3: "3 / 5 — Good",
        4: "4 / 5 — Very good",
        5: "5 / 5 — Excellent"
    };

    text(
        "ratingText",
        labels[selectedRating]
    );
}

function updateCommentCount() {
    text(
        "reviewCharacterCount",
        `${value("reviewComment").length} / 1000`
    );
}


/* =========================================
   14. SUBMIT REVIEW
   ========================================= */

async function submitReview(event) {
    event.preventDefault();

    clearError("reviewError");

    if (!currentUser) {
        window.location.href = "/register.html";
        return;
    }

    if (!hasRole("CUSTOMER")) {
        showError(
            "reviewError",
            "Only customers can write reviews."
        );

        return;
    }

    if (!selectedReviewDress) {
        return;
    }

    const rating = selectedRating;

    const comment =
        value("reviewComment").trim();

    if (rating < 1 || rating > 5) {
        showError(
            "reviewError",
            "Please select 1–5 stars."
        );

        return;
    }

    if (!comment || comment.length > 1000) {
        showError(
            "reviewError",
            "Enter a comment of 1–1000 characters."
        );

        return;
    }

    const dressId = Number(
        selectedReviewDress.id
    );

    setBusy(
        "reviewSubmit",
        true,
        "Submitting..."
    );

    try {
        await request(
            `${API.dresses}/${dressId}/reviews`,
            "POST",
            {
                rating,
                comment
            }
        );

        $("reviewForm")?.reset();

        setRating(0);

        updateCommentCount();

        toast("Your review has been saved.");

        await loadReviews(dressId);

    } catch (error) {
        showError(
            "reviewError",
            error.message
        );

    } finally {
        setBusy("reviewSubmit", false);
    }
}


/* =========================================
   15. SELECT DRESS AND REGISTER REDIRECT
   ========================================= */

function selectDress(id) {
    const dress = findDress(id);

    if (!dress) {
        toast("Dress not found.", "error");
        return;
    }

    // Guests must register before booking.

    if (!currentUser) {
        sessionStorage.setItem(
            PENDING_KEY,
            String(dress.id)
        );

        window.location.href = "/register.html";

        return;
    }

    if (
        !hasRole("CUSTOMER") &&
        !hasRole("STAFF")
    ) {
        toast(
            "Administrators manage the dress catalog.",
            "error"
        );

        return;
    }

    openBooking(dress);
}

function restorePendingDress() {
    if (!hasRole("CUSTOMER")) {
        return;
    }

    const pending =
        sessionStorage.getItem(PENDING_KEY);

    if (!pending) {
        return;
    }

    sessionStorage.removeItem(PENDING_KEY);

    const dress = findDress(pending);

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
   16. BOOKING DIALOG
   ========================================= */

function openBooking(dress) {
    selectedDress = dress;

    clearError("bookingError");

    $("bookingForm")?.reset();

    text(
        "bookingTitle",
        dress.name
    );

    text(
        "bookingDressPrice",
        money(dress.price) + " / day"
    );

    if ($("bookingImage")) {
        $("bookingImage").src =
            safeImage(dress.image);
    }

    const sizes = dressSizes(dress);

    if ($("bookingSize")) {
        $("bookingSize").innerHTML =
            '<option value="">Select size</option>' +
            sizes.map(size => `
                <option value="${escapeHtml(size)}">

                    ${escapeHtml(size)}

                </option>
            `).join("");
    }

    const date = today();

    setValue("pickup", date);
    setValue("due", date);

    if ($("pickup")) {
        $("pickup").min = date;
    }

    if ($("due")) {
        $("due").min = date;
    }

    const staff = hasRole("STAFF");

    show(
        "customerEmailBox",
        staff
    );

    if ($("customerEmail")) {
        $("customerEmail").required = staff;
    }

    setValue("customerEmail", "");

    updateBookingPrice();

    openDialog("bookingDialog");
}

function updateBookingPrice() {
    if (!selectedDress) {
        return;
    }

    const pickup = value("pickup");

    let due = value("due");

    if ($("due")) {
        $("due").min = pickup || today();
    }

    if (pickup && due && due < pickup) {
        due = pickup;
        setValue("due", pickup);
    }

    const days = rentalDays(
        pickup,
        due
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
   17. CREATE RESERVATION
   ========================================= */

async function createBooking(event) {
    event.preventDefault();

    clearError("bookingError");

    if (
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

    if (!dressSizes(selectedDress).includes(size)) {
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
        const email =
            value("customerEmail")
                .trim()
                .toLowerCase();

        if (!email || email.length > 100) {
            showError(
                "bookingError",
                "Enter the customer's email."
            );

            return;
        }

        body.customerEmail = email;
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

        sessionStorage.removeItem(PENDING_KEY);

        if ($("successAccountLink")) {
            $("successAccountLink").href =
                dashboardUrl();
        }

        openDialog("successDialog");

        toast("Reservation created successfully.");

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
   18. RESERVATION HELPERS
   ========================================= */

function bookingId(booking) {
    return String(booking.id ?? "");
}

function bookingDressName(booking) {
    return booking.dress_name ||
        String(booking.title || "Dress")
            .split("|")[0]
            .trim();
}

function bookingSize(booking) {
    return booking.size || "—";
}

function bookingCustomer(booking) {
    return booking.username || "—";
}

function bookingStatus(booking) {
    return String(
        booking.status || ""
    ).toUpperCase();
}

function returnRequested(booking) {
    return booking.return_requested === true ||
        booking.return_requested === "true";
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
        RETURN_REQUESTED: "Return requested",
        RETURNED: "Returned"
    };

    const classes = {
        BOOKED: "status-booked",
        RENTED: "status-rented",
        RETURN_REQUESTED: "status-return-requested",
        RETURNED: "status-returned"
    };

    return `
        <span class="status ${classes[status] || ""}">

            ${escapeHtml(labels[status] || status)}

        </span>
    `;
}

function findBooking(id) {
    return bookings.find(
        booking => bookingId(booking) === String(id)
    );
}

function bookingImage(booking) {
    const dress = findDress(booking.dress_id);

    return safeImage(
        booking.dress_image || dress?.image
    );
}


/* =========================================
   19. LOAD CUSTOMER / STAFF BOOKINGS
   ========================================= */

async function loadBookings() {
    if (
        !hasRole("CUSTOMER") &&
        !hasRole("STAFF")
    ) {
        return;
    }

    show("bookingsLoading", true);
    show("bookingsError", false);
    show("bookingsEmpty", false);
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

        toast(error.message, "error");

    } finally {
        show("bookingsLoading", false);
    }
}


/* =========================================
   20. CUSTOMER DASHBOARD
   ========================================= */

function customerBookingCard(booking) {
    const id = escapeHtml(
        bookingId(booking)
    );

    const status = displayStatus(booking);

    const name = escapeHtml(
        bookingDressName(booking)
    );

    return `
        <article class="reservation-card">

            <img src="${escapeHtml(bookingImage(booking))}"
                 alt="${name}"
                 loading="lazy">

            <div class="reservation-info">

                <h3>${name}</h3>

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

                ${
        status === "RENTED"
            ? `
                            <button type="button"
                                    class="btn btn-primary btn-sm"
                                    data-return="${id}">

                                Request return

                            </button>
                        `
            : ""
    }

                ${
        status === "RETURN_REQUESTED"
            ? `
                            <small>
                                Waiting for staff confirmation.
                            </small>
                        `
            : ""
    }

                ${
        status === "BOOKED"
            ? `
                            <small>
                                Your dress is reserved.
                            </small>
                        `
            : ""
    }

                ${
        status === "RETURNED"
            ? `
                            <small>
                                Rental completed.
                            </small>
                        `
            : ""
    }

            </div>

        </article>
    `;
}

function renderCustomerBookings() {
    const container = $("bookings");

    if (!container) {
        return;
    }

    container.innerHTML =
        bookings.map(customerBookingCard).join("");

    show(
        "bookingsEmpty",
        bookings.length === 0
    );
}


/* =========================================
   21. CUSTOMER RETURN REQUEST
   ========================================= */

function openReturn(id) {
    if (!hasRole("CUSTOMER")) {
        return;
    }

    const booking = findBooking(id);

    if (
        !booking ||
        displayStatus(booking) !== "RENTED"
    ) {
        toast(
            "This rental cannot be returned.",
            "error"
        );

        return;
    }

    selectedBooking = booking;

    text(
        "returnDressName",
        bookingDressName(booking)
    );

    clearError("returnError");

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
   22. STAFF DASHBOARD
   ========================================= */

function staffBookingRow(booking) {
    const id = escapeHtml(
        bookingId(booking)
    );

    const status = bookingStatus(booking);

    let action = "—";

    if (status === "BOOKED") {
        action = `
            <button type="button"
                    class="btn btn-primary btn-sm"
                    data-start="${id}">

                Start rental

            </button>
        `;
    }

    if (status === "RENTED") {
        action = `
            <button type="button"
                    class="btn btn-outline btn-sm"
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

                <div class="table-actions">
                    ${action}
                </div>

            </td>

        </tr>
    `;
}

function renderStaffBookings() {
    if (!$("bookings")) {
        return;
    }

    const search = normalize(
        value("bookingSearch")
    );

    const status = value("statusFilter");

    const filtered = bookings.filter(booking => {

        const searchable = normalize([
            bookingCustomer(booking),
            bookingDressName(booking),
            bookingSize(booking)
        ].join(" "));

        const matchesSearch =
            !search || searchable.includes(search);

        const matchesStatus =
            !status || displayStatus(booking) === status;

        return matchesSearch && matchesStatus;
    });

    $("bookings").innerHTML =
        filtered.map(staffBookingRow).join("");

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
   23. STAFF — START RENTAL
   ========================================= */

function openStartRental(id) {
    if (!hasRole("STAFF")) {
        return;
    }

    const booking = findBooking(id);

    if (
        !booking ||
        bookingStatus(booking) !== "BOOKED"
    ) {
        toast(
            "Only booked reservations can be started.",
            "error"
        );

        return;
    }

    selectedBooking = booking;

    text(
        "startCustomerName",
        bookingCustomer(booking)
    );

    text(
        "startDressName",
        bookingDressName(booking)
    );

    text(
        "startDressSize",
        bookingSize(booking)
    );

    clearError("startRentalError");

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
   24. STAFF — COMPLETE RENTAL
   ========================================= */

function openCompleteRental(id) {
    if (!hasRole("STAFF")) {
        return;
    }

    const booking = findBooking(id);

    if (
        !booking ||
        bookingStatus(booking) !== "RENTED"
    ) {
        toast(
            "Only active rentals can be completed.",
            "error"
        );

        return;
    }

    selectedBooking = booking;

    text(
        "completeCustomerName",
        bookingCustomer(booking)
    );

    text(
        "completeDressName",
        bookingDressName(booking)
    );

    text(
        "completeDressSize",
        bookingSize(booking)
    );

    clearError("completeRentalError");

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

        toast("Rental completed successfully.");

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
   25. ADMIN — LOAD DRESSES
   ========================================= */

async function loadAdminDresses() {
    if (!hasRole("ADMIN")) {
        return;
    }

    show("adminLoading", true);
    show("adminError", false);
    show("adminEmpty", false);
    show("adminTable", false);

    try {
        await fetchDresses();

        renderAdminDresses();

    } catch (error) {
        show("adminError", true);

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

                <img src="${escapeHtml(safeImage(dress.image))}"
                     alt="${escapeHtml(dress.name)}"
                     class="dress-thumbnail"
                     loading="lazy">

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
                ${escapeHtml(dressSizes(dress).join(", "))}
            </td>

            <td>
                ${money(dress.price)}
            </td>

            <td>

                <div class="admin-actions">

                    <button type="button"
                            class="edit-button"
                            data-edit="${id}">

                        Edit

                    </button>

                    <button type="button"
                            class="delete-button"
                            data-delete="${id}">

                        Remove

                    </button>

                </div>

            </td>

        </tr>
    `;
}

function renderAdminDresses() {
    if (!$("adminDressList")) {
        return;
    }

    const search = normalize(
        value("adminSearch")
    );

    const filtered = dresses.filter(dress => {

        const searchable = normalize([
            dress.name,
            dress.category,
            dress.color
        ].join(" "));

        return !search ||
            searchable.includes(search);
    });

    $("adminDressList").innerHTML =
        filtered.map(adminDressRow).join("");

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
   26. ADMIN — ADD DRESS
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

    show("dressImagePreview", false);
    show("dressImagePlaceholder", true);

    openDialog("dressDialog");
}


/* =========================================
   27. ADMIN — EDIT DRESS
   ========================================= */

function openEditDress(id) {
    if (!hasRole("ADMIN")) {
        return;
    }

    const dress = findDress(id);

    if (!dress) {
        toast("Dress not found.", "error");
        return;
    }

    clearError("dressFormError");

    text(
        "dressFormTitle",
        "Edit dress"
    );

    setValue(
        "editDressId",
        dress.id
    );

    setValue(
        "dressName",
        dress.name
    );

    setValue(
        "dressCategory",
        dress.category
    );

    setValue(
        "dressColor",
        dress.color
    );

    setValue(
        "dressPrice",
        dress.price
    );

    setValue(
        "dressSizes",
        dressSizes(dress).join(" ")
    );

    setValue(
        "dressImage",
        dress.image
    );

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

    const preview = $("dressImagePreview");

    if (!preview) {
        return;
    }

    if (!/^\/images\/[a-zA-Z0-9._-]+$/.test(path)) {
        show("dressImagePreview", false);
        show("dressImagePlaceholder", true);

        return;
    }

    preview.src = path;

    show("dressImagePreview", true);
    show("dressImagePlaceholder", false);
}


/* =========================================
   28. ADMIN — SAVE DRESS
   ========================================= */

async function saveDress(event) {
    event.preventDefault();

    if (!hasRole("ADMIN")) {
        return;
    }

    clearError("dressFormError");

    const id = value("editDressId");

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
            "Complete all required dress information."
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
        body.price < 1 ||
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
        sizes.some(size =>
            !allowedSizes.includes(size)
        )
    ) {
        showError(
            "dressFormError",
            "Use only XS, S, M, L or XL."
        );

        return;
    }

    if (
        !/^\/images\/[a-zA-Z0-9._-]+$/
            .test(body.image)
    ) {
        showError(
            "dressFormError",
            "Use a local image path, " +
            "for example /images/dress-16.jpg."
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
   29. ADMIN — DELETE DRESS
   ========================================= */

function openDeleteDress(id) {
    if (!hasRole("ADMIN")) {
        return;
    }

    selectedDeleteDress = findDress(id);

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
   30. PASSWORD VISIBILITY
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

    input.type =
        visible ? "text" : "password";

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
   31. GLOBAL CLICK EVENTS
   ========================================= */

document.addEventListener("click", event => {

    const target = event.target;

    if (!(target instanceof Element)) {
        return;
    }

    const close = target.closest("[data-close]");

    if (close) {
        closeDialog(close.dataset.close);
        return;
    }

    const passwordButton =
        target.closest("[data-toggle-password]");

    if (passwordButton) {
        togglePassword(passwordButton);
        return;
    }

    // Favorite heart.

    const favoriteButton =
        target.closest("[data-favorite]");

    if (
        favoriteButton &&
        PAGE === "collection"
    ) {
        event.preventDefault();
        event.stopPropagation();

        toggleFavorite(
            favoriteButton.dataset.favorite
        );

        return;
    }

    // Read reviews.

    const reviewsButton =
        target.closest("[data-reviews]");

    if (
        reviewsButton &&
        PAGE === "collection"
    ) {
        event.preventDefault();

        openReviews(
            reviewsButton.dataset.reviews
        );

        return;
    }

    // Select review stars.

    const ratingButton =
        target.closest("#ratingStars [data-rating]");

    if (ratingButton) {
        setRating(
            ratingButton.dataset.rating
        );

        return;
    }

    // Book dress.

    const bookButton =
        target.closest("[data-book]");

    if (
        bookButton &&
        PAGE === "collection"
    ) {
        event.preventDefault();

        selectDress(
            bookButton.dataset.book
        );

        return;
    }

    // Customer return.

    const returnButton =
        target.closest("[data-return]");

    if (
        returnButton &&
        PAGE === "customer"
    ) {
        openReturn(
            returnButton.dataset.return
        );

        return;
    }

    // Staff start rental.

    const startButton =
        target.closest("[data-start]");

    if (
        startButton &&
        PAGE === "staff"
    ) {
        openStartRental(
            startButton.dataset.start
        );

        return;
    }

    // Staff complete rental.

    const completeButton =
        target.closest("[data-complete]");

    if (
        completeButton &&
        PAGE === "staff"
    ) {
        openCompleteRental(
            completeButton.dataset.complete
        );

        return;
    }

    // Admin edit.

    const editButton =
        target.closest("[data-edit]");

    if (
        editButton &&
        PAGE === "admin"
    ) {
        openEditDress(
            editButton.dataset.edit
        );

        return;
    }

    // Admin delete.

    const deleteButton =
        target.closest("[data-delete]");

    if (
        deleteButton &&
        PAGE === "admin"
    ) {
        openDeleteDress(
            deleteButton.dataset.delete
        );
    }
});


/* =========================================
   32. IMAGE ERROR HANDLING
   ========================================= */

document.addEventListener(
    "error",
    event => {

        const image = event.target;

        if (!(image instanceof HTMLImageElement)) {
            return;
        }

        if (image.id === "dressImagePreview") {
            show("dressImagePreview", false);
            show("dressImagePlaceholder", true);

            return;
        }

        if (
            image.dataset.fallback === "true" ||
            image.getAttribute("src") === "/images/dress-1.jpg"
        ) {
            image.hidden = true;
            return;
        }

        image.dataset.fallback = "true";

        image.src = "/images/dress-1.jpg";

    },
    true
);


/* =========================================
   33. CONNECT ALL PAGE EVENTS
   ========================================= */

function bindEvents() {

    // Authentication.

    on(
        "loginForm",
        "submit",
        login
    );

    on(
        "registerForm",
        "submit",
        register
    );

    on(
        "logoutButton",
        "click",
        logout
    );


    // Collection.

    on(
        "search",
        "input",
        renderCatalog
    );

    on(
        "sizeFilter",
        "change",
        renderCatalog
    );

    on(
        "ratingFilter",
        "change",
        renderCatalog
    );

    on(
        "priceSort",
        "change",
        renderCatalog
    );

    on(
        "resetFilters",
        "click",
        resetFilters
    );

    on(
        "retryCatalog",
        "click",
        loadCatalog
    );


    // Favorites.

    on(
        "favoritesButton",
        "click",
        toggleFavoritesView
    );

    on(
        "showAllDresses",
        "click",
        showAllDresses
    );

    on(
        "browseAllDresses",
        "click",
        showAllDresses
    );


    // Reviews.

    on(
        "reviewForm",
        "submit",
        submitReview
    );

    on(
        "reviewComment",
        "input",
        updateCommentCount
    );

    on(
        "reviewsDialog",
        "close",
        () => {
            reviewsRequest++;
            selectedReviewDress = null;
        }
    );


    // Booking.

    on(
        "bookingForm",
        "submit",
        createBooking
    );

    on(
        "pickup",
        "change",
        updateBookingPrice
    );

    on(
        "due",
        "change",
        updateBookingPrice
    );


    // Customer and Staff.

    on(
        "refreshBookings",
        "click",
        loadBookings
    );

    on(
        "retryBookings",
        "click",
        loadBookings
    );

    on(
        "confirmReturn",
        "click",
        confirmReturn
    );


    // Staff.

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
   34. INITIALIZE WEBSITE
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
                redirectAfterLogin();
            }

            break;


        case "customer":

            if (!protectDashboard("CUSTOMER")) {
                return;
            }

            try {
                await fetchDresses();

            } catch (error) {
                console.warn(
                    "Dress catalog unavailable:",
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


        default:

            console.warn(
                "Unknown page:",
                PAGE
            );
    }
}


/* =========================================
   35. START APPLICATION
   ========================================= */

initialize().catch(error => {

    console.error(
        "Belle & Bloom initialization error:",
        error
    );

    toast(
        error.message || "Application error.",
        "error"
    );
});


/* =========================================
   END — BELLE & BLOOM VERSION 31
   ========================================= */
