import { initUserHistory } from './user-history.js';
import { DEFAULT_VOICES, findMatchingBrowserVoice, hashString } from './tts-voices.js';

// Store user voice assignments
const userVoices = {};

// Initialize with reference to user histories
let userHistories = {};

// TTS Queue System
let ttsQueue = [];
let isSpeaking = false;
let ttsMuted = false; // Global TTS mute state
let voicesLoaded = false;

// Function to initialize with data structure references
export function initTTSManager(histories) {
  userHistories = histories;

  // Load any saved voice assignments from localStorage
  try {
    const savedVoices = localStorage.getItem('twitchChatUserVoices');
    if (savedVoices) {
      Object.assign(userVoices, JSON.parse(savedVoices));
    }
    
    // Load TTS mute state
    const savedMuteState = localStorage.getItem('twitchChatTTSMuted');
    if (savedMuteState !== null) {
      ttsMuted = JSON.parse(savedMuteState);
    }
  } catch (err) {
    console.error('Error loading saved voice assignments:', err);
  }
  
  // Ensure browser voices are loaded
  ensureVoicesLoaded();
}

// Make sure browser voices are loaded
function ensureVoicesLoaded() {
  if (typeof window.speechSynthesis === 'undefined') {
    console.error('Speech synthesis not supported in this browser');
    return;
  }

  // Check if voices are already loaded
  let voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    voicesLoaded = true;
    return;
  }

  // If voices aren't loaded yet, set up event listener
  window.speechSynthesis.onvoiceschanged = () => {
    voices = window.speechSynthesis.getVoices();
    console.log(`Loaded ${voices.length} browser voices`);
    voicesLoaded = true;
  };
  
  // Force load voices
  window.speechSynthesis.getVoices();
}

// Assign a voice to a user if they don't have one
export function assignVoiceToUser(username) {
  if (!userVoices[username]) {
    // Use username as a seed to get a consistent voice for the same user
    const voiceIndex = Math.abs(hashString(username) % DEFAULT_VOICES.length);
    userVoices[username] = DEFAULT_VOICES[voiceIndex];
    
    // Save to localStorage
    try {
      localStorage.setItem('twitchChatUserVoices', JSON.stringify(userVoices));
    } catch (err) {
      console.error('Error saving voice assignments:', err);
    }
    
    return true; // New assignment
  }
  return false; // Already had a voice
}

// Get a user's assigned voice
export function getUserVoice(username) {
  return userVoices[username] || null;
}

// Speak a message using a user's assigned voice
export function speakMessage(message, username) {
  if (!userVoices[username]) {
    assignVoiceToUser(username);
  }
  
  // Add to queue instead of speaking immediately
  ttsQueue.push({ message, username });
  
  // Start processing queue if not already speaking
  if (!isSpeaking && !ttsMuted) {
    processQueue();
  }
}

// Process the TTS queue
function processQueue() {
  if (ttsQueue.length === 0 || ttsMuted) {
    isSpeaking = false;
    return;
  }
  
  isSpeaking = true;
  const item = ttsQueue.shift();
  
  // Use Web Speech API for TTS
  const utterance = new SpeechSynthesisUtterance(item.message);
  
  // Try to find a voice that matches the assigned voice name
  if (voicesLoaded) {
    const matchingVoice = findMatchingBrowserVoice(userVoices[item.username]);
    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }
  }
  
  // When speech ends, process next item in queue
  utterance.onend = () => {
    processQueue();
  };
  
  utterance.onerror = (e) => {
    console.error('TTS error:', e);
    processQueue(); // Continue with next item even if there's an error
  };
  
  try {
    window.speechSynthesis.speak(utterance);
  } catch (err) {
    console.error('Error speaking:', err);
    processQueue(); // Continue with next item if there's an error
  }
}

// Toggle TTS on/off
export function toggleTTS() {
  ttsMuted = !ttsMuted;
  
  // Save state to localStorage
  try {
    localStorage.setItem('twitchChatTTSMuted', JSON.stringify(ttsMuted));
  } catch (err) {
    console.error('Error saving TTS mute state:', err);
  }
  
  if (ttsMuted) {
    // Cancel any ongoing speech
    window.speechSynthesis.cancel();
    isSpeaking = false;
  } else if (ttsQueue.length > 0) {
    // Resume processing if there are items in queue
    processQueue();
  }
  
  return ttsMuted;
}

// Check if TTS is currently muted
export function isTTSMuted() {
  return ttsMuted;
}

// Get all available voices
export function getAvailableVoices() {
  return [...DEFAULT_VOICES];
}

// Set a specific voice for a user
export function setUserVoice(username, voice) {
  if (DEFAULT_VOICES.includes(voice)) {
    userVoices[username] = voice;
    
    // Save to localStorage
    try {
      localStorage.setItem('twitchChatUserVoices', JSON.stringify(userVoices));
    } catch (err) {
      console.error('Error saving voice assignments:', err);
    }
    
    // Update user history
    if (userHistories[username]) {
      const profileEntry = userHistories[username].find(entry => entry.type === 'profile');
      if (profileEntry) {
        profileEntry.voice = voice;
      } else {
        userHistories[username].push({
          type: 'profile',
          voice: voice
        });
      }
    }
    
    return true;
  }
  return false;
}

// Add voice information to user history data structure
export function addVoiceToUserHistory(username) {
  if (!userHistories[username]) {
    userHistories[username] = [];
  }
  
  if (!userVoices[username]) {
    assignVoiceToUser(username);
  }
  
  // Store voice info in history profile if it's not already there
  const hasVoiceInfo = userHistories[username].some(entry => entry.type === 'profile');
  if (!hasVoiceInfo) {
    userHistories[username].push({
      type: 'profile',
      voice: userVoices[username]
    });
  }
}

// Get all users with their assigned voices
export function getAllUserVoices() {
  return {...userVoices};
}