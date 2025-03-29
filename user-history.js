import { MAX_USER_HISTORY } from './config.js';

// Get necessary elements
const historyModalOverlay = document.getElementById('history-modal-overlay');
const historyModalTitle = document.getElementById('history-modal-title');
const historyModalBody = document.getElementById('history-modal-body');

// External references that will be needed
let userHistories = {};
let galleryImages = [];
let ttsManager = null; // Reference to tts-manager functions

// Function to initialize with references to the data structures
export function initUserHistory(histories, images, ttsMgr) {
  userHistories = histories;
  galleryImages = images;
  ttsManager = ttsMgr;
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
  
  const profileTab = document.createElement('button');
  profileTab.className = 'history-tab';
  profileTab.textContent = 'Profile';
  profileTab.onclick = () => switchTab('profile');
  
  tabsContainer.appendChild(chatTab);
  tabsContainer.appendChild(imagesTab);
  tabsContainer.appendChild(profileTab);
  historyModalBody.appendChild(tabsContainer);

  // Content containers
  const chatContent = document.createElement('div');
  chatContent.className = 'history-content chat-content active';
  chatContent.id = 'chat-history-content';
  
  const imagesContent = document.createElement('div');
  imagesContent.className = 'history-content images-content';
  imagesContent.id = 'images-history-content';
  
  const profileContent = document.createElement('div');
  profileContent.className = 'history-content profile-content';
  profileContent.id = 'profile-history-content';
  
  historyModalBody.appendChild(chatContent);
  historyModalBody.appendChild(imagesContent);
  historyModalBody.appendChild(profileContent);
  
  // Add profile content
  const profileInfo = document.createElement('div');
  profileInfo.className = 'profile-info';

  // Check if browser supports speech synthesis
  const speechSupported = 'speechSynthesis' in window;

  // Get voice assignment from history
  let voiceInfo = null;
  if (history) {
    voiceInfo = history.find(item => item.type === 'profile');
  }

  if (voiceInfo && voiceInfo.voice) {
    const voiceSection = document.createElement('div');
    voiceSection.className = 'profile-section';
    
    const voiceTitle = document.createElement('h3');
    voiceTitle.textContent = 'Voice Settings';
    
    const voiceSelectContainer = document.createElement('div');
    voiceSelectContainer.className = 'voice-select-container';
    
    const voiceLabel = document.createElement('label');
    voiceLabel.htmlFor = 'voice-select';
    voiceLabel.textContent = 'Choose voice:';
    
    const voiceSelect = document.createElement('select');
    voiceSelect.id = 'voice-select';
    voiceSelect.className = 'voice-select';
    
    // Get available voices from browser
    const availableVoices = speechSupported ? 
      window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en')).map(v => v.name) : 
      ttsManager.VOICES;
    
    availableVoices.forEach(voice => {
      const option = document.createElement('option');
      option.value = voice;
      option.textContent = voice;
      // Set selected if it's the user's current voice
      if (voice === voiceInfo.voice) {
        option.selected = true;
      }
      voiceSelect.appendChild(option);
    });
    
    // Add change event handler
    voiceSelect.addEventListener('change', () => {
      const newVoice = voiceSelect.value;
      ttsManager.setUserVoice(username, newVoice);
      // Update UI to show success
      const notification = document.createElement('div');
      notification.className = 'voice-update-notification';
      notification.textContent = 'Voice updated!';
      voiceSelectContainer.appendChild(notification);
      setTimeout(() => {
        notification.style.opacity = '0';
        setTimeout(() => notification.remove(), 500);
      }, 2000);
    });
    
    voiceSelectContainer.appendChild(voiceLabel);
    voiceSelectContainer.appendChild(voiceSelect);
    
    const testButton = document.createElement('button');
    testButton.className = 'test-voice-btn';
    testButton.textContent = 'Test Voice';
    testButton.onclick = () => {
      ttsManager.speakMessage(`This is the voice for ${displayName}`, username);
    };
    
    voiceSection.appendChild(voiceTitle);
    voiceSection.appendChild(voiceSelectContainer);
    voiceSection.appendChild(testButton);
    profileInfo.appendChild(voiceSection);
  } else {
    const noProfile = document.createElement('p');
    noProfile.className = 'history-no-items';
    noProfile.textContent = 'No profile information available for this user.';
    profileInfo.appendChild(noProfile);
  }
  
  profileContent.appendChild(profileInfo);
  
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
      messageSpan.textContent = `: ${msg.message}`;
      msgDiv.appendChild(messageSpan);

      chatContent.appendChild(msgDiv);
      
      // If it's an image message, also add to images tab
      if (msg.type === 'image' && msg.imageUrl) {
        const imgDiv = document.createElement('div');
        imgDiv.className = 'history-image-item';
        
        const imgWrapper = document.createElement('div');
        imgWrapper.className = 'history-image-wrapper';
        
        const img = document.createElement('img');
        img.src = msg.imageUrl;
        img.alt = `Image for prompt: ${msg.message.substring(5)}`; // Remove !img prefix
        
        const promptDiv = document.createElement('div');
        promptDiv.className = 'history-image-prompt';
        promptDiv.textContent = msg.message.substring(5); // Remove !img prefix
        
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
  
  let activeTab;
  if (tabName === 'chat') {
    activeTab = document.querySelector('.history-tab:nth-child(1)');
  } else if (tabName === 'images') {
    activeTab = document.querySelector('.history-tab:nth-child(2)');
  } else if (tabName === 'profile') {
    activeTab = document.querySelector('.history-tab:nth-child(3)');
  }
  
  if (activeTab) {
    activeTab.classList.add('active');
  }
  
  // Update content visibility
  document.querySelectorAll('.history-content').forEach(content => {
    content.classList.remove('active');
  });
  
  let activeContent;
  if (tabName === 'chat') {
    activeContent = document.getElementById('chat-history-content');
  } else if (tabName === 'images') {
    activeContent = document.getElementById('images-history-content');
  } else if (tabName === 'profile') {
    activeContent = document.getElementById('profile-history-content');
  }
  
  if (activeContent) {
    activeContent.classList.add('active');
  }
}

// Hide user history modal
export function hideUserHistory() {
  historyModalOverlay.classList.remove('visible');
}