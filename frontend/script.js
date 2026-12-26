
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

// ==================================
// REGISTRATION
// ==================================

const registerForm = document.getElementById("registerForm");
const resendOtpButton = document.getElementById("resendOtpButton");

if (registerForm) {

    registerForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const fullName = document.getElementById("fullName").value.trim();
        const email = document.getElementById("registerEmail").value.trim();
        const password = document.getElementById("registerPassword").value;
        const message = document.getElementById("registerMessage");
        const submitButton = registerForm.querySelector('button[type="submit"]');

        message.textContent = "";
        resendOtpButton.hidden = true;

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

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "Registration failed.");
            }

            message.textContent =
                "Account created! Redirecting to email verification...";
            message.style.color = "green";

            setTimeout(() => {
                window.location.href =
                    "verifyEmail.html?email=" +
                    encodeURIComponent(data.email || email);
            }, 1000);

        } catch (error) {

            message.textContent = error.message;
            message.style.color = "red";

            // Show Resend OTP when email is already registered
            if (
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


    // ==================================
    // RESEND OTP
    // ==================================

    resendOtpButton.addEventListener("click", async function() {

        const email = document.getElementById("registerEmail").value.trim();
        const message = document.getElementById("registerMessage");

        if (!email) {
            message.textContent = "Please enter your registered email address.";
            message.style.color = "red";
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
                body: JSON.stringify({
                    email: email
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "Unable to resend OTP.");
            }

            message.textContent =
                data.message || "A new OTP has been sent to your email.";

            message.style.color = "green";

            setTimeout(() => {
                window.location.href =
                    "verifyEmail.html?email=" +
                    encodeURIComponent(email);
            }, 1500);

        } catch (error) {

            message.textContent = error.message;
            message.style.color = "red";

        } finally {

            resendOtpButton.disabled = false;
            resendOtpButton.textContent = "Resend OTP";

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
        currentUser = profile;
        await loadMyItems(token);
        await loadContactRequests(token);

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

        // Load reports belonging to the logged-in student
        await loadMyItems(token);
        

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
let currentUser = null;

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

        const badge = document.createElement("span");
        badge.className = `item-type ${isLost ? "lost" : "found"}`;
        badge.textContent = isLost ? "LOST ITEM" : "FOUND ITEM";

        const name = document.createElement("h3");
        name.textContent = item.name || "Unnamed item";

        const category = document.createElement("p");
        category.textContent = `Category: ${item.category || "Not specified"}`;

        const location = document.createElement("p");
        location.textContent = `Location: ${item.location || "Not specified"}`;

        const status = document.createElement("p");
        status.textContent = `Status: ${item.status || "Active"}`;

        card.append(badge, name, category, location, status);

        if (
            currentUser &&
            Number(item.owner_id) !== Number(currentUser.id) &&
            item.status === "Active"
        ) {
            const requestButton = document.createElement("button");

            requestButton.textContent = "Request to Contact";
            requestButton.className = "manage-button";

            requestButton.addEventListener("click", () => {
                sendContactRequest(item.id);
            });

            card.appendChild(requestButton);
        }

        container.appendChild(card);
    });
}

//===============================
// MY REPORTS
// ==================================

async function loadMyItems(token) {
    const container = document.getElementById("myItemsContainer");
    const count = document.getElementById("myItemCount");
    const emptyMessage = document.getElementById("myEmptyMessage");
    const errorMessage = document.getElementById("myErrorMessage");

    try {
        const response = await fetch(`${API_URL}/my-items`, {
            headers: {
                "Authorization": `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error("Could not load your reports.");
        }

        const items = await response.json();

        count.textContent = `${items.length} report(s)`;
        emptyMessage.hidden = items.length !== 0;
        errorMessage.hidden = true;

        renderMyItems(items);

    } catch (error) {
        console.error(error);
        container.innerHTML = "";

        errorMessage.textContent = error.message;
        errorMessage.hidden = false;
    }
}


// Display reports owned by the logged-in student

function renderMyItems(items) {
    const container = document.getElementById("myItemsContainer");

    container.innerHTML = "";

    items.forEach(item => {
        const card = document.createElement("article");
        card.className = "item-card";

        if (item.photo_url) {
            const image = document.createElement("img");

            image.src = `${API_URL}${item.photo_url}`;
            image.alt = item.name;
            image.className = "item-photo";

            image.onerror = function() {
                image.style.display = "none";
            };

            card.appendChild(image);
        }

        const badge = document.createElement("span");
        badge.className = "item-type";
        badge.textContent = `${item.type.toUpperCase()} ITEM`;

        const name = document.createElement("h3");
        name.textContent = item.name;

        const location = document.createElement("p");
        location.textContent = `Location: ${item.location}`;

        const status = document.createElement("p");
        status.textContent = `Status: ${item.status}`;

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.className = "manage-button";
        editButton.addEventListener("click", () => {
            window.location.href = `report.html?edit=${item.id}`;
        });

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.className = "manage-button delete-button";
        deleteButton.addEventListener("click", () => {
            deleteMyItem(item.id);
        });

        const statusButton = document.createElement("button");
        statusButton.textContent =
            item.status === "Resolved"
                ? "Mark as Active"
                : "Mark as Resolved";

        statusButton.className = "manage-button";

        statusButton.addEventListener("click", () => {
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


// ==================================
// DELETE MY REPORT
// ==================================

async function deleteMyItem(itemId) {

    const confirmed = confirm(
        "Are you sure you want to delete this report?"
    );

    if (!confirmed) {
        return;
    }

    const token = localStorage.getItem("access_token");

    try {
        const response = await fetch(`${API_URL}/items/${itemId}`, {
            method: "DELETE",
            headers: {
                "Authorization": `Bearer ${token}`
            }
        });

        const data = await response.json();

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


// ==================================
// UPDATE REPORT STATUS
// ==================================

async function updateItemStatus(item, newStatus) {

    const confirmed = confirm(
        `Mark "${item.name}" as ${newStatus}?`
    );

    if (!confirmed) {
        return;
    }

    const token = localStorage.getItem("access_token");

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
            headers: {
                "Authorization": `Bearer ${token}`
            },
            body: formData
        });

        const data = await response.json();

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


// ==================================
// REFRESH REPORTS
// ==================================

async function refreshReports() {

    const token = localStorage.getItem("access_token");

    if (!token) {
        window.location.href = "login.html";
        return;
    }

    try {
        const [allResponse, myResponse] = await Promise.all([
            fetch(`${API_URL}/items`, {
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            }),

            fetch(`${API_URL}/my-items`, {
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            })
        ]);

        if (!allResponse.ok || !myResponse.ok) {
            throw new Error("Could not refresh reports.");
        }

        const allItemsData = await allResponse.json();
        const myItemsData = await myResponse.json();

        displayItems(allItemsData);

        document.getElementById("myItemCount").textContent =
            `${myItemsData.length} report(s)`;

        document.getElementById("myEmptyMessage").hidden =
            myItemsData.length !== 0;

        renderMyItems(myItemsData);

    } catch (error) {
        console.error(error);
        alert(error.message);
    }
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


// ==================================
// REPORT LOST / FOUND ITEM
// ==================================
// ==================================
// CREATE AND EDIT REPORTS
// ==================================

const reportForm = document.getElementById("reportForm");

if (reportForm) {

    const token = localStorage.getItem("access_token");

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
    const removePhotoCheckbox = document.getElementById("removePhoto");

    let existingStatus = "Active";

    if (requestedType === "Lost" || requestedType === "Found") {
        itemType.value = requestedType;
    }

    function updateReportHeading() {
        reportHeading.textContent = editId
            ? "Edit Your Report"
            : `Report ${itemType.value} Item`;
    }

    itemType.addEventListener("change", updateReportHeading);

    // Load existing report when editing
    if (editId) {

        reportHeading.textContent = "Loading Report...";
        submitButton.disabled = true;

        try {

            const response = await fetch(`${API_URL}/items/${editId}`, {
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            });

            const item = await response.json();

            if (!response.ok) {
                throw new Error(
                    item.detail || "Could not load this report."
                );
            }

            // The backend must enforce ownership on PUT.
            // This check also prevents editing another student's report
            // through this form.
            const profileResponse = await fetch(`${API_URL}/profile`, {
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            });

            if (!profileResponse.ok) {
                throw new Error("Please log in again.");
            }

            const profile = await profileResponse.json();

            if (Number(item.owner_id) !== Number(profile.id)) {
                throw new Error("You can only edit your own reports.");
            }

            document.getElementById("itemName").value = item.name || "";
            document.getElementById("itemCategory").value = item.category || "";
            itemType.value = item.type || "Lost";
            document.getElementById("itemLocation").value = item.location || "";
            document.getElementById("itemDescription").value =
                item.description || "";

            document.getElementById("reportDate").value =
                item.report_date ? item.report_date.slice(0, 10) : "";

            document.getElementById("reportTime").value =
                item.report_time ? item.report_time.slice(0, 5) : "";

            existingStatus = item.status || "Active";

            if (item.photo_url) {
                photoPreview.src = `${API_URL}${item.photo_url}`;
                photoContainer.hidden = false;
            }

            updateReportHeading();

            submitButton.textContent = "Update Report";
            submitButton.disabled = false;

        } catch (error) {

            console.error("Loading report error:", error);

            message.textContent = error.message;
            message.style.color = "red";

            reportHeading.textContent = "Edit Your Report";
            submitButton.disabled = true;
            return;
        }

    } else {
        updateReportHeading();
    }

    // Show a preview if the student selects a replacement photo
    photoInput.addEventListener("change", function() {

        if (photoInput.files.length > 0) {
            photoPreview.src = URL.createObjectURL(photoInput.files[0]);
            photoContainer.hidden = false;
            removePhotoCheckbox.checked = false;
        }
    });

    removePhotoCheckbox.addEventListener("change", function() {
        if (removePhotoCheckbox.checked) {
            photoInput.value = "";
            photoPreview.style.display = "none";
        } else {
            photoPreview.style.display = "block";
        }
    });

    // Submit either a new report or an update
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

        const reportDate = document.getElementById("reportDate").value;
        const reportTime = document.getElementById("reportTime").value;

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
                removePhotoCheckbox.checked && photoInput.files.length === 0
            );
        }

        submitButton.disabled = true;
        submitButton.textContent = editId ? "Updating..." : "Submitting...";
        message.textContent = "";

        try {

            const url = editId
                ? `${API_URL}/items/${editId}`
                : `${API_URL}/items`;

            const response = await fetch(url, {
                method: editId ? "PUT" : "POST",
                headers: {
                    "Authorization": `Bearer ${token}`
                },
                body: formData
            });

            const data = await response.json();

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

            message.textContent = editId
                ? "Report updated successfully!"
                : "Report submitted successfully!";

            message.style.color = "green";

            setTimeout(() => {
                window.location.href = "dashboard.html";
            }, 1200);

        } catch (error) {

            console.error("Report save error:", error);

            message.textContent = error.message;
            message.style.color = "red";

        } finally {

            submitButton.disabled = false;
            submitButton.textContent = editId
                ? "Update Report"
                : "Submit Report";
        }
    });
}

// ==========================================
// CONTACT REQUESTS - FINDYOURTHINGS
// ==========================================

// Send a contact request to an item owner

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

    const token = localStorage.getItem("access_token");

    try {
        const response = await fetch(`${API_URL}/contact-requests`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({
                item_id: itemId,
                message: message.trim()
            })
        });

        const data = await response.json();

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

async function loadContactRequests(token) {

    try {
        const [sentResponse, receivedResponse] = await Promise.all([

            fetch(`${API_URL}/contact-requests/sent`, {
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            }),

            fetch(`${API_URL}/contact-requests/received`, {
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            })

        ]);

        if (!sentResponse.ok || !receivedResponse.ok) {
            throw new Error("Unable to load contact requests.");
        }

        const sentRequests = await sentResponse.json();
        const receivedRequests = await receivedResponse.json();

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

    const container = document.getElementById("sentRequestsContainer");
    const emptyMessage = document.getElementById("sentRequestsEmpty");

    if (!container) return;

    container.innerHTML = "";

    emptyMessage.hidden = requests.length !== 0;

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

        card.append(heading, owner, message, status);

        const statusText = request.status.toLowerCase();

        if (statusText === "pending") {
            status.style.color = "#b7791f";
        } else if (statusText === "accepted") {
            status.style.color = "green";
        } else {
            status.style.color = "red";
        }

        // Show approved contact details only when accepted.
        if (
            request.status === "Accepted" &&
            request.shared_contact
        ) {

            const contactHeading = document.createElement("h4");
            contactHeading.textContent = "Owner's Shared Contact Details";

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

    const container = document.getElementById("receivedRequestsContainer");
    const emptyMessage = document.getElementById("receivedRequestsEmpty");

    if (!container) return;

    container.innerHTML = "";

    emptyMessage.hidden = requests.length !== 0;

    requests.forEach(request => {

        const card = document.createElement("article");
        card.className = "item-card";

        const heading = document.createElement("h3");
        heading.textContent = request.item_name;

        const requester = document.createElement("p");
        requester.textContent = `Requested by: ${request.requester_name}`;

        const message = document.createElement("p");
        message.textContent = `Message: ${request.message}`;

        const status = document.createElement("p");
        status.textContent = `Status: ${request.status}`;

        card.append(heading, requester, message, status);

        if (request.status === "Pending") {

            const emailLabel = document.createElement("label");
            const emailCheckbox = document.createElement("input");

            emailCheckbox.type = "checkbox";
            emailCheckbox.checked = false;

            emailLabel.append(
                emailCheckbox,
                document.createTextNode(" Share my email address")
            );

            const phoneLabel = document.createElement("label");
            const phoneCheckbox = document.createElement("input");

            phoneCheckbox.type = "checkbox";
            phoneCheckbox.checked = false;

            phoneLabel.append(
                phoneCheckbox,
                document.createTextNode(" Share my phone number")
            );

            card.append(emailLabel, phoneLabel);

            const acceptButton = document.createElement("button");
            acceptButton.textContent = "Accept";
            acceptButton.className = "manage-button";

            acceptButton.addEventListener("click", () => {

                respondToContactRequest(
                    request.id,
                    "Accepted",
                    emailCheckbox.checked,
                    phoneCheckbox.checked
                );

            });

            const declineButton = document.createElement("button");
            declineButton.textContent = "Decline";
            declineButton.className = "manage-button delete-button";

            declineButton.addEventListener("click", () => {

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
    if (!currentUser.phone_number) {
        alert(
            "Please add your phone number in the My Profile section before accepting this request."
        );
        return;
    }

    const confirmed = confirm(
        "You are about to share your phone number with the student who sent this request. Do you want to continue?"
    );

    if (!confirmed) {
        return;
    }
}

    if (status === "Declined") {

        const confirmed = confirm(
            "Are you sure you want to decline this request?"
        );

        if (!confirmed) return;
    }

    const token = localStorage.getItem("access_token");

    try {

        const response = await fetch(
            `${API_URL}/contact-requests/${requestId}/respond`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    status: status,
                    share_email: status === "Accepted" && shareEmail,
                    share_phone: status === "Accepted" && sharePhone
                })
            }
        );

        const data = await response.json();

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
