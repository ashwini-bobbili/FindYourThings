
// Select the buttons from HTML
const buttons = document.querySelectorAll("button");

// Add click functionality
buttons[0].addEventListener("click", function() {
    alert("You clicked Report Lost Item!");
});

buttons[1].addEventListener("click", function() {
    alert("You clicked Report Found Item!");
});
