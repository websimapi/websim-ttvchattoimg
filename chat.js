import { MAX_MESSAGES, MAX_USER_HISTORY, MAX_GALLERY_IMAGES, SLIDESHOW_INTERVAL } from './config.js';
import { showUserHistory, hideUserHistory, initUserHistory } from './user-history.js';
import { initImageProcessor, filterPrompt, generateImage } from './image-processor.js';
import { initExport, exportChatHistory, exportGalleryImages } from './export.js';

// Store the TMI client globally
let client = null;
// Store user message histories
const userHistories = {}; // { username: [{ timestamp: '...', message: '...' }, ...] }
// Store generated image gallery
let galleryImages = []; // [{ url: '...', prompt: '...', username: '...' }, ...]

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
const latestImageDisplay = document.getElementById('latest-image-display');
// --- UPDATED: References for the image gallery slideshow ---
const imageGalleryDisplay = document.getElementById('image-gallery-display');
// Export buttons
const exportChatBtn = document.getElementById('export-chat-btn');
const exportImagesBtn = document.getElementById('export-images-btn');

// --- Constants ---
const PLACEHOLDER_LATEST_IMG = '<p>No image generated yet. Use !img &lt;prompt&gt; in chat.</p>';
const PLACEHOLDER_GALLERY = '<p>Image gallery is empty.</p>';

// --- Gallery Slideshow Variables ---
let slideshowInterval = null;
let currentSlideIndex = 0;

// Initialize user history and export modules with references to our data structures
initUserHistory(userHistories, galleryImages);
initExport(userHistories, galleryImages);

// Initialize image processor
initImageProcessor();

// --- LLM/WebSim Capability Import ---
// Make sure websim is available in the environment
// (This comment assumes the environment provides `websim`)
const { imageGen } = websim; // Assuming websim is globally available or provided
// -------------------------------------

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
  // --- Reset image sections on new connection ---
  latestImageDisplay.innerHTML = PLACEHOLDER_LATEST_IMG;
  galleryImages = [];
  updateGalleryDisplay(); // Clears gallery and shows placeholder
  // --------------------------------------------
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
    exportChatBtn.disabled = false;
    exportImagesBtn.disabled = false;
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
    connectButtonText.textContent = 'Disconnect';
    client = null; // Ensure client is cleared after disconnect events
    // Clear image displays on disconnect
    latestImageDisplay.innerHTML = PLACEHOLDER_LATEST_IMG;
    galleryImages = [];
    updateGalleryDisplay();

    // Disable export buttons when disconnected
    exportChatBtn.disabled = true;
    exportImagesBtn.disabled = true;
  });

  // --- MODIFIED MESSAGE HANDLER ---
  client.on('message', async (channel, tags, message, self) => {
    // Don't process messages from self (though we aren't sending any yet)
    if (self) return;

    const username = tags['username'] || 'anonymous';
    const displayName = tags['display-name'] || username;

    if (message.startsWith('!img ')) {
      const originalPrompt = message.substring(5).trim();
      
      if (originalPrompt) {
        // Filter the prompt words
        const { filteredPrompt, omittedWords, wasFiltered } = filterPrompt(originalPrompt);
        
        // If all words were filtered out, notify the user
        if (filteredPrompt === '') {
          addNoticeMessage(`No approved words in prompt "${originalPrompt}". Image not generated.`, channel, 'error');
          
          // Still store in history with omitted words for reference
          if (!userHistories[username]) {
            userHistories[username] = [];
          }
          userHistories[username].push({ 
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            message: `!img ${originalPrompt}`,
            type: 'image',
            omittedWords,
            wasFiltered: true,
            imageGenerated: false
          });
          return;
        }
        
        // Notify if some words were filtered out
        if (wasFiltered) {
          addNoticeMessage(`Generating image with filtered prompt. Omitted words: ${omittedWords.join(', ')}`, channel, 'info');
        }
        
        addNoticeMessage(`Generating image for "${filteredPrompt}"...`, channel);
        
        try {
          const imageUrl = await generateImage(imageGen, filteredPrompt, username, displayName, addNoticeMessage);
          
          if (imageUrl) {
            // Add image message to chat (doesn't display image, just text)
            addImageMessage(username, displayName, filteredPrompt, imageUrl, tags, originalPrompt, omittedWords);

            // Update the latest image display
            updateLatestImage(imageUrl, filteredPrompt, displayName);

            // Add to gallery and update display
            galleryImages.unshift({ 
              url: imageUrl, 
              prompt: filteredPrompt, 
              originalPrompt: wasFiltered ? originalPrompt : null,
              username: displayName,
              omittedWords: wasFiltered ? omittedWords : []
            });
            
            // Limit gallery size
            galleryImages = galleryImages.slice(0, MAX_GALLERY_IMAGES);
            updateGalleryDisplay();
          }
        } catch (error) {
          console.error('Image processing failed:', error);
          addNoticeMessage(`Failed to process image request. Error: ${error.message || error}`, channel, 'error');
        }
      } else {
        addNoticeMessage(`Usage: !img <your image prompt>`, channel, 'info');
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
      // Clear image displays on error/disconnect
      latestImageDisplay.innerHTML = PLACEHOLDER_LATEST_IMG;
      galleryImages = [];
      updateGalleryDisplay();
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
          // Clear image displays on disconnect
          latestImageDisplay.innerHTML = PLACEHOLDER_LATEST_IMG;
          
          // Clear gallery and stop slideshow
          if (slideshowInterval) {
            clearInterval(slideshowInterval);
            slideshowInterval = null;
          }
          galleryImages = [];
          updateGalleryDisplay();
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

// Updated function for adding IMAGE GENERATION messages to include omitted words info
function addImageMessage(username, displayName, prompt, imageUrl, tags, originalPrompt = null, omittedWords = []) {
  const imageDiv = document.createElement('div');
  imageDiv.className = 'image-message'; // Class for styling the *chat line*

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

  // Image Indicator Text
  const indicatorText = document.createElement('span');
  indicatorText.className = 'image-indicator';
  indicatorText.textContent = ` requested an image: `; 
  imageDiv.appendChild(indicatorText);

  // Prompt Text
  const promptSpan = document.createElement('span');
  promptSpan.className = 'image-prompt-text';
  promptSpan.textContent = `"${prompt}"`;
  imageDiv.appendChild(promptSpan);

  // Add info about filtered words if applicable
  if (omittedWords && omittedWords.length > 0) {
    const filteredInfoSpan = document.createElement('span');
    filteredInfoSpan.className = 'filtered-words-info';
    filteredInfoSpan.textContent = ` (${omittedWords.length} word${omittedWords.length > 1 ? 's' : ''} filtered)`;
    imageDiv.appendChild(filteredInfoSpan);
  }

  appendToChatBox(imageDiv);
  
  // Store in user history
  if (!userHistories[username]) {
    userHistories[username] = [];
  }
  userHistories[username].push({ 
    timestamp, 
    message: originalPrompt ? `!img ${originalPrompt}` : `!img ${prompt}`,
    filteredMessage: originalPrompt ? `!img ${prompt}` : null,
    type: 'image',
    imageUrl: imageUrl,
    omittedWords: omittedWords || [],
    wasFiltered: omittedWords && omittedWords.length > 0
  });
  
  // Limit history size per user
  if (userHistories[username].length > MAX_USER_HISTORY) {
    userHistories[username].shift(); // Remove oldest message
  }
}

// --- Helper function to create an image element with username overlay ---
function createImageElementWithUsername(imageUrl, prompt, username) {
  const wrapper = document.createElement('div');
  wrapper.className = 'image-wrapper';

  const imgElement = document.createElement('img');
  imgElement.src = imageUrl;
  imgElement.alt = `AI generated image for prompt: ${prompt}`;
  imgElement.title = `"${prompt}" by ${username}`;
  imgElement.loading = 'lazy'; // Lazy load gallery images

  imgElement.onerror = () => {
    wrapper.innerHTML = '<p style="color: var(--error-text); text-align: center; padding: 10px; font-size: 0.9em;">Failed to load image.</p>';
    wrapper.style.lineHeight = 'normal'; // Reset line height for error text
  };

  const usernameSpan = document.createElement('span');
  usernameSpan.className = 'image-username';
  usernameSpan.textContent = username;

  wrapper.appendChild(imgElement);
  wrapper.appendChild(usernameSpan);

  return wrapper;
}

// --- Function to update the dedicated latest image section ---
function updateLatestImage(imageUrl, prompt, username) {
  latestImageDisplay.innerHTML = ''; // Clear previous content
  const imageWrapper = createImageElementWithUsername(imageUrl, prompt, username);
  latestImageDisplay.appendChild(imageWrapper);
}

// --- Function to update the image gallery display ---
function updateGalleryDisplay() {
  // Clear existing gallery and interval
  imageGalleryDisplay.innerHTML = '';
  if (slideshowInterval) {
    clearInterval(slideshowInterval);
    slideshowInterval = null;
  }

  // If no images, show placeholder
  if (galleryImages.length === 0) {
    imageGalleryDisplay.innerHTML = PLACEHOLDER_GALLERY;
    return;
  }

  // Create counter element
  const counter = document.createElement('div');
  counter.id = 'gallery-counter';
  counter.textContent = `1/${galleryImages.length}`;
  imageGalleryDisplay.appendChild(counter);

  // Create slides for each image
  galleryImages.forEach((imgData, index) => {
    const slide = document.createElement('div');
    slide.className = 'gallery-slide';
    if (index === 0) slide.classList.add('active');
    
    const imageWrapper = createImageElementWithUsername(imgData.url, imgData.prompt, imgData.username);
    slide.appendChild(imageWrapper);
    imageGalleryDisplay.appendChild(slide);
  });

  // If we have more than one image, start the slideshow
  if (galleryImages.length > 1) {
    currentSlideIndex = 0;
    startSlideshow();
  }
}

// --- Function to start the slideshow ---
function startSlideshow() {
  // Clear any existing interval
  if (slideshowInterval) {
    clearInterval(slideshowInterval);
  }
  
  // Set new interval
  slideshowInterval = setInterval(() => {
    // Get all slides
    const slides = imageGalleryDisplay.querySelectorAll('.gallery-slide');
    if (slides.length <= 1) return;
    
    // Remove active class from current slide
    slides[currentSlideIndex].classList.remove('active');
    
    // Move to next slide (loop back to start if needed)
    currentSlideIndex = (currentSlideIndex + 1) % slides.length;
    
    // Add active class to new current slide
    slides[currentSlideIndex].classList.add('active');
    
    // Update counter
    const counter = document.getElementById('gallery-counter');
    if (counter) {
      counter.textContent = `${currentSlideIndex + 1}/${slides.length}`;
    }
  }, SLIDESHOW_INTERVAL);
}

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

// Add export button event listeners
exportChatBtn.addEventListener('click', async () => {
  try {
    const userCount = exportChatHistory();
    addNoticeMessage(`Exported chat history for ${userCount} users`, null, 'info');
  } catch (error) {
    console.error('Error exporting chat history:', error);
    addNoticeMessage(`Failed to export chat history: ${error.message || error}`, null, 'error');
  }
});

exportImagesBtn.addEventListener('click', async () => {
  try {
    exportChatBtn.disabled = true;
    exportImagesBtn.disabled = true;
    addNoticeMessage(`Preparing images for export...`, null, 'info');
    
    const imageCount = await exportGalleryImages();
    
    if (imageCount > 0) {
      addNoticeMessage(`Exported ${imageCount} images successfully as PNG files`, null, 'info');
    } else {
      addNoticeMessage(`No images to export`, null, 'info');
    }
  } catch (error) {
    console.error('Error exporting images:', error);
    addNoticeMessage(`Failed to export images: ${error.message || error}`, null, 'error');
  } finally {
    // Re-enable buttons
    if (client && client.readyState() === 'OPEN') {
      exportChatBtn.disabled = false;
      exportImagesBtn.disabled = false;
    }
  }
});

// Initial setup
updateStatus('Enter a channel and click Connect.', 'info');
latestImageDisplay.innerHTML = PLACEHOLDER_LATEST_IMG;
updateGalleryDisplay(); // Set initial gallery placeholder