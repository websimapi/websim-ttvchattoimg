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

  // Create new client using the globally available tmi object
  // Ensure the global tmi object exists
  if (typeof tmi === 'undefined') {
      updateStatus('Error: tmi.js library not loaded.', 'error');
      setLoadingState(false);
      console.error('tmi.js not found. Make sure it is included correctly.');
      return;
  }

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
        client = null; // Clear client on connection failure
    });

  // Setup event handlers
  client.on('connected', (address, port) => {
    console.log(`Connected to ${address}:${port}`);
    // Use the actual channel name from the client object for consistency
    const connectedChannel = client.channels[0]?.substring(1) || channel;
    updateStatus(`Connected to #${connectedChannel}'s chat`, 'connected');
    setLoadingState(false);
    connectButtonText.textContent = 'Disconnect';
    channelInput.value = connectedChannel; // Update input to reflect actual channel joined
  });

  client.on('disconnected', (reason) => {
    console.log(`Disconnected: ${reason || 'Unknown reason'}`);
    // Only show disconnected status if it wasn't an intentional disconnect or connection failure
    if (reason && reason !== 'Connection closed.') {
       updateStatus(`Disconnected: ${reason}`, 'disconnected');
    } else if (!reason && client) {
        // Handles cases where disconnect is called manually
        updateStatus('Disconnected from chat.', 'disconnected');
    } else if (!client) {
        // Handles cases where connection failed initially
        // Status already set by connect().catch()
    }
    // Reset state if client still exists (means it wasn't a failed connection attempt)
    // Or if it failed and client is null
    setLoadingState(false);
    connectButtonText.textContent = 'Connect';
    client = null; // Ensure client is cleared after disconnect events
  });

  client.on('message', (channel, tags, message, self) => {
    // Don't display messages from self (though we aren't sending any yet)
    if (self) return;
    addChatMessage(tags['display-name'], message, tags);
  });

  client.on('notice', (channel, msgid, message) => {
    // Display notices like 'subs_on', 'emote_only_on' etc.
    const noticeDiv = document.createElement('div');
    noticeDiv.className = 'chat-notice'; // Add a class for styling notices
    noticeDiv.style.fontStyle = 'italic'; // Basic styling for notices
    noticeDiv.style.color = '#aaa';
    noticeDiv.textContent = `[${channel.substring(1)}] ${message}`;
    addSystemMessage(noticeDiv);
  });

   client.on('clearchat', (channel) => {
        const clearDiv = document.createElement('div');
        clearDiv.className = 'chat-notice';
        clearDiv.style.fontStyle = 'italic';
        clearDiv.style.color = '#aaa';
        clearDiv.textContent = `[${channel.substring(1)}] Chat was cleared by a moderator.`;
        addSystemMessage(clearDiv);
        // Optional: clear the actual chat visually too
        // chatBox.innerHTML = '';
        // chatBox.appendChild(clearDiv);
    });

    client.on('timeout', (channel, username, reason, duration, tags) => {
        const timeoutDiv = document.createElement('div');
        timeoutDiv.className = 'chat-notice';
        timeoutDiv.style.fontStyle = 'italic';
        timeoutDiv.style.color = '#aaa';
        timeoutDiv.textContent = `[${channel.substring(1)}] ${username} has been timed out for ${duration}s. ${reason ? `(${reason})` : ''}`;
        addSystemMessage(timeoutDiv);
    });

     client.on('ban', (channel, username, reason, tags) => {
        const banDiv = document.createElement('div');
        banDiv.className = 'chat-notice';
        banDiv.style.fontStyle = 'italic';
        banDiv.style.color = '#aaa';
        banDiv.textContent = `[${channel.substring(1)}] ${username} has been banned. ${reason ? `(${reason})` : ''}`;
        addSystemMessage(banDiv);
    });

     client.on('messagedeleted', (channel, username, deletedMessage, tags) => {
        const deletedDiv = document.createElement('div');
        deletedDiv.className = 'chat-notice';
        deletedDiv.style.fontStyle = 'italic';
        deletedDiv.style.color = '#aaa';
        deletedDiv.textContent = `[${channel.substring(1)}] ${username}'s message was deleted.`;
        // Optional: Find and visually strike-through or remove the message? Complex.
        // For now, just add a notice.
        addSystemMessage(deletedDiv);
     });


  client.on('error', (error) => {
      console.error("TMI.js Error:", error);
      // Use a more user-friendly error message if possible
      let errorMessage = `Error: ${error.message || String(error)}`;
      if (String(error).includes('Login authentication failed')) {
          errorMessage = 'Error: Login authentication failed. Please check channel name or Twitch connection.';
      } else if (String(error).includes('Invalid NICK')) {
           errorMessage = 'Error: Invalid nickname format (should usually be justinfan#####). Check tmi.js setup.';
      }
      updateStatus(errorMessage, 'error');
      // Attempt to gracefully handle potential disconnects caused by errors
      if (client && client.readyState() !== 'OPEN') {
           disconnectFromChat(false); // Don't show 'Disconnecting...' message
      }
  });
}

// Added optional flag to suppress 'Disconnecting...' message
function disconnectFromChat(showDisconnectingMessage = true) {
  if (client) {
    if (showDisconnectingMessage) {
        updateStatus('Disconnecting...', 'info');
    }
    client.disconnect()
      .then(() => {
        // The 'disconnected' event handler will update status and state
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

// Helper function to add any system message (notice, clear, etc.)
function addSystemMessage(element) {
  const isScrolledToBottom = chatBox.scrollHeight - chatBox.clientHeight <= chatBox.scrollTop + 50; // 50px tolerance

  chatBox.appendChild(element);

  if (isScrolledToBottom) {
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  // Limit total lines (messages + notices)
  while (chatBox.children.length > MAX_MESSAGES) {
    chatBox.removeChild(chatBox.firstChild);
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
  } else {
     // Assign a default color or generate one based on username for users without a set color
     usernameSpan.style.color = generateColor(username);
  }
  messageDiv.appendChild(usernameSpan);

  // Message Text - Basic HTML entity escaping + Emote handling (basic)
  const messageText = document.createElement('span');
  messageText.className = 'message-text';

  // Simple emote replacement (replace keywords with img tags)
  const messageParts = parseMessage(message, tags.emotes);

  messageParts.forEach(part => {
      if (part.type === 'text') {
          const textNode = document.createTextNode(` ${part.content}`); // Add space before text
          messageText.appendChild(textNode);
      } else if (part.type === 'emote') {
          const emoteImg = document.createElement('img');
          emoteImg.src = `https://static-cdn.jtvnw.net/emoticons/v2/${part.id}/default/dark/1.0`;
          emoteImg.alt = part.name;
          emoteImg.title = part.name;
          emoteImg.className = 'chat-emote'; // Add class for styling
          emoteImg.style.verticalAlign = 'middle'; // Align emotes better with text
          emoteImg.style.margin = '0 2px';
          emoteImg.style.height = '1.2em'; // Adjust size as needed
          messageText.appendChild(emoteImg);
      }
  });

  // Prepend colon to the first text part if it exists
  const firstChild = messageText.firstChild;
  if (firstChild && firstChild.nodeType === Node.TEXT_NODE) {
    firstChild.textContent = `:${firstChild.textContent}`;
  } else {
    messageText.insertBefore(document.createTextNode(':'), firstChild);
  }


  messageDiv.appendChild(messageText);

  // Add to chat box using the helper
  addSystemMessage(messageDiv);
}

// Simple message parser for emotes
function parseMessage(message, emotes) {
    if (!emotes) {
        return [{ type: 'text', content: message }];
    }

    const messageParts = [];
    let lastIndex = 0;

    // Get all emote positions sorted
    const emotePositions = [];
    Object.keys(emotes).forEach(id => {
        emotes[id].forEach(position => {
            const [start, end] = position.split('-').map(Number);
            emotePositions.push({ id, start, end, name: message.substring(start, end + 1) });
        });
    });
    emotePositions.sort((a, b) => a.start - b.start);

    // Split message based on emote positions
    emotePositions.forEach(emote => {
        // Add text before the emote
        if (emote.start > lastIndex) {
            messageParts.push({ type: 'text', content: message.substring(lastIndex, emote.start) });
        }
        // Add the emote
        messageParts.push({ type: 'emote', id: emote.id, name: emote.name });
        lastIndex = emote.end + 1;
    });

    // Add any remaining text after the last emote
    if (lastIndex < message.length) {
        messageParts.push({ type: 'text', content: message.substring(lastIndex) });
    }

    return messageParts;
}

// Simple hashing function to generate a color from a string (username)
function generateColor(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
        hash = hash & hash; // Convert to 32bit integer
    }
    // Generate a color in HSL format for better control over brightness/saturation
    const hue = hash % 360;
    const saturation = 70 + (hash % 15); // Keep saturation reasonably high
    const lightness = 65 + (hash % 10); // Keep lightness reasonably high
    return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}


// Handle Enter key in input
channelInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter' && !connectButton.disabled) {
    connectButton.click();
  }
});

// Initial status
updateStatus('Enter a channel and click Connect.', 'info');