import { MAX_USER_HISTORY } from './config.js';

// Get necessary elements
const historyModalOverlay = document.getElementById('history-modal-overlay');
const historyModalTitle = document.getElementById('history-modal-title');
const historyModalBody = document.getElementById('history-modal-body');

// External references that will be needed
let userHistories = {};
let galleryImages = [];

// Function to initialize with references to the data structures
export function initUserHistory(histories, images) {
  userHistories = histories;
  galleryImages = images;
}

// Show user history modal
export function showUserHistory(username, displayName) {
  const history = userHistories[username];
  historyModalTitle.textContent = `History for ${displayName}`;
  historyModalBody.innerHTML = ''; // Clear previous content

  // Create tabs for chat and images
  const tabsContainer = document.createElement('div');
  tabsContainer.className = 'history-tabs';
  
  const chatTab = document.createElement('button');
  chatTab.className = 'history-tab active';
  chatTab.textContent = 'Chat';
  chatTab.onclick = () => switchTab('chat');
  
  const imagesTab = document.createElement('button');
  imagesTab.className = 'history-tab';
  imagesTab.textContent = 'Images';
  imagesTab.onclick = () => switchTab('images');
  
  tabsContainer.appendChild(chatTab);
  tabsContainer.appendChild(imagesTab);
  historyModalBody.appendChild(tabsContainer);

  // Content containers
  const chatContent = document.createElement('div');
  chatContent.className = 'history-content chat-content active';
  chatContent.id = 'chat-history-content';
  
  const imagesContent = document.createElement('div');
  imagesContent.className = 'history-content images-content';
  imagesContent.id = 'images-history-content';
  
  historyModalBody.appendChild(chatContent);
  historyModalBody.appendChild(imagesContent);

  // Add chat history
  if (history && history.length > 0) {
    // Count how many images
    let imageCount = 0;
    
    history.forEach(msg => {
      // Add to chat history
      const msgDiv = document.createElement('div');
      msgDiv.className = 'history-message';
      if (msg.type === 'image') {
        msgDiv.classList.add('history-image-message');
        imageCount++;
      }

      const timestampSpan = document.createElement('span');
      timestampSpan.className = 'timestamp';
      timestampSpan.textContent = msg.timestamp;
      msgDiv.appendChild(timestampSpan);

      const messageSpan = document.createElement('span');
      messageSpan.className = 'message-text';
      
      // For filtered messages, show both original and filtered version
      if (msg.type === 'image' && msg.wasFiltered) {
        messageSpan.textContent = `: ${msg.message}`;
        
        // Add filtered info if image was generated
        if (msg.filteredMessage) {
          const filteredSpan = document.createElement('span');
          filteredSpan.className = 'filtered-message';
          filteredSpan.textContent = ` → ${msg.filteredMessage}`;
          
          // Add omitted words detail
          if (msg.omittedWords && msg.omittedWords.length > 0) {
            const omittedSpan = document.createElement('span');
            omittedSpan.className = 'omitted-words';
            omittedSpan.textContent = ` (Omitted: ${msg.omittedWords.join(', ')})`;
            filteredSpan.appendChild(omittedSpan);
          }
          
          messageSpan.appendChild(filteredSpan);
        } else if (msg.omittedWords && msg.omittedWords.length > 0) {
          // For cases where no image was generated due to filtering
          const omittedSpan = document.createElement('span');
          omittedSpan.className = 'omitted-words';
          omittedSpan.textContent = ` (Omitted: ${msg.omittedWords.join(', ')})`;
          messageSpan.appendChild(omittedSpan);
        }
      } else {
        messageSpan.textContent = `: ${msg.message}`;
      }
      
      msgDiv.appendChild(messageSpan);
      chatContent.appendChild(msgDiv);
      
      // If it's an image message with a URL, also add to images tab
      if (msg.type === 'image' && msg.imageUrl) {
        const imgDiv = document.createElement('div');
        imgDiv.className = 'history-image-item';
        
        const imgWrapper = document.createElement('div');
        imgWrapper.className = 'history-image-wrapper';
        
        const img = document.createElement('img');
        img.src = msg.imageUrl;
        img.alt = `Image for prompt: ${msg.filteredMessage || msg.message}`.substring(5); // Remove !img prefix
        
        const promptDiv = document.createElement('div');
        promptDiv.className = 'history-image-prompt';
        
        // Show original and filtered prompt if they differ
        if (msg.wasFiltered && msg.filteredMessage) {
          // Extract just the prompt part without the !img prefix
          const originalPrompt = msg.message.substring(5);
          const filteredPrompt = msg.filteredMessage.substring(5);
          
          promptDiv.textContent = `Original: "${originalPrompt}"`;
          
          const filteredDiv = document.createElement('div');
          filteredDiv.className = 'history-image-filtered-prompt';
          filteredDiv.textContent = `Filtered: "${filteredPrompt}"`;
          
          if (msg.omittedWords && msg.omittedWords.length > 0) {
            const omittedDiv = document.createElement('div');
            omittedDiv.className = 'history-image-omitted-words';
            omittedDiv.textContent = `Omitted: ${msg.omittedWords.join(', ')}`;
            promptDiv.appendChild(filteredDiv);
            promptDiv.appendChild(omittedDiv);
          } else {
            promptDiv.appendChild(filteredDiv);
          }
        } else {
          promptDiv.textContent = msg.message.substring(5); // Remove !img prefix
        }
        
        const timeDiv = document.createElement('div');
        timeDiv.className = 'history-image-time';
        timeDiv.textContent = msg.timestamp;
        
        imgWrapper.appendChild(img);
        imgDiv.appendChild(imgWrapper);
        imgDiv.appendChild(promptDiv);
        imgDiv.appendChild(timeDiv);
        
        imagesContent.appendChild(imgDiv);
      }
    });
    
    // Update tab text with counts
    chatTab.textContent = `Chat (${history.length})`;
    imagesTab.textContent = `Images (${imageCount})`;
    
    // If no images, show a message
    if (imageCount === 0) {
      const noImages = document.createElement('p');
      noImages.className = 'history-no-items';
      noImages.textContent = 'No images generated by this user.';
      imagesContent.appendChild(noImages);
    }
  } else {
    const noHistory = document.createElement('p');
    noHistory.className = 'history-no-items';
    noHistory.textContent = 'No message history found for this user in the current session.';
    chatContent.appendChild(noHistory);
    
    const noImages = document.createElement('p');
    noImages.className = 'history-no-items';
    noImages.textContent = 'No images generated by this user.';
    imagesContent.appendChild(noImages);
  }

  historyModalOverlay.classList.add('visible');
}

// Tab switching functionality
function switchTab(tabName) {
  // Update tab buttons
  document.querySelectorAll('.history-tab').forEach(tab => {
    tab.classList.remove('active');
  });
  const activeTab = tabName === 'chat' ? 
    document.querySelector('.history-tab:first-child') : 
    document.querySelector('.history-tab:last-child');
  activeTab.classList.add('active');
  
  // Update content visibility
  document.querySelectorAll('.history-content').forEach(content => {
    content.classList.remove('active');
  });
  const activeContent = tabName === 'chat' ? 
    document.getElementById('chat-history-content') : 
    document.getElementById('images-history-content');
  activeContent.classList.add('active');
}

// Hide user history modal
export function hideUserHistory() {
  historyModalOverlay.classList.remove('visible');
}