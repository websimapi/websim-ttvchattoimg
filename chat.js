import { MAX_MESSAGES, MAX_USER_HISTORY } from './config.js';
import * as websim from '/websim.js';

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

  client.on('message', (channel, tags, message, self) => {
    // Don't display messages from self (though we aren't sending any yet)
    if (self) return;
    // Use tags['display-name'] or fallback to tags.username
    const username = tags['username'] || 'anonymous'; // Use login username as key
    const displayName = tags['display-name'] || username;

    // Check for !img command
    if (message.toLowerCase().startsWith('!img ')) {
      const prompt = message.substring(5).trim();
      if (prompt) {
        generateAndDisplayImage(username, displayName, prompt, tags);
      } else {
        // Handle empty prompt case if desired, maybe send a notice back?
        addChatMessage(username, displayName, message, tags); // Treat as normal message if prompt is empty
      }
    } else {
      addChatMessage(username, displayName, message, tags);
    }
  });

  client.on('notice', (channel, msgid, message) => {
    // Display notices like 'subs_on', 'emote_only_on' etc.
    const noticeDiv = document.createElement('div');
    noticeDiv.className = 'chat-notice'; // Add a class for styling notices
    noticeDiv.textContent = `[${channel.substring(1)}] ${message}`;

    const isScrolledToBottom = chatBox.scrollHeight - chatBox.clientHeight <= chatBox.scrollTop + 50;
    chatBox.appendChild(noticeDiv);
    if (isScrolledToBottom) {
        chatBox.scrollTop = chatBox.scrollHeight;
    }
    // Limit messages (including notices)
    while (chatBox.children.length > MAX_MESSAGES) {
        chatBox.removeChild(chatBox.firstChild);
    }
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

  // Add to chat box and scroll to bottom if user is near the bottom
  const isScrolledToBottom = chatBox.scrollHeight - chatBox.clientHeight <= chatBox.scrollTop + 50; // 50px tolerance

  chatBox.appendChild(messageDiv);

  if (isScrolledToBottom) {
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  // Store message in user history
  if (!userHistories[username]) {
    userHistories[username] = [];
  }
  userHistories[username].push({ timestamp, message });
  // Limit history size per user
  if (userHistories[username].length > MAX_USER_HISTORY) {
    userHistories[username].shift(); // Remove oldest message
  }

  // Limit total messages in chatbox
  while (chatBox.children.length > MAX_MESSAGES) {
    chatBox.removeChild(chatBox.firstChild);
  }
}

// ---- Image Generation ----

async function generateAndDisplayImage(username, displayName, prompt, tags) {
  // Add a placeholder message
  const placeholderId = `generating-${Date.now()}-${Math.random().toString(16).substring(2)}`;
  addPlaceholderMessage(username, displayName, `Generating image for prompt: "${prompt}"...`, tags, placeholderId);

  try {
    console.log(`Generating image with prompt: ${prompt}`);
    const result = await websim.imageGen({
      prompt: prompt,
      aspect_ratio: "1:1", // Defaulting to square, can be configured
    });

    if (result && result.url) {
      console.log(`Image generated: ${result.url}`);
      // Remove placeholder and add the actual image message
      removePlaceholderMessage(placeholderId);
      addImageMessage(username, displayName, result.url, prompt, tags);
    } else {
      throw new Error("Image generation failed or returned no URL.");
    }
  } catch (error) {
    console.error('Image generation error:', error);
    // Remove placeholder and add error message
    removePlaceholderMessage(placeholderId);
    addErrorMessage(username, displayName, `Failed to generate image for "${prompt}". Reason: ${error.message || error}`, tags);
  }
}

function addPlaceholderMessage(username, displayName, message, tags, id) {
  const messageDiv = document.createElement('div');
  messageDiv.className = 'chat-message chat-placeholder';
  messageDiv.id = id; // Assign ID for later removal

  // Timestamp
  const timestampSpan = document.createElement('span');
  timestampSpan.className = 'timestamp';
  timestampSpan.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  messageDiv.appendChild(timestampSpan);

  // Username
  const usernameSpan = document.createElement('span');
  usernameSpan.className = 'username';
  usernameSpan.textContent = displayName;
  usernameSpan.dataset.username = username;
  if (tags.color) {
    usernameSpan.style.color = tags.color;
  }
  messageDiv.appendChild(usernameSpan);

  // Placeholder Text
  const messageText = document.createElement('span');
  messageText.className = 'message-text placeholder-text';
  messageText.textContent = `: ${message}`;
  messageDiv.appendChild(messageText);

  appendAndScroll(messageDiv);
}

function addErrorMessage(username, displayName, message, tags) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'chat-message chat-error-message';

    // Timestamp
    const timestampSpan = document.createElement('span');
    timestampSpan.className = 'timestamp';
    timestampSpan.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    messageDiv.appendChild(timestampSpan);

    // Username (optional for error, but consistent)
    const usernameSpan = document.createElement('span');
    usernameSpan.className = 'username';
    usernameSpan.textContent = displayName;
    usernameSpan.dataset.username = username;
    if (tags.color) {
        usernameSpan.style.color = tags.color;
    }
    messageDiv.appendChild(usernameSpan);

    // Error Text
    const messageText = document.createElement('span');
    messageText.className = 'message-text error-text';
    messageText.textContent = `: ${message}`;
    messageDiv.appendChild(messageText);

    appendAndScroll(messageDiv);
}


function removePlaceholderMessage(id) {
  const placeholder = document.getElementById(id);
  if (placeholder) {
    chatBox.removeChild(placeholder);
  }
}

function addImageMessage(username, displayName, imageUrl, prompt, tags) {
  const messageDiv = document.createElement('div');
  messageDiv.className = 'chat-message chat-image-message';

  // Timestamp
  const timestampSpan = document.createElement('span');
  timestampSpan.className = 'timestamp';
  timestampSpan.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  messageDiv.appendChild(timestampSpan);

  // Username
  const usernameSpan = document.createElement('span');
  usernameSpan.className = 'username';
  usernameSpan.textContent = displayName;
  usernameSpan.dataset.username = username;
  if (tags.color) {
    usernameSpan.style.color = tags.color;
  }
  messageDiv.appendChild(usernameSpan);

  // Image container
  const imageContainer = document.createElement('div');
  imageContainer.className = 'image-container';

  // Prompt text (optional, as tooltip or below image)
  const promptText = document.createElement('span');
  promptText.className = 'prompt-text';
  promptText.textContent = `: Image for "${prompt}"`;
  imageContainer.appendChild(promptText);

  // Image
  const imgElement = document.createElement('img');
  imgElement.src = imageUrl;
  imgElement.alt = `Generated image for prompt: ${prompt}`;
  imgElement.className = 'generated-image';
  imgElement.onload = () => {
    // Scroll again after image loads to ensure it's visible
     scrollToBottomIfNear();
  };
  imageContainer.appendChild(imgElement);

  messageDiv.appendChild(imageContainer);

  appendAndScroll(messageDiv);
}

// Helper function to append element and manage scrolling/limits
function appendAndScroll(element) {
  const isScrolledToBottom = chatBox.scrollHeight - chatBox.clientHeight <= chatBox.scrollTop + 50;

  chatBox.appendChild(element);

  if (isScrolledToBottom) {
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  // Limit total messages in chatbox
  while (chatBox.children.length > MAX_MESSAGES) {
    chatBox.removeChild(chatBox.firstChild);
  }
}

// Helper to scroll if user is near the bottom
function scrollToBottomIfNear() {
    const isScrolledToBottom = chatBox.scrollHeight - chatBox.clientHeight <= chatBox.scrollTop + 50; // 50px tolerance
    if (isScrolledToBottom) {
        chatBox.scrollTop = chatBox.scrollHeight;
    }
}


// ---- End Image Generation ----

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