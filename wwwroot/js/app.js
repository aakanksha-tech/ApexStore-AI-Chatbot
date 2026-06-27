document.addEventListener("DOMContentLoaded", () => {
    // Select widget components
    const chatFab = document.getElementById("chat-fab");
    const chatContainerWidget = document.getElementById("chat-container-widget");
    const notificationDot = document.querySelector(".notification-dot");
    const iconOpen = document.querySelector(".chat-icon-open");
    const iconClose = document.querySelector(".chat-icon-close");

    // Select standard form components
    const chatForm = document.getElementById("chat-form");
    const userInput = document.getElementById("user-input");
    const chatMessages = document.getElementById("chat-messages");
    const clearChatBtn = document.getElementById("clear-chat");
    const chipsContainer = document.getElementById("chips-container");
    const sendButton = document.getElementById("send-button");

    // Chat widget toggle state
    let isWidgetOpen = false;

    // Toggle Chat Widget open/close
    chatFab.addEventListener("click", () => {
        isWidgetOpen = !isWidgetOpen;

        if (isWidgetOpen) {
            // Open Widget
            chatContainerWidget.classList.add("active");
            chatFab.classList.add("active");
            iconOpen.classList.add("hidden");
            iconClose.classList.remove("hidden");
            
            // Hide notification dot
            if (notificationDot) {
                notificationDot.style.display = "none";
            }
            
            // Focus input field
            setTimeout(() => userInput.focus(), 150);
        } else {
            // Close Widget
            chatContainerWidget.classList.remove("active");
            chatFab.classList.remove("active");
            iconOpen.classList.remove("hidden");
            iconClose.classList.add("hidden");
        }
    });

    // Chat history in-memory state
    let chatHistory = [];

    // Initialize greeting in history
    const initialGreeting = "Hello! Welcome to **ApexStore** support. I am your AI assistant. How can I help you today?";
    
    // Add event listeners
    chatForm.addEventListener("submit", handleFormSubmit);
    clearChatBtn.addEventListener("click", clearChatConversation);

    // Make chips clickable
    document.querySelectorAll(".chip").forEach(chip => {
        chip.addEventListener("click", () => {
            const queryText = chip.getAttribute("data-query");
            if (queryText) {
                submitQuery(queryText);
            }
        });
    });

    // Handle Form Submit
    function handleFormSubmit(e) {
        e.preventDefault();
        const text = userInput.value.trim();
        if (!text) return;

        userInput.value = "";
        submitQuery(text);
    }

    // Submit Query to Backend API
    async function submitQuery(text) {
        // 1. Hide Suggestion Chips on first interaction
        if (chipsContainer) {
            chipsContainer.style.display = "none";
        }

        // 2. Render User Message on Screen
        renderMessage("user", text);

        // 3. Add to In-Memory History
        chatHistory.push({ role: "user", content: text });

        // 4. Show Typing Indicator
        showTypingIndicator();

        // Disable input during request
        userInput.disabled = true;
        sendButton.disabled = true;

        try {
            // 5. Send History to our Minimal API endpoint
            const response = await fetch("/api/chat", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ messages: chatHistory })
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const data = await response.json();
            
            // Remove Typing Indicator
            removeTypingIndicator();

            if (data.success) {
                // Render Bot Reply
                renderMessage("bot", data.reply);
                // Add Bot Reply to History
                chatHistory.push({ role: "assistant", content: data.reply });
            } else {
                // Render Error / Config Reply from Backend
                renderMessage("bot", data.reply);
            }
        } catch (error) {
            console.error("Error communicating with chatbot backend:", error);
            removeTypingIndicator();
            renderMessage("bot", "I'm having trouble connecting to the server. Please verify the .NET application is running and try again.");
        } finally {
            // Re-enable Input
            userInput.disabled = false;
            sendButton.disabled = false;
            userInput.focus();
        }
    }

    // Render Message in the DOM
    function renderMessage(sender, text) {
        const messageDiv = document.createElement("div");
        messageDiv.classList.add("message", `${sender}-message`, "slide-in");

        const contentDiv = document.createElement("div");
        contentDiv.classList.add("message-content");

        // Format Markdown for bot, plain text for user
        if (sender === "bot") {
            if (typeof marked !== "undefined" && typeof marked.parse === "function") {
                contentDiv.innerHTML = marked.parse(text);
            } else {
                contentDiv.textContent = text;
            }
        } else {
            contentDiv.textContent = text;
        }

        const timeDiv = document.createElement("div");
        timeDiv.classList.add("message-time");
        timeDiv.textContent = getCurrentTime();

        messageDiv.appendChild(contentDiv);
        messageDiv.appendChild(timeDiv);
        chatMessages.appendChild(messageDiv);

        // Scroll to Bottom
        scrollToBottom();
    }

    // Show Typing Indicator
    function showTypingIndicator() {
        const indicatorDiv = document.createElement("div");
        indicatorDiv.id = "typing-indicator-container";
        indicatorDiv.classList.add("message", "bot-message", "slide-in");

        const contentDiv = document.createElement("div");
        contentDiv.classList.add("message-content");
        
        const typingIndicator = document.createElement("div");
        typingIndicator.classList.add("typing-indicator");
        
        for (let i = 0; i < 3; i++) {
            const dot = document.createElement("span");
            dot.classList.add("typing-dot");
            typingIndicator.appendChild(dot);
        }

        contentDiv.appendChild(typingIndicator);
        indicatorDiv.appendChild(contentDiv);
        chatMessages.appendChild(indicatorDiv);
        scrollToBottom();
    }

    // Remove Typing Indicator
    function removeTypingIndicator() {
        const indicator = document.getElementById("typing-indicator-container");
        if (indicator) {
            indicator.remove();
        }
    }

    // Helper: Scroll Chat to Bottom
    function scrollToBottom() {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    // Helper: Get formatted current time
    function getCurrentTime() {
        const now = new Date();
        return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    // Clear Chat
    function clearChatConversation() {
        if (confirm("Are you sure you want to clear your chat history?")) {
            chatHistory = [];
            chatMessages.innerHTML = "";
            renderMessage("bot", initialGreeting);
            if (chipsContainer) {
                chipsContainer.style.display = "flex";
            }
        }
    }
});
