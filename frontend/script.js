
const API_URL = "http://127.0.0.1:8000";

// Navigate to login when reporting an item
function goToLogin() {
    window.location.href = "login.html";
}


// ---------------- REGISTER ----------------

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


// ---------------- LOGIN ----------------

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

                message.textContent = "Login successful!";
                message.style.color = "green";

                loginForm.reset();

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
