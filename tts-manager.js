import { initUserHistory } from './user-history.js';

// Available voices for assignment
const VOICES = [
  'en-US-AriaNeural',
  'en-US-GuyNeural',
  'en-US-JennyNeural',
  'en-US-RogerNeural',
  'en-GB-SoniaNeural',
  'en-GB-RyanNeural',
  'en-AU-NatashaNeural',
  'en-AU-WilliamNeural',
  'en-IN-NeerjaNeural',
  'en-IN-PrabhatNeural'
];

// Store user voice assignments
const userVoices = {};

// Initialize with reference to user histories
let userHistories = {};

// TTS Queue System
let ttsQueue = [];
let isSpeaking = false;
let ttsMuted = false; // Global TTS mute state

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
}

// Assign a voice to a user if they don't have one
export function assignVoiceToUser(username) {
  if (!userVoices[username]) {
    // Use username as a seed to get a consistent voice for the same user
    const voiceIndex = Math.abs(hashString(username) % VOICES.length);
    userVoices[username] = VOICES[voiceIndex];
    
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

// Simple string hash function for deterministic voice assignment
function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return hash;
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
  const voices = window.speechSynthesis.getVoices();
  const matchingVoice = voices.find(v => 
    v.name.includes(userVoices[item.username].split('-')[2].replace('Neural', ''))
  );
  
  if (matchingVoice) {
    utterance.voice = matchingVoice;
  }
  
  // When speech ends, process next item in queue
  utterance.onend = () => {
    processQueue();
  };
  
  utterance.onerror = (e) => {
    console.error('TTS error:', e);
    processQueue(); // Continue with next item even if there's an error
  };
  
  window.speechSynthesis.speak(utterance);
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
  return [...VOICES];
}

// Set a specific voice for a user
export function setUserVoice(username, voice) {
  if (VOICES.includes(voice)) {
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