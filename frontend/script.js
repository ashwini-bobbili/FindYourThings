
const API_URL = "http://127.0.0.1:8000";

// ==========================================
// COMMON HELPERS
// ==========================================

function getToken() {
    return localStorage.getItem("access_token");
}

function authHeaders(token = getToken()) {
    return {
        Authorization: `Bearer ${token}`
    };
}

async function getResponseData(response) {
    try {
        return await response.json();
    } catch {
        return {};
    }
}

function showMessage(element, message, color = "red") {
    if (!element) return;

    element.textContent = message;
    element.style.color = color;
}

// ==========================================
// NAVIGATION AND LOGOUT
// ==========================================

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

// ==========================================
// REGISTRATION
// ==========================================

const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const fullName = document.getElementById("fullName")?.value.trim();
        const email = document.getElementById("registerEmail")?.value.trim();
        const password = document.getElementById("registerPassword")?.value;

        const message = document.getElementById("registerMessage");
        const submitButton = registerForm.querySelector('button[type="submit"]');
        const resendOtpButton = document.getElementById("resendOtpButton");

        if (!fullName || !email || !password) {
            showMessage(message, "Please fill in all fields.");
            return;
        }

        if (resendOtpButton) {
            resendOtpButton.hidden = true;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Creating Account...";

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

            const data = await getResponseData(response);

            if (!response.ok) {
                throw new Error(data.detail || "Registration failed.");
            }

            showMessage(
                message,
                "Account created! Redirecting to email verification...",
                "green"
            );

            setTimeout(() => {
                window.location.href =
                    "verifyEmail.html?email=" +
                    encodeURIComponent(data.email || email);
            }, 1000);

        } catch (error) {
            showMessage(message, error.message);

            if (
                resendOtpButton &&
                error.message.toLowerCase().includes("email already registered")
            ) {
                resendOtpButton.hidden = false;
            }

            console.error("Registration error:", error);

        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Register";
        }
    });

    // Resend OTP from registration page
    const resendOtpButton = document.getElementById("resendOtpButton");

    if (resendOtpButton) {
        resendOtpButton.addEventListener("click", async function() {
            const email = document.getElementById("registerEmail")?.value.trim();
            const message = document.getElementById("registerMessage");

            if (!email) {
                showMessage(message, "Please enter your registered email.");
                return;
            }

            resendOtpButton.disabled = true;
            resendOtpButton.textContent = "Sending OTP...";

            try {
                const response = await fetch(`${API_URL}/resend-otp`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ email })
                });

                const data = await getResponseData(response);

                if (!response.ok) {
                    throw new Error(data.detail || "Unable to resend OTP.");
                }

                showMessage(
                    message,
                    data.message || "A new OTP has been sent.",
                    "green"
                );

                setTimeout(() => {
                    window.location.href =
                        "verifyEmail.html?email=" + encodeURIComponent(email);
                }, 1200);

            } catch (error) {
                showMessage(message, error.message);

            } finally {
                resendOtpButton.disabled = false;
                resendOtpButton.textContent = "Resend OTP";
            }
        });
    }
}

// ==========================================
// LOGIN
// ==========================================

const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const email = document.getElementById("loginEmail")?.value.trim();
        const password = document.getElementById("loginPassword")?.value;
        const message = document.getElementById("loginMessage");

        const submitButton = loginForm.querySelector('button[type="submit"]');

        if (!email || !password) {
            showMessage(message, "Please enter your email and password.");
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Logging in...";

        try {
            const response = await fetch(`${API_URL}/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email,
                    password
                })
            });

            const data = await getResponseData(response);

            if (!response.ok) {
                throw new Error(data.detail || "Login failed.");
            }

            localStorage.setItem("access_token", data.access_token);

            showMessage(message, "Login successful!", "green");

            window.location.href = "dashboard.html";

        } catch (error) {
            showMessage(message, error.message);
            console.error("Login error:", error);

        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Login";
        }
    });
}

// ==========================================
// DASHBOARD AUTHENTICATION
// ==========================================

const isDashboard = window.location.pathname
    .toLowerCase()
    .endsWith("dashboard.html");

let allItems = [];
let currentFilter = "All";
let currentUser = null;

if (isDashboard) {
    const token = getToken();

    if (!token) {
        window.location.href = "login.html";
    } else {
        loadDashboard(token);
        initializeDashboardFilters();
    }
}

// ==========================================
// LOAD DASHBOARD
// ==========================================

async function loadDashboard(token) {
    try {
        const profileResponse = await fetch(`${API_URL}/profile`, {
            headers: authHeaders(token)
        });

        if (!profileResponse.ok) {
            throw new Error("Authentication failed. Please login again.");
        }

        currentUser = await profileResponse.json();

        const welcomeMessage = document.getElementById("welcomeMessage");
        const headerWelcome = document.getElementById("headerWelcome");

        if (welcomeMessage) {
            welcomeMessage.textContent =
                `Hello, ${currentUser.full_name}!`;
        }

        if (headerWelcome) {
            headerWelcome.textContent =
                `Hello, ${currentUser.full_name}`;
        }

        await Promise.all([
            loadMyItems(token),
            loadContactRequests(token),
            loadAllItems(token)
        ]);

    } catch (error) {
        console.error("Dashboard loading error:", error);

        if (error.message.includes("Authentication failed")) {
            localStorage.removeItem("access_token");
            window.location.href = "login.html";
            return;
        }

        const errorMessage = document.getElementById("errorMessage");

        showMessage(
            errorMessage,
            "Unable to load reports. Check whether your backend is running."
        );

        if (errorMessage) {
            errorMessage.hidden = false;
        }

        const itemCount = document.getElementById("itemCount");

        if (itemCount) {
            itemCount.textContent = "Reports unavailable";
        }
    }
}

// ==========================================
// LOAD ALL REPORTS
// ==========================================

async function loadAllItems(token = getToken()) {
    const response = await fetch(`${API_URL}/items`, {
        headers: authHeaders(token)
    });

    const data = await getResponseData(response);

    if (!response.ok) {
        throw new Error(data.detail || "Could not load item reports.");
    }

    displayItems(data);
}

// ==========================================
// DISPLAY AND FILTER ITEMS
// ==========================================

function displayItems(items) {
    allItems = Array.isArray(items) ? items : [];
    applyFilters();
}

// ==========================================
// INITIALIZE DASHBOARD FILTERS
// ==========================================

function initializeDashboardFilters() {
    const searchInput = document.getElementById("searchInput");
    const searchButton = document.getElementById("searchButton");

    if (searchInput) {
        searchInput.addEventListener("input", applyFilters);

        searchInput.addEventListener("keydown", function(event) {
            if (event.key === "Enter") {
                event.preventDefault();
                applyFilters();
            }
        });
    }

    if (searchButton) {
        searchButton.addEventListener("click", function(event) {
            event.preventDefault();
            applyFilters();
        });
    }

    const categoryButtons = document.querySelectorAll(
        ".aurora-category-nav [data-filter]"
    );

    categoryButtons.forEach(button => {
        button.addEventListener("click", function(event) {
            event.preventDefault();

            currentFilter = this.dataset.filter || "All";

            categoryButtons.forEach(btn => {
                btn.classList.toggle("active", btn === this);
            });

            applyFilters();
        });
    });
}

// ==========================================
// SEARCH AND CATEGORY FILTERS
// ==========================================

function applyFilters() {
    const searchInput = document.getElementById("searchInput");

    const searchText = (searchInput?.value || "")
        .trim()
        .toLowerCase();

    const searchWords = searchText.split(/\s+/).filter(Boolean);

    const filteredItems = allItems.filter(item => {
        const itemType = String(item.type || "")
            .trim()
            .toLowerCase();

        const matchesType =
            currentFilter.toLowerCase() === "all" ||
            itemType === currentFilter.toLowerCase();

        const searchableText = [
            item.name,
            item.category,
            item.type,
            item.location,
            item.description,
            item.status,
            item.report_date,
            item.report_time
        ]
            .filter(value => value !== null && value !== undefined)
            .join(" ")
            .toLowerCase();

        const matchesSearch = searchWords.every(word =>
            searchableText.includes(word)
        );

        return matchesType && matchesSearch;
    });

    // Keep the normal Lost and Found sections below.
    const browseItems = allItems.filter(item => {
        const itemType = String(item.type || "")
            .trim()
            .toLowerCase();

        return currentFilter.toLowerCase() === "all" ||
            itemType === currentFilter.toLowerCase();
    });

    renderItems(browseItems);

    // Show matching reports separately at the top.
    renderSearchResults(filteredItems, searchText);
}

function renderSearchResults(items, searchText) {
    const section =
        document.getElementById("searchResultsSection");

    const container =
        document.getElementById("searchResultsContainer");

    const count =
        document.getElementById("searchResultCount");

    const empty =
        document.getElementById("searchResultsEmpty");

    if (!section || !container) return;

    container.innerHTML = "";

    // Hide search results when the search box is empty.
    if (!searchText) {
        section.hidden = true;
        return;
    }

    section.hidden = false;

    if (count) {
        count.textContent =
            `${items.length} matching report${items.length === 1 ? "" : "s"}`;
    }

    if (empty) {
        empty.hidden = items.length !== 0;
    }

    items.forEach(item => {
        container.appendChild(createItemCard(item));
    });
}

// ==========================================
// CREATE ITEM CARD
// ==========================================

function createItemCard(item) {
    const card = document.createElement("article");
    card.className = "item-card";

    if (item.photo_url) {
        const image = document.createElement("img");

        image.src = `${API_URL}${item.photo_url}`;
        image.alt = item.name || "Reported item";
        image.className = "item-photo";

        image.onerror = function() {
            image.style.display = "none";
        };

        card.appendChild(image);
    }

    const isLost =
        String(item.type || "").toLowerCase() === "lost";

    const badge = document.createElement("span");
    badge.className = `item-type ${isLost ? "lost" : "found"}`;
    badge.textContent = isLost ? "LOST ITEM" : "FOUND ITEM";

    const name = document.createElement("h3");
    name.textContent = item.name || "Unnamed item";

    const category = document.createElement("p");
    category.textContent = `Category: ${item.category || "Not specified"}`;

    const location = document.createElement("p");
    location.textContent = `Location: ${item.location || "Not specified"}`;

    const description = document.createElement("p");
    description.textContent =
        `Description: ${item.description || "No description provided"}`;

    const date = document.createElement("p");
    date.textContent = `Date: ${item.report_date || "Not specified"}`;

    const time = document.createElement("p");
    time.textContent = `Time: ${item.report_time || "Not specified"}`;

    const status = document.createElement("p");
    status.textContent = `Status: ${item.status || "Active"}`;

    card.append(
        badge,
        name,
        category,
        location,
        description,
        date,
        time,
        status
    );

    if (
        currentUser &&
        Number(item.owner_id) !== Number(currentUser.id) &&
        item.status === "Active"
    ) {
        const requestButton = document.createElement("button");

        requestButton.textContent = "Request to Contact";
        requestButton.className = "manage-button";

        requestButton.addEventListener("click", function() {
            sendContactRequest(item.id);
        });

        card.appendChild(requestButton);
    }

    return card;
}

// ==========================================
// RENDER LOST AND FOUND REPORTS
// ==========================================

function renderItems(items) {
    const lostContainer =
        document.getElementById("lostItemsContainer");

    const foundContainer =
        document.getElementById("foundItemsContainer");

    const lostEmpty =
        document.getElementById("lostEmptyMessage");

    const foundEmpty =
        document.getElementById("foundEmptyMessage");

    const emptyMessage =
        document.getElementById("emptyMessage");

    const itemCount =
        document.getElementById("itemCount");

    if (!lostContainer || !foundContainer) return;

    lostContainer.innerHTML = "";
    foundContainer.innerHTML = "";

    const lostItems = items.filter(item =>
        String(item.type || "").toLowerCase() === "lost"
    );

    const foundItems = items.filter(item =>
        String(item.type || "").toLowerCase() === "found"
    );

    if (itemCount) {
        itemCount.textContent =
            `${items.length} report${items.length === 1 ? "" : "s"}`;
    }

    if (lostEmpty) {
        lostEmpty.hidden = lostItems.length !== 0;
    }

    if (foundEmpty) {
        foundEmpty.hidden = foundItems.length !== 0;
    }

    if (emptyMessage) {
        emptyMessage.hidden = items.length !== 0;
    }

    lostItems.forEach(item => {
        lostContainer.appendChild(createItemCard(item));
    });

    foundItems.forEach(item => {
        foundContainer.appendChild(createItemCard(item));
    });
}

// ==========================================
// MY REPORTS
// ==========================================

async function loadMyItems(token = getToken()) {
    const container = document.getElementById("myItemsContainer");
    const count = document.getElementById("myItemCount");
    const emptyMessage = document.getElementById("myEmptyMessage");
    const errorMessage = document.getElementById("myErrorMessage");

    if (!container) return;

    try {
        const response = await fetch(`${API_URL}/my-items`, {
            headers: authHeaders(token)
        });

        const items = await getResponseData(response);

        if (!response.ok) {
            throw new Error(items.detail || "Could not load your reports.");
        }

        if (count) {
            count.textContent = `${items.length} report(s)`;
        }

        if (emptyMessage) {
            emptyMessage.hidden = items.length !== 0;
        }

        if (errorMessage) {
            errorMessage.hidden = true;
        }

        renderMyItems(items);

    } catch (error) {
        console.error("My reports error:", error);

        container.innerHTML = "";

        showMessage(errorMessage, error.message);

        if (errorMessage) {
            errorMessage.hidden = false;
        }
    }
}

function renderMyItems(items) {
    const container = document.getElementById("myItemsContainer");

    if (!container) return;

    container.innerHTML = "";

    items.forEach(item => {
        const card = document.createElement("article");
        card.className = "item-card";

        if (item.photo_url) {
            const image = document.createElement("img");

            image.src = `${API_URL}${item.photo_url}`;
            image.alt = item.name || "My reported item";
            image.className = "item-photo";

            image.onerror = function() {
                image.style.display = "none";
            };

            card.appendChild(image);
        }

        const badge = document.createElement("span");
        badge.className = "item-type";
        badge.textContent = `${(item.type || "").toUpperCase()} ITEM`;

        const name = document.createElement("h3");
        name.textContent = item.name;

        const location = document.createElement("p");
        location.textContent = `Location: ${item.location}`;

        const status = document.createElement("p");
        status.textContent = `Status: ${item.status}`;

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.className = "manage-button";

        editButton.addEventListener("click", function() {
            window.location.href = `report.html?edit=${item.id}`;
        });

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.className = "manage-button delete-button";

        deleteButton.addEventListener("click", function() {
            deleteMyItem(item.id);
        });

        const statusButton = document.createElement("button");

        statusButton.textContent =
            item.status === "Resolved"
                ? "Mark as Active"
                : "Mark as Resolved";

        statusButton.className = "manage-button";

        statusButton.addEventListener("click", function() {
            updateItemStatus(
                item,
                item.status === "Resolved" ? "Active" : "Resolved"
            );
        });

        const actions = document.createElement("div");
        actions.className = "item-actions";

        actions.append(editButton, deleteButton, statusButton);

        card.append(badge, name, location, status, actions);

        container.appendChild(card);
    });
}

// ==========================================
// DELETE MY REPORT
// ==========================================

async function deleteMyItem(itemId) {
    const confirmed = confirm(
        "Are you sure you want to delete this report?"
    );

    if (!confirmed) return;

    const token = getToken();

    try {
        const response = await fetch(`${API_URL}/items/${itemId}`, {
            method: "DELETE",
            headers: authHeaders(token)
        });

        const data = await getResponseData(response);

        if (!response.ok) {
            throw new Error(data.detail || "Could not delete report.");
        }

        alert("Report deleted successfully!");

        await refreshReports();

    } catch (error) {
        console.error(error);
        alert(error.message);
    }
}

// ==========================================
// UPDATE REPORT STATUS
// ==========================================

async function updateItemStatus(item, newStatus) {
    const confirmed = confirm(
        `Mark "${item.name}" as ${newStatus}?`
    );

    if (!confirmed) return;

    const token = getToken();
    const formData = new FormData();

    formData.append("name", item.name);
    formData.append("category", item.category);
    formData.append("type", item.type);
    formData.append("location", item.location);
    formData.append("description", item.description || "");
    formData.append("status", newStatus);

    if (item.report_date) {
        formData.append("report_date", item.report_date);
    }

    if (item.report_time) {
        formData.append("report_time", item.report_time);
    }

    try {
        const response = await fetch(`${API_URL}/items/${item.id}`, {
            method: "PUT",
            headers: authHeaders(token),
            body: formData
        });

        const data = await getResponseData(response);

        if (!response.ok) {
            throw new Error(data.detail || "Could not update status.");
        }

        alert(`Report marked as ${newStatus}!`);

        await refreshReports();

    } catch (error) {
        console.error(error);
        alert(error.message);
    }
}

// ==========================================
// REFRESH DASHBOARD REPORTS
// ==========================================

async function refreshReports() {
    const token = getToken();

    if (!token) {
        window.location.href = "login.html";
        return;
    }

    try {
        await Promise.all([
            loadAllItems(token),
            loadMyItems(token),
            loadContactRequests(token)
        ]);

    } catch (error) {
        console.error("Refresh error:", error);
        alert(error.message);
    }
}

// ==========================================
// CREATE AND EDIT REPORTS
// ==========================================

const reportForm = document.getElementById("reportForm");

if (reportForm) {
    const token = getToken();

    if (!token) {
        window.location.href = "login.html";
    } else {
        initializeReportForm(token);
    }
}

async function initializeReportForm(token) {
    const params = new URLSearchParams(window.location.search);

    const editId = params.get("edit");
    const requestedType = params.get("type");

    const itemType = document.getElementById("itemType");
    const reportHeading = document.getElementById("reportHeading");
    const submitButton = document.getElementById("submitReportButton");
    const message = document.getElementById("reportMessage");

    const photoInput = document.getElementById("itemPhoto");
    const photoContainer = document.getElementById("currentPhotoContainer");
    const photoPreview = document.getElementById("currentPhotoPreview");

    const removePhotoControl = document.getElementById("removePhoto");

    let existingStatus = "Active";
    let removeExistingPhoto = false;

    if (!itemType || !reportHeading || !submitButton || !photoInput) {
        console.error("One or more report form elements are missing.");
        return;
    }

    if (requestedType === "Lost" || requestedType === "Found") {
        itemType.value = requestedType;
    }

    function updateReportHeading() {
        if (editId) {
            reportHeading.textContent = "Edit Your Report";
        } else {
            reportHeading.textContent =
                `Report ${itemType.value} Item`;
        }
    }

    itemType.addEventListener("change", updateReportHeading);

    // Load existing report while editing.
    if (editId) {
        reportHeading.textContent = "Loading Report...";
        submitButton.disabled = true;

        try {
            const response = await fetch(`${API_URL}/items/${editId}`, {
                headers: authHeaders(token)
            });

            const item = await getResponseData(response);

            if (!response.ok) {
                throw new Error(
                    item.detail || "Could not load this report."
                );
            }

            const profileResponse = await fetch(`${API_URL}/profile`, {
                headers: authHeaders(token)
            });

            const profile = await getResponseData(profileResponse);

            if (!profileResponse.ok) {
                throw new Error("Please log in again.");
            }

            if (Number(item.owner_id) !== Number(profile.id)) {
                throw new Error("You can only edit your own reports.");
            }

            document.getElementById("itemName").value = item.name || "";
            document.getElementById("itemCategory").value =
                item.category || "";

            itemType.value = item.type || "Lost";

            document.getElementById("itemLocation").value =
                item.location || "";

            document.getElementById("itemDescription").value =
                item.description || "";

            document.getElementById("reportDate").value =
                item.report_date ? item.report_date.slice(0, 10) : "";

            document.getElementById("reportTime").value =
                item.report_time ? item.report_time.slice(0, 5) : "";

            existingStatus = item.status || "Active";

            if (item.photo_url && photoPreview && photoContainer) {
                photoPreview.src = `${API_URL}${item.photo_url}`;
                photoPreview.style.display = "block";
                photoContainer.hidden = false;
            }

            updateReportHeading();

            submitButton.textContent = "Update Report";
            submitButton.disabled = false;

        } catch (error) {
            console.error("Loading report error:", error);

            showMessage(message, error.message);

            reportHeading.textContent = "Edit Your Report";
            submitButton.disabled = true;
            return;
        }

    } else {
        updateReportHeading();
    }

    // Preview selected photo.
    photoInput.addEventListener("change", function() {
        if (photoInput.files.length > 0) {
            const previewUrl = URL.createObjectURL(photoInput.files[0]);

            if (photoPreview && photoContainer) {
                photoPreview.src = previewUrl;
                photoPreview.style.display = "block";
                photoContainer.hidden = false;
            }

            removeExistingPhoto = false;

            if (removePhotoControl?.type === "checkbox") {
                removePhotoControl.checked = false;
            }
        }
    });

    // Photo removal using a checkbox.
    if (removePhotoControl?.type === "checkbox") {
        removePhotoControl.addEventListener("change", function() {
            removeExistingPhoto = removePhotoControl.checked;

            if (photoPreview) {
                photoPreview.style.display =
                    removeExistingPhoto ? "none" : "block";
            }

            if (removeExistingPhoto) {
                photoInput.value = "";
            }
        });
    }

    // Photo removal using a button.
    if (
        removePhotoControl &&
        removePhotoControl.tagName === "BUTTON"
    ) {
        removePhotoControl.addEventListener("click", function() {
            removeExistingPhoto = !removeExistingPhoto;

            if (photoPreview) {
                photoPreview.style.display =
                    removeExistingPhoto ? "none" : "block";
            }

            if (removeExistingPhoto) {
                photoInput.value = "";
                removePhotoControl.textContent = "Photo will be removed";
            } else {
                removePhotoControl.textContent = "Remove current photo";
            }
        });
    }

    // Submit new report or update an existing report.
    reportForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const formData = new FormData();

        formData.append(
            "name",
            document.getElementById("itemName").value.trim()
        );

        formData.append(
            "category",
            document.getElementById("itemCategory").value
        );

        formData.append("type", itemType.value);

        formData.append(
            "location",
            document.getElementById("itemLocation").value.trim()
        );

        formData.append(
            "description",
            document.getElementById("itemDescription").value.trim()
        );

        const reportDate =
            document.getElementById("reportDate").value;

        const reportTime =
            document.getElementById("reportTime").value;

        if (reportDate) {
            formData.append("report_date", reportDate);
        }

        if (reportTime) {
            formData.append("report_time", reportTime);
        }

        if (photoInput.files.length > 0) {
            formData.append("photo", photoInput.files[0]);
        }

        if (editId) {
            formData.append("status", existingStatus);

            formData.append(
                "remove_photo",
                String(removeExistingPhoto && photoInput.files.length === 0)
            );
        }

        submitButton.disabled = true;
        submitButton.textContent =
            editId ? "Updating..." : "Submitting...";

        showMessage(message, "");

        try {
            const url = editId
                ? `${API_URL}/items/${editId}`
                : `${API_URL}/items`;

            const response = await fetch(url, {
                method: editId ? "PUT" : "POST",
                headers: authHeaders(token),
                body: formData
            });

            const data = await getResponseData(response);

            if (!response.ok) {
                let errorMessage = "Unable to save report.";

                if (Array.isArray(data.detail)) {
                    errorMessage = data.detail
                        .map(error => error.msg || "Invalid input")
                        .join(", ");
                } else if (typeof data.detail === "string") {
                    errorMessage = data.detail;
                }

                throw new Error(errorMessage);
            }

            showMessage(
                message,
                editId
                    ? "Report updated successfully!"
                    : "Report submitted successfully!",
                "green"
            );

            setTimeout(() => {
                window.location.href = "dashboard.html";
            }, 1200);

        } catch (error) {
            console.error("Report save error:", error);
            showMessage(message, error.message);

        } finally {
            submitButton.disabled = false;
            submitButton.textContent =
                editId ? "Update Report" : "Submit Report";
        }
    });
}

// ==========================================
// CONTACT REQUESTS
// ==========================================

async function sendContactRequest(itemId) {
    const message = prompt(
        "Write a message to the item owner explaining why you want to contact them:"
    );

    if (message === null) return;

    if (!message.trim()) {
        alert("Please enter a message.");
        return;
    }

    if (message.trim().length > 1000) {
        alert("Message cannot exceed 1000 characters.");
        return;
    }

    const token = getToken();

    try {
        const response = await fetch(`${API_URL}/contact-requests`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...authHeaders(token)
            },
            body: JSON.stringify({
                item_id: itemId,
                message: message.trim()
            })
        });

        const data = await getResponseData(response);

        if (!response.ok) {
            throw new Error(
                data.detail || "Unable to send contact request."
            );
        }

        alert("Contact request sent successfully!");

        await loadContactRequests(token);

    } catch (error) {
        alert(error.message);
        console.error(error);
    }
}

// ==========================================
// LOAD SENT AND RECEIVED REQUESTS
// ==========================================

async function loadContactRequests(token = getToken()) {
    try {
        const [sentResponse, receivedResponse] = await Promise.all([
            fetch(`${API_URL}/contact-requests/sent`, {
                headers: authHeaders(token)
            }),

            fetch(`${API_URL}/contact-requests/received`, {
                headers: authHeaders(token)
            })
        ]);

        const sentRequests = await getResponseData(sentResponse);
        const receivedRequests = await getResponseData(receivedResponse);

        if (!sentResponse.ok || !receivedResponse.ok) {
            throw new Error("Unable to load contact requests.");
        }

        displaySentRequests(sentRequests);
        displayReceivedRequests(receivedRequests);

    } catch (error) {
        console.error("Contact request loading error:", error);
    }
}

// ==========================================
// DISPLAY SENT REQUESTS
// ==========================================

function displaySentRequests(requests) {
    const container =
        document.getElementById("sentRequestsContainer");

    const emptyMessage =
        document.getElementById("sentRequestsEmpty");

    if (!container) return;

    container.innerHTML = "";

    if (emptyMessage) {
        emptyMessage.hidden = requests.length !== 0;
    }

    requests.forEach(request => {
        const card = document.createElement("article");
        card.className = "item-card";

        const heading = document.createElement("h3");
        heading.textContent = request.item_name;

        const owner = document.createElement("p");
        owner.textContent = `Owner: ${request.owner_name}`;

        const message = document.createElement("p");
        message.textContent = `Your message: ${request.message}`;

        const status = document.createElement("p");
        status.textContent = `Status: ${request.status}`;

        const statusText = String(request.status || "").toLowerCase();

        if (statusText === "pending") {
            status.style.color = "#b7791f";
        } else if (statusText === "accepted") {
            status.style.color = "green";
        } else {
            status.style.color = "red";
        }

        card.append(heading, owner, message, status);

        if (
            request.status === "Accepted" &&
            request.shared_contact
        ) {
            const contactHeading = document.createElement("h4");
            contactHeading.textContent =
                "Owner's Shared Contact Details";

            card.appendChild(contactHeading);

            if (request.shared_contact.email) {
                const email = document.createElement("p");
                email.textContent =
                    `Email: ${request.shared_contact.email}`;

                card.appendChild(email);
            }

            if (request.shared_contact.phone_number) {
                const phone = document.createElement("p");
                phone.textContent =
                    `Phone: ${request.shared_contact.phone_number}`;

                card.appendChild(phone);
            }

            if (
                !request.shared_contact.email &&
                !request.shared_contact.phone_number
            ) {
                const privateMessage = document.createElement("p");

                privateMessage.textContent =
                    "The owner accepted your request but did not share contact details.";

                card.appendChild(privateMessage);
            }
        }

        container.appendChild(card);
    });
}

// ==========================================
// DISPLAY RECEIVED REQUESTS
// ==========================================

function displayReceivedRequests(requests) {
    const container =
        document.getElementById("receivedRequestsContainer");

    const emptyMessage =
        document.getElementById("receivedRequestsEmpty");

    if (!container) return;

    container.innerHTML = "";

    if (emptyMessage) {
        emptyMessage.hidden = requests.length !== 0;
    }

    requests.forEach(request => {
        const card = document.createElement("article");
        card.className = "item-card";

        const heading = document.createElement("h3");
        heading.textContent = request.item_name;

        const requester = document.createElement("p");
        requester.textContent =
            `Requested by: ${request.requester_name}`;

        const message = document.createElement("p");
        message.textContent = `Message: ${request.message}`;

        const status = document.createElement("p");
        status.textContent = `Status: ${request.status}`;

        card.append(heading, requester, message, status);

        if (request.status === "Pending") {
            const emailLabel = document.createElement("label");
            const emailCheckbox = document.createElement("input");

            emailCheckbox.type = "checkbox";

            emailLabel.append(
                emailCheckbox,
                document.createTextNode(" Share my email address")
            );

            const phoneLabel = document.createElement("label");
            const phoneCheckbox = document.createElement("input");

            phoneCheckbox.type = "checkbox";

            phoneLabel.append(
                phoneCheckbox,
                document.createTextNode(" Share my phone number")
            );

            card.append(emailLabel, phoneLabel);

            const acceptButton = document.createElement("button");
            acceptButton.textContent = "Accept";
            acceptButton.className = "manage-button";

            acceptButton.addEventListener("click", function() {
                respondToContactRequest(
                    request.id,
                    "Accepted",
                    emailCheckbox.checked,
                    phoneCheckbox.checked
                );
            });

            const declineButton = document.createElement("button");
            declineButton.textContent = "Decline";
            declineButton.className =
                "manage-button delete-button";

            declineButton.addEventListener("click", function() {
                respondToContactRequest(
                    request.id,
                    "Declined",
                    false,
                    false
                );
            });

            const actions = document.createElement("div");
            actions.className = "item-actions";

            actions.append(acceptButton, declineButton);
            card.appendChild(actions);

        } else if (request.status === "Accepted") {
            const sharing = document.createElement("p");
            const shared = [];

            if (request.share_email) shared.push("Email");
            if (request.share_phone) shared.push("Phone number");

            sharing.textContent = shared.length
                ? `You agreed to share: ${shared.join(" and ")}`
                : "You accepted without sharing contact details.";

            card.appendChild(sharing);
        }

        container.appendChild(card);
    });
}

// ==========================================
// ACCEPT OR DECLINE CONTACT REQUEST
// ==========================================

async function respondToContactRequest(
    requestId,
    status,
    shareEmail,
    sharePhone
) {
    if (status === "Accepted" && sharePhone) {
        if (!currentUser || !currentUser.phone_number) {
            alert(
                "Please add your phone number in the My Profile section before accepting this request."
            );
            return;
        }

        const confirmed = confirm(
            "You are about to share your phone number with the student who sent this request. Do you want to continue?"
        );

        if (!confirmed) return;
    }

    if (status === "Declined") {
        const confirmed = confirm(
            "Are you sure you want to decline this request?"
        );

        if (!confirmed) return;
    }

    const token = getToken();

    try {
        const response = await fetch(
            `${API_URL}/contact-requests/${requestId}/respond`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    ...authHeaders(token)
                },
                body: JSON.stringify({
                    status,
                    share_email: status === "Accepted" && shareEmail,
                    share_phone: status === "Accepted" && sharePhone
                })
            }
        );

        const data = await getResponseData(response);

        if (!response.ok) {
            throw new Error(
                data.detail || "Unable to update contact request."
            );
        }

        alert(
            status === "Accepted"
                ? "Contact request accepted!"
                : "Contact request declined."
        );

        await loadContactRequests(token);

    } catch (error) {
        alert(error.message);
        console.error(error);
    }
}


// ==========================================
// FORGOT PASSWORD
// ==========================================

const forgotPasswordForm =
    document.getElementById("forgotPasswordForm");

if (forgotPasswordForm) {
    forgotPasswordForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const email =
            document.getElementById("forgotEmail").value.trim();

        const message =
            document.getElementById("forgotPasswordMessage");

        const submitButton =
            forgotPasswordForm.querySelector('button[type="submit"]');

        if (!email) {
            showMessage(message, "Please enter your email address.");
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Sending OTP...";

        try {
            const response = await fetch(`${API_URL}/forgot-password`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ email })
            });

            const data = await getResponseData(response);

            if (!response.ok) {
                throw new Error(
                    data.detail || "Unable to process your request."
                );
            }

            showMessage(
                message,
                data.message ||
                "If an account exists for this email, a password reset OTP has been sent.",
                "green"
            );

            setTimeout(() => {
                window.location.href =
                    "resetPassword.html?email=" +
                    encodeURIComponent(email);
            }, 1500);

        } catch (error) {
            showMessage(message, error.message);
            console.error("Forgot password error:", error);

        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Send OTP →";
        }
    });
}



// ==========================================
// RESET PASSWORD
// ==========================================

const resetPasswordForm =
    document.getElementById("resetPasswordForm");

if (resetPasswordForm) {

    const emailInput = document.getElementById("resetEmail");

    const otpInput = document.getElementById("resetOTP");

    const newPasswordInput =
        document.getElementById("newPassword");

    const confirmPasswordInput =
        document.getElementById("confirmNewPassword");

    const message =
        document.getElementById("resetPasswordMessage");

    const submitButton =
        resetPasswordForm.querySelector('button[type="submit"]');

    // Get email from URL and fill the email field
    const urlParams = new URLSearchParams(window.location.search);

    const emailFromURL = urlParams.get("email");

    if (emailFromURL) {
        emailInput.value = emailFromURL;
    }

    resetPasswordForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const email = emailInput.value.trim();
        const otp = otpInput.value.trim();
        const newPassword = newPasswordInput.value;
        const confirmPassword = confirmPasswordInput.value;

        // Check OTP
        if (!/^\d{6}$/.test(otp)) {
            showMessage(message, "Please enter a valid 6-digit OTP.");
            return;
        }

        // Check password length
        if (newPassword.length < 8) {
            showMessage(
                message,
                "Password must contain at least 8 characters."
            );
            return;
        }

        // Check whether passwords match
        if (newPassword !== confirmPassword) {
            showMessage(message, "Passwords do not match.");
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Resetting Password...";

        try {

            const response = await fetch(`${API_URL}/reset-password`, {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    email: email,
                    otp: otp,
                    new_password: newPassword
                })
            });

            const data = await getResponseData(response);

            if (!response.ok) {
                throw new Error(
                    data.detail || "Password reset failed."
                );
            }

            showMessage(
                message,
                data.message || "Password reset successfully!",
                "green"
            );

            resetPasswordForm.reset();

            setTimeout(() => {
                window.location.href = "login.html";
            }, 1800);

        } catch (error) {

            showMessage(message, error.message);

            console.error("Reset password error:", error);

        } finally {

            submitButton.disabled = false;
            submitButton.textContent = "Reset Password →";

        }

    });
}

