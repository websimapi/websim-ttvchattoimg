import { MAX_MESSAGES, MAX_USER_HISTORY } from './config.js';

// --- LLM/WebSim Capability Import ---
// Make sure websim is available in the environment
// (This comment assumes the environment provides `websim`)
const { imageGen } = websim; // Assuming websim is globally available or provided
// -------------------------------------

// Store the TMI client globally
let client = null;
// Store user message histories
const userHistories = {}; // { username: [{ timestamp: '...', message: '...' }, ...] }

// Initialize elements
const channelInput = document.getElementById('channel-input');
const connectButton = document.getElementById('connect-btn');
const connectButtonText = connectButton.querySelector('.btn-text');
const connectButtonLoader = connectButton.querySelector('.loader');
const chatBox = document.getElementById('chat-box');
const statusDiv = document.getElementById('status');
const historyModalOverlay = document.getElementById('history-modal-overlay');
const historyModalContent = document.getElementById('history-modal-content');
const historyModalTitle = document.getElementById('history-modal-title');
const historyModalBody = document.getElementById('history-modal-body');
const historyModalCloseBtn = document.getElementById('history-modal-close');
// --- NEW: Reference for the latest image display section ---
const latestImageDisplay = document.getElementById('latest-image-display');
// ---------------------------------------------------------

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
  // --- NEW: Reset latest image display on new connection ---
  latestImageDisplay.innerHTML = '<p>No image generated yet. Use !img <prompt> in chat.</p>';
  // -----------------------------------------------------
  Object.keys(userHistories).forEach(key => delete userHistories[key]); // Clear user histories

  // Disconnect previous client if exists
  if (client) {
    client.disconnect();
    client = null;
  }

  // Create new client using the globally available tmi object
  // Ensure tmi is available on the window object
  if (!window.tmi) {
    console.error("TMI.js library not loaded!");
    updateStatus('Error: TMI.js library failed to load.', 'error');
    setLoadingState(false);
    return;
  }

  client = new window.tmi.Client({ // Use window.tmi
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
      // Display a more user-friendly error if possible
      const errorMessage = typeof err === 'string' ? err : (err.message || 'Unknown connection error');
      updateStatus(`Failed to connect: ${errorMessage}`, 'error');
      setLoadingState(false);
      // Ensure button text is correct after failure
      connectButtonText.textContent = 'Connect';
      client = null; // Clear client on failure
    });

  // Setup event handlers
  client.on('connected', (address, port) => {
    console.log(`Connected to ${address}:${port}`);
    const connectedChannel = client.channels[0]?.substring(1) || channel; // Use actual channel if available
    updateStatus(`Connected to #${connectedChannel}'s chat`, 'connected');
    setLoadingState(false);
    connectButtonText.textContent = 'Disconnect';
    channelInput.value = connectedChannel; // Update input to reflect actual channel
  });

  client.on('disconnected', (reason) => {
    console.log(`Disconnected: ${reason || 'Unknown reason'}`);
    const currentStatus = statusDiv.textContent;
    // Avoid showing 'Disconnected' immediately after a connection failure message
    if (!currentStatus.startsWith('Failed to connect')) {
      if (reason && reason !== 'Connection closed.') {
        updateStatus(`Disconnected: ${reason}`, 'disconnected');
      } else {
        // Handles cases where disconnect is called manually or connection closes cleanly
        updateStatus('Disconnected from chat.', 'disconnected');
      }
    }

    // Reset state
    setLoadingState(false);
    connectButtonText.textContent = 'Connect';
    client = null; // Ensure client is cleared after disconnect events

  });

  // --- MODIFIED MESSAGE HANDLER ---
  client.on('message', async (channel, tags, message, self) => {
    // Don't process messages from self (though we aren't sending any yet)
    if (self) return;

    const username = tags['username'] || 'anonymous';
    const displayName = tags['display-name'] || username;

    if (message.startsWith('!img ')) {
      const prompt = message.substring(5).trim();

      if (prompt && imageGen) {
        addNoticeMessage(`Generating image for "${prompt}"...`, channel);
        try {
          const result = await imageGen({ prompt: prompt });
          addImageMessage(username, displayName, prompt, result.url, tags);
          // --- NEW: Update the latest image display ---
          updateLatestImage(result.url, prompt, displayName);
          // ---------------------------------------------
        } catch (error) {
          console.error('Image generation failed:', error);
          addNoticeMessage(`Failed to generate image for "${prompt}". Error: ${error.message || error}`, channel, 'error');
        }
      } else if (!prompt) {
        addNoticeMessage(`Usage: !img <your image prompt>`, channel, 'info');
      } else {
        addNoticeMessage(`Image generation feature not available.`, channel, 'error');
        console.warn('websim.imageGen function not found.');
      }
    } else {
      addChatMessage(username, displayName, message, tags);
    }
  });
  // --- END MODIFIED MESSAGE HANDLER ---


  client.on('notice', (channel, msgid, message) => {
    addNoticeMessage(message, channel, 'notice');
  });

  client.on('error', (error) => {
    console.error("TMI.js Error:", error);
    const errorMessage = typeof error === 'string' ? error : (error.message || 'Unknown TMI error');
    updateStatus(`Error: ${errorMessage}`, 'error');
    // Attempt to gracefully handle potential disconnects caused by errors
    if (client && client.readyState() !== 'OPEN') {
      // TMI might automatically try to reconnect, but if it errors and disconnects, update UI
      setLoadingState(false);
      connectButtonText.textContent = 'Connect';
      client = null;
    }
  });
}

function disconnectFromChat() {
  if (client) {
    updateStatus('Disconnecting...', 'info');
    // Add a slight delay before actual disconnect to allow status update to render
    setTimeout(() => {
      client.disconnect()
        .then(() => {
          // The 'disconnected' event handler will update the status and button
          console.log("Disconnect initiated successfully.");
        })
        .catch(err => {
          console.error('Error during disconnect:', err);
          updateStatus(`Error disconnecting: ${err.message || err}`, 'error');
          // Ensure state is reset even on error
          setLoadingState(false);
          connectButtonText.textContent = 'Connect'; // Assume disconnected
          client = null;
        });
    }, 100); // 100ms delay

  } else {
    updateStatus('Not connected.', 'info');
    setLoadingState(false);
    connectButtonText.textContent = 'Connect';
  }
}

// Generic function to add an element to the chat box and manage scrolling/limits
function appendToChatBox(element) {
  const isScrolledToBottom = chatBox.scrollHeight - chatBox.clientHeight <= chatBox.scrollTop + 50; // 50px tolerance
  chatBox.appendChild(element);
  if (isScrolledToBottom) {
    chatBox.scrollTop = chatBox.scrollHeight;
  }
  // Limit total elements in chatbox
  while (chatBox.children.length > MAX_MESSAGES) {
    chatBox.removeChild(chatBox.firstChild);
  }
}

// Function to add standard text messages
function addChatMessage(username, displayName, message, tags) {
  const messageDiv = document.createElement('div');
  messageDiv.className = 'chat-message';

  // Timestamp
  const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const timestampSpan = document.createElement('span');
  timestampSpan.className = 'timestamp';
  timestampSpan.textContent = timestamp;
  messageDiv.appendChild(timestampSpan);

  // Username
  const usernameSpan = document.createElement('span');
  usernameSpan.className = 'username';
  usernameSpan.textContent = displayName;
  usernameSpan.dataset.username = username; // Store the login username for history lookup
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

  appendToChatBox(messageDiv);

  // Store message in user history
  if (!userHistories[username]) {
    userHistories[username] = [];
  }
  userHistories[username].push({ timestamp, message });
  // Limit history size per user
  if (userHistories[username].length > MAX_USER_HISTORY) {
    userHistories[username].shift(); // Remove oldest message
  }
}

// Function for adding image messages to the main chat flow
function addImageMessage(username, displayName, prompt, imageUrl, tags) {
  const imageDiv = document.createElement('div');
  imageDiv.className = 'image-message'; // New class for styling

  // Timestamp
  const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const timestampSpan = document.createElement('span');
  timestampSpan.className = 'timestamp';
  timestampSpan.textContent = timestamp;
  imageDiv.appendChild(timestampSpan);

  // Username
  const usernameSpan = document.createElement('span');
  usernameSpan.className = 'username';
  usernameSpan.textContent = displayName;
  usernameSpan.dataset.username = username; // Store username for history lookup
  if (tags.color) {
    usernameSpan.style.color = tags.color;
  }
  imageDiv.appendChild(usernameSpan);

  // Image Indicator Text (e.g., " generated an image:")
  const indicatorText = document.createElement('span');
  indicatorText.className = 'image-indicator';
  indicatorText.textContent = ` generated an image for: `;
  imageDiv.appendChild(indicatorText);

  // Prompt Text (optional, could be a tooltip or below image)
  const promptSpan = document.createElement('span');
  promptSpan.className = 'image-prompt-text';
  promptSpan.textContent = `"${prompt}"`;
  imageDiv.appendChild(promptSpan);

  // Image Element
  const imgElement = document.createElement('img');
  imgElement.className = 'chat-image';
  imgElement.src = imageUrl;
  imgElement.alt = `AI generated image for prompt: ${prompt}`;
  imgElement.title = `Prompt: ${prompt}`; // Tooltip
  // Add loading/error handlers for the image
  imgElement.onload = () => {
    // Auto-scroll again if the image loading causes height change
    const isScrolledToBottom = chatBox.scrollHeight - chatBox.clientHeight <= chatBox.scrollTop + 50;
    if (isScrolledToBottom) chatBox.scrollTop = chatBox.scrollHeight;
  };
  imgElement.onerror = () => {
    imgElement.alt = 'Failed to load image.';
    // Optionally replace with a placeholder or error message
  };
  imageDiv.appendChild(imgElement);

  appendToChatBox(imageDiv);
  // Note: Image messages are not currently added to user history
}

// --- NEW FUNCTION to update the dedicated latest image section ---
function updateLatestImage(imageUrl, prompt, username) {
  latestImageDisplay.innerHTML = ''; // Clear previous content (placeholder or old image)

  const imgElement = document.createElement('img');
  imgElement.src = imageUrl;
  imgElement.alt = `Latest generated image by ${username}: ${prompt}`;
  imgElement.title = `"${prompt}" by ${username}`;

  imgElement.onerror = () => {
    imgElement.alt = 'Failed to load latest image.';
    latestImageDisplay.innerHTML = '<p>Error loading the latest image.</p>';
  };

  latestImageDisplay.appendChild(imgElement);
}
// --- END NEW FUNCTION ---

// Function for notices/feedback
function addNoticeMessage(message, channel = null, type = 'notice') {
  const noticeDiv = document.createElement('div');
  noticeDiv.className = `chat-notice ${type}`; // Add type class for potential styling (e.g., 'error', 'info')
  noticeDiv.textContent = channel ? `[${channel.substring(1)}] ${message}` : message;
  appendToChatBox(noticeDiv);
}

// Handle click on usernames in chat
chatBox.addEventListener('click', (e) => {
  if (e.target.classList.contains('username')) {
    const username = e.target.dataset.username;
    const displayName = e.target.textContent;
    showUserHistory(username, displayName);
  }
});

// Show user history modal
function showUserHistory(username, displayName) {
  const history = userHistories[username];
  historyModalTitle.textContent = `Chat History for ${displayName}`;
  historyModalBody.innerHTML = ''; // Clear previous content

  if (history && history.length > 0) {
    history.forEach(msg => {
      const msgDiv = document.createElement('div');
      msgDiv.className = 'history-message';

      const timestampSpan = document.createElement('span');
      timestampSpan.className = 'timestamp';
      timestampSpan.textContent = msg.timestamp;
      msgDiv.appendChild(timestampSpan);

      const messageSpan = document.createElement('span');
      messageSpan.className = 'message-text';
      messageSpan.textContent = `: ${msg.message}`; // Match chat format
      msgDiv.appendChild(messageSpan);

      historyModalBody.appendChild(msgDiv);
    });
  } else {
    historyModalBody.textContent = 'No message history found for this user in the current session.';
  }

  historyModalOverlay.classList.add('visible');
}

// Hide user history modal
function hideUserHistory() {
  historyModalOverlay.classList.remove('visible');
}

// Event listener for closing the modal
historyModalCloseBtn.addEventListener('click', hideUserHistory);
historyModalOverlay.addEventListener('click', (e) => {
  // Close if clicking the overlay itself, not the content inside
  if (e.target === historyModalOverlay) {
    hideUserHistory();
  }
});

// Handle Enter key in input
channelInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter' && !connectButton.disabled) {
    connectButton.click();
  }
});

// Initial status
updateStatus('Enter a channel and click Connect.', 'info');
// --- NEW: Initial state for latest image display already set in HTML ---
// latestImageDisplay.innerHTML = '<p>No image generated yet. Use !img <prompt> in chat.</p>';