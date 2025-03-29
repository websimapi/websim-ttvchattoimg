import { MAX_MESSAGES } from './config.js';

// DOM Elements
const channelInput = document.getElementById('channel-input');
const connectButton = document.getElementById('connect-btn');
const connectButtonText = connectButton.querySelector('.btn-text');
const chatBox = document.getElementById('chat-box');
const statusDiv = document.getElementById('status');

// State
let client = null;
let isConnecting = false;

// --- Core Functions ---

function updateStatus(message, type = 'info') {
    statusDiv.textContent = message;
    statusDiv.className = `status ${type}`; // type: 'info', 'connected', 'disconnected', 'error'
}

function updateButtonState() {
    const isConnected = client && client.readyState() === 'OPEN';
    connectButton.disabled = isConnecting;
    channelInput.disabled = isConnecting || isConnected; // Disable input when connected too

    if (isConnecting) {
        connectButtonText.textContent = 'Connecting...'; // Keep text for context
        connectButton.classList.add('loading');
    } else {
        connectButtonText.textContent = isConnected ? 'Disconnect' : 'Connect';
        connectButton.classList.remove('loading');
    }
}

function connectToChat() {
    const channel = channelInput.value.trim().toLowerCase();

    if (!channel) {
        return updateStatus('Please enter a channel name.', 'error');
    }
    if (!window.tmi) {
        console.error("TMI.js library not loaded!");
        return updateStatus('Error: TMI.js library failed to load.', 'error');
    }
    if (isConnecting || (client && client.readyState() === 'OPEN')) {
        return; // Avoid multiple connections or connecting while connecting
    }

    isConnecting = true;
    updateButtonState();
    updateStatus(`Connecting to #${channel}...`, 'info');
    chatBox.innerHTML = ''; // Clear chat on new connection

    // Disconnect previous client instance silently if exists
    if (client) {
        client.disconnect().catch(err => console.warn("Error disconnecting previous client:", err));
        client = null;
    }

    client = new window.tmi.Client({
        options: { debug: false },
        connection: { secure: true, reconnect: true },
        channels: [channel]
    });

    setupEventHandlers();

    client.connect()
        .catch((err) => {
            console.error('Connection error:', err);
            const errorMessage = typeof err === 'string' ? err : (err.message || 'Unknown connection error');
            updateStatus(`Failed to connect: ${errorMessage}`, 'error');
            isConnecting = false;
            client = null; // Ensure client is null on failure
            updateButtonState();
        });
}

function disconnectFromChat() {
    if (client && !isConnecting) {
        updateStatus('Disconnecting...', 'info');
        client.disconnect()
            .then(() => {
                // Status updated via 'disconnected' event
                console.log("Disconnect successful.");
            })
            .catch(err => {
                console.error('Error during disconnect:', err);
                updateStatus(`Error disconnecting: ${err.message || err}`, 'error');
                // Force UI update even if disconnect fails somehow
                client = null;
                isConnecting = false;
                updateButtonState();
                updateStatus('Disconnected (error during disconnect).', 'disconnected');
            });
    } else if (!client) {
        updateStatus('Not connected.', 'info');
    }
}

function setupEventHandlers() {
    client.on('connected', (address, port) => {
        console.log(`Connected to ${address}:${port}`);
        const connectedChannel = client.channels[0]?.substring(1); // Get actual channel name
        isConnecting = false;
        updateStatus(`Connected to #${connectedChannel}'s chat`, 'connected');
        if (connectedChannel) channelInput.value = connectedChannel; // Update input field
        updateButtonState();
    });

    client.on('disconnected', (reason) => {
        console.log(`Disconnected: ${reason || 'Unknown reason'}`);
        const wasConnected = !isConnecting && client; // Check if we were actually connected
        isConnecting = false;
        client = null; // Clear client reference
        updateButtonState();

        // Only show disconnect message if it wasn't due to a connection failure
        // or if a reason other than clean close is given
        if (wasConnected) {
             if (reason && reason !== 'Connection closed.') {
                 updateStatus(`Disconnected: ${reason}`, 'disconnected');
             } else {
                 updateStatus('Disconnected from chat.', 'disconnected');
             }
        } else if (!statusDiv.textContent.startsWith('Failed to connect')) {
             // If connection never fully established, reset to default message
             updateStatus('Enter a Twitch channel and click Connect.', 'info');
        }
    });

    client.on('message', (channel, tags, message, self) => {
        if (self) return;
        addChatMessage(tags['display-name'] || tags.username, message, tags);
    });

    client.on('notice', (channel, msgid, message) => {
        addSystemMessage(`[${channel.substring(1)}] ${message}`, 'chat-notice');
    });

    client.on('error', (error) => {
        console.error("TMI.js Error:", error);
        const errorMessage = typeof error === 'string' ? error : (error.message || 'Unknown TMI error');
        updateStatus(`Error: ${errorMessage}`, 'error');
        // TMI might try to reconnect, but update UI if it seems disconnected
        if (client && client.readyState() !== 'OPEN' && client.readyState() !== 'CONNECTING') {
            isConnecting = false;
            client = null; // Assume disconnect on critical error
            updateButtonState();
        }
    });
}

// --- Chat Display ---

function addMessageToDOM(element) {
    const isScrolledToBottom = chatBox.scrollHeight - chatBox.clientHeight <= chatBox.scrollTop + 50; // 50px tolerance
    chatBox.appendChild(element);

    if (isScrolledToBottom) {
        chatBox.scrollTop = chatBox.scrollHeight;
    }

    while (chatBox.children.length > MAX_MESSAGES) {
        chatBox.removeChild(chatBox.firstChild);
    }
}

function addChatMessage(username, message, tags) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'chat-message';

    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Basic HTML escaping (replace with a more robust solution if needed)
    const escapedUsername = username.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const escapedMessage = message.replace(/</g, "&lt;").replace(/>/g, "&gt;");

    // Timestamp
    const timestampSpan = `<span class="timestamp">${timestamp}</span>`;

    // Username with color
    const userColor = tags.color || 'var(--twitch-purple-light)'; // Fallback color
    const usernameSpan = `<span class="username" style="color: ${userColor}">${escapedUsername}</span>`;

    // Message Text
    const messageSpan = `<span class="message-text">: ${escapedMessage}</span>`; // Add colon separator

    messageDiv.innerHTML = timestampSpan + usernameSpan + messageSpan;
    addMessageToDOM(messageDiv);
}

function addSystemMessage(message, className = 'chat-notice') {
    const noticeDiv = document.createElement('div');
    noticeDiv.className = className;
    // Basic escaping
    noticeDiv.textContent = message.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    addMessageToDOM(noticeDiv);
}

// --- Event Listeners ---

connectButton.addEventListener('click', () => {
    if (client && client.readyState() === 'OPEN') {
        disconnectFromChat();
    } else if (!isConnecting) {
        connectToChat();
    }
});

channelInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !connectButton.disabled) {
        connectButton.click();
    }
});

// --- Initial State ---
updateStatus('Enter a Twitch channel and click Connect.', 'info');
updateButtonState(); // Initialize button state