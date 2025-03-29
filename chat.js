import tmi from 'tmi.js';
import { MAX_MESSAGES } from 'config';

// Store the TMI client globally
let client = null;

// Initialize elements
const channelInput = document.getElementById('channel-input');
const connectButton = document.getElementById('connect-btn');
const connectButtonText = connectButton.querySelector('.btn-text');
const connectButtonLoader = connectButton.querySelector('.loader');
const chatBox = document.getElementById('chat-box');
const statusDiv = document.getElementById('status');

// Handle connect/disconnect
connectButton.addEventListener('click', () => {
  if (client && client.readyState() === 'OPEN') {
    disconnectFromChat();
  } else {
    connectToChat();
  }
});

function setLoadingState(isLoading) {
  channelInput.disabled = isLoading;
  connectButton.disabled = isLoading;
  if (isLoading) {
    connectButtonText.textContent = 'Connecting...';
    connectButtonLoader.style.display = 'inline-block';
  } else {
    connectButtonText.textContent = client && client.readyState() === 'OPEN' ? 'Disconnect' : 'Connect';
    connectButtonLoader.style.display = 'none';
  }
}

function updateStatus(message, type = 'info') {
    statusDiv.textContent = message;
    statusDiv.className = `status ${type}`; // type can be 'info', 'connected', 'disconnected', 'error'
}

function connectToChat() {
  const channel = channelInput.value.toLowerCase().trim();

  if (!channel) {
    updateStatus('Please enter a channel name.', 'error');
    return;
  }

  setLoadingState(true);
  updateStatus(`Connecting to #${channel}...`, 'info');
  chatBox.innerHTML = ''; // Clear chat on new connection

  // Disconnect previous client if exists
  if (client) {
    client.disconnect();
    client = null;
  }

  // Create new client using the imported tmi library
  client = new tmi.Client({
    options: { debug: false }, // Reduce console spam
    connection: {
      secure: true,
      reconnect: true
    },
    channels: [channel]
  });

  // Handle connection
  client.connect()
    .then(() => {
        // Success is handled by 'connected' event
    })
    .catch((err) => {
        console.error('Connection error:', err);
        updateStatus(`Failed to connect: ${err}`, 'error');
        setLoadingState(false);
        // Ensure button text is correct after failure
        connectButtonText.textContent = 'Connect';
    });

  // Setup event handlers
  client.on('connected', (address, port) => {
    console.log(`Connected to ${address}:${port}`);
    updateStatus(`Connected to #${client.channels[0].substring(1)}'s chat`, 'connected');
    setLoadingState(false);
    connectButtonText.textContent = 'Disconnect';
    channelInput.value = client.channels[0].substring(1); // Update input to reflect actual channel
  });

  client.on('disconnected', (reason) => {
    console.log(`Disconnected: ${reason || 'Unknown reason'}`);
    // Only show disconnected status if it wasn't an intentional disconnect or connection failure
    if (reason && reason !== 'Connection closed.') {
       updateStatus(`Disconnected: ${reason}`, 'disconnected');
    } else if (!reason && client) {
        // Handles cases where disconnect is called manually
        updateStatus('Disconnected from chat.', 'disconnected');
    }
    // Reset state if client still exists (means it wasn't a failed connection attempt)
    if(client) {
        setLoadingState(false);
        connectButtonText.textContent = 'Connect';
        client = null; // Ensure client is cleared after disconnect events
    }
  });

  client.on('message', (channel, tags, message, self) => {
    // Don't display messages from self (though we aren't sending any yet)
    if (self) return;
    addChatMessage(tags['display-name'], message, tags);
  });

  client.on('notice', (channel, msgid, message) => {
    // Display notices like 'subs_on', 'emote_only_on' etc.
    const noticeDiv = document.createElement('div');
    noticeDiv.className = 'chat-notice';
    noticeDiv.textContent = `[${channel.substring(1)}] ${message}`;
    chatBox.appendChild(noticeDiv);
    chatBox.scrollTop = chatBox.scrollHeight;
  });

  client.on('error', (error) => {
      console.error("TMI.js Error:", error);
      updateStatus(`Error: ${error.message || error}`, 'error');
      // Attempt to gracefully handle potential disconnects caused by errors
      if (client && client.readyState() !== 'OPEN') {
           disconnectFromChat(); // This might trigger the disconnected event handler
      } else {
          // If still connected, maybe just show error and don't disconnect?
          // Depending on the error, might need more specific handling.
      }
  });
}

function disconnectFromChat() {
  if (client) {
    updateStatus('Disconnecting...', 'info');
    client.disconnect()
      .then(() => {
        updateStatus('Disconnected.', 'disconnected');
        setLoadingState(false); // Ensure state is reset
        connectButtonText.textContent = 'Connect';
        client = null;
      })
      .catch(err => {
        console.error('Error during disconnect:', err);
        updateStatus(`Error disconnecting: ${err}`, 'error');
        setLoadingState(false); // Ensure state is reset even on error
        connectButtonText.textContent = 'Connect'; // Assume disconnected
        client = null;
      });
  } else {
      updateStatus('Not connected.', 'info');
      setLoadingState(false);
      connectButtonText.textContent = 'Connect';
  }
}

function addChatMessage(username, message, tags) {
  const messageDiv = document.createElement('div');
  messageDiv.className = 'chat-message';

  // Timestamp
  const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const timestampSpan = document.createElement('span');
  timestampSpan.className = 'timestamp';
  timestampSpan.textContent = timestamp;
  messageDiv.appendChild(timestampSpan);

  // Username
  const usernameSpan = document.createElement('span');
  usernameSpan.className = 'username';
  usernameSpan.textContent = username;
  // Use user's chosen color if available
  if (tags.color) {
    usernameSpan.style.color = tags.color;
  }
  messageDiv.appendChild(usernameSpan);

  // Message Text - Basic HTML entity escaping
  const messageText = document.createElement('span');
  messageText.className = 'message-text';
  messageText.textContent = `: ${message}`; // Keep simple for now
  messageDiv.appendChild(messageText);

  // Add to chat box and scroll to bottom if user is near the bottom
  const isScrolledToBottom = chatBox.scrollHeight - chatBox.clientHeight <= chatBox.scrollTop + 50; // 50px tolerance

  chatBox.appendChild(messageDiv);

  if (isScrolledToBottom) {
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  // Limit messages
  while (chatBox.children.length > MAX_MESSAGES) {
    chatBox.removeChild(chatBox.firstChild);
  }
}

// Handle Enter key in input
channelInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter' && !connectButton.disabled) {
    connectButton.click();
  }
});

// Initial status
updateStatus('Enter a channel and click Connect.', 'info');