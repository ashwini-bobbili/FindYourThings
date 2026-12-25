
const API_URL = "http://127.0.0.1:8000";

// ==================================
// NAVIGATION
// ==================================

function goToLogin() {
    window.location.href = "login.html";
}

function logout() {
    localStorage.removeItem("access_token");
    window.location.href = "index.html";
}

const logoutButton = document.getElementById("logoutButton");

if (logoutButton) {
    logoutButton.addEventListener("click", logout);
}


// ==================================
// REGISTRATION
// ==================================

const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const fullName = document.getElementById("fullName").value;
        const email = document.getElementById("registerEmail").value;
        const password = document.getElementById("registerPassword").value;
        const message = document.getElementById("registerMessage");

        try {
            const response = await fetch(`${API_URL}/register`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    full_name: fullName,
                    email: email,
                    password: password
                })
            });

            const data = await response.json();

            if (response.ok) {
                message.textContent = "Registration successful! Please login.";
                message.style.color = "green";
                registerForm.reset();
            } else {
                message.textContent = data.detail || "Registration failed.";
                message.style.color = "red";
            }

        } catch (error) {
            message.textContent = "Backend connection failed!";
            message.style.color = "red";
            console.error(error);
        }
    });
}


// ==================================
// LOGIN
// ==================================

const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const email = document.getElementById("loginEmail").value;
        const password = document.getElementById("loginPassword").value;
        const message = document.getElementById("loginMessage");

        try {
            const response = await fetch(`${API_URL}/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email: email,
                    password: password
                })
            });

            const data = await response.json();

            if (response.ok) {
                localStorage.setItem("access_token", data.access_token);

                // Open dashboard after successful login
                window.location.href = "dashboard.html";

            } else {
                message.textContent = data.detail || "Login failed.";
                message.style.color = "red";
            }

        } catch (error) {
            message.textContent = "Backend connection failed!";
            message.style.color = "red";
            console.error(error);
        }
    });
}


// ==================================
// DASHBOARD AUTHENTICATION
// ==================================

const isDashboard = window.location.pathname.endsWith("dashboard.html");

if (isDashboard) {
    const token = localStorage.getItem("access_token");

    if (!token) {
        window.location.href = "login.html";
    } else {
        loadDashboard(token);
    }
}


// ==================================
// LOAD PROFILE AND ITEMS
// ==================================

async function loadDashboard(token) {
    try {
        // Load logged-in student's profile
        const profileResponse = await fetch(`${API_URL}/profile`, {
            headers: {
                "Authorization": `Bearer ${token}`
            }
        });

        if (!profileResponse.ok) {
            throw new Error("Authentication failed. Please login again.");
        }

        const profile = await profileResponse.json();

        document.getElementById("welcomeMessage").textContent =
            `Welcome, ${profile.full_name}!`;

        document.getElementById("headerWelcome").textContent =
            `Hello, ${profile.full_name}`;

        // Load all available lost and found reports
        const itemsResponse = await fetch(`${API_URL}/items`, {
            headers: {
                "Authorization": `Bearer ${token}`
            }
        });

        if (!itemsResponse.ok) {
            throw new Error("Could not load item reports.");
        }

        const items = await itemsResponse.json();

        displayItems(items);

    } catch (error) {
        console.error(error);

        if (error.message.includes("Authentication failed")) {
            localStorage.removeItem("access_token");
            window.location.href = "login.html";
            return;
        }

        document.getElementById("itemsContainer").innerHTML = "";
        document.getElementById("errorMessage").textContent =
            "Unable to load reports. Check whether your backend is running.";
        document.getElementById("errorMessage").hidden = false;
        document.getElementById("itemCount").textContent = "Reports unavailable";
    }
}


// ==================================
// DISPLAY ITEM CARDS
// ==================================

let allItems = [];
let currentFilter = "All";

function displayItems(items) {
    allItems = Array.isArray(items) ? items : [];

    applyFilters();
}

function renderItems(items) {
    const container = document.getElementById("itemsContainer");
    const emptyMessage = document.getElementById("emptyMessage");
    const itemCount = document.getElementById("itemCount");

    container.innerHTML = "";

    itemCount.textContent =
        `${items.length} report${items.length === 1 ? "" : "s"}`;

    emptyMessage.hidden = items.length !== 0;

    items.forEach(item => {
        const type = String(item.type || "").toLowerCase();
        const isLost = type === "lost";

        const card = document.createElement("article");
        card.className = "item-card";

        // Use textContent to safely display values from the API
        const icon = document.createElement("div");
        icon.className = "item-icon";
        icon.textContent = "📦";

        const badge = document.createElement("span");
        badge.className = `item-type ${isLost ? "lost" : "found"}`;
        badge.textContent = isLost ? "LOST ITEM" : "FOUND ITEM";

        const name = document.createElement("h3");
        name.textContent = item.name || "Unnamed item";

        const category = document.createElement("p");
        category.textContent = `Category: ${item.category || "Not specified"}`;

        const location = document.createElement("p");
        location.textContent = `Location: ${item.location || "Not specified"}`;

        card.append(icon, badge, name, category, location);
        container.appendChild(card);
    });
}


// ==================================
// SEARCH AND CATEGORY FILTERS
// ==================================

function applyFilters() {
    const searchInput = document.getElementById("searchInput");
    const searchText = searchInput.value.trim().toLowerCase();

    const filteredItems = allItems.filter(item => {
        const matchesType =
            currentFilter === "All" ||
            String(item.type || "").toLowerCase() === currentFilter.toLowerCase();

        const searchableText = [
            item.name,
            item.category,
            item.type,
            item.location
        ].join(" ").toLowerCase();

        const matchesSearch = searchableText.includes(searchText);

        return matchesType && matchesSearch;
    });

    renderItems(filteredItems);
}

const searchInput = document.getElementById("searchInput");
const searchButton = document.getElementById("searchButton");

if (searchInput) {
    searchInput.addEventListener("input", applyFilters);
}

if (searchButton) {
    searchButton.addEventListener("click", applyFilters);
}

const categoryButtons = document.querySelectorAll(".category-button");

categoryButtons.forEach(button => {
    button.addEventListener("click", function() {
        categoryButtons.forEach(btn => btn.classList.remove("active"));

        this.classList.add("active");
        currentFilter = this.dataset.filter;

        applyFilters();
    });
});
