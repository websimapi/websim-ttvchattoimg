import { initUserHistory } from './user-history.js';

// Available voices for assignment - These will be populated from the browser
export let VOICES = [];

// Function to initialize available voices from the browser
export function initAvailableVoices() {
  // Get browser's available voices
  const populateVoices = () => {
    const availableVoices = window.speechSynthesis.getVoices();
    // Filter for English voices only for simplicity
    VOICES = availableVoices
      .filter(voice => voice.lang.startsWith('en'))
      .map(voice => voice.name);
    
    console.log('Available TTS voices:', VOICES);
    
    // If no voices available, add some defaults as fallback
    if (VOICES.length === 0) {
      VOICES = [
        'English Voice 1',
        'English Voice 2',
        'Default Voice'
      ];
    }
  };

  // Handle both immediate and async voice loading
  if (typeof speechSynthesis !== 'undefined') {
    populateVoices(); // Try immediate loading
    
    // Chrome loads voices asynchronously
    speechSynthesis.onvoiceschanged = populateVoices;
  } else {
    console.error('Speech synthesis not supported in this browser');
    // Fallback voices
    VOICES = ['Default Voice 1', 'Default Voice 2', 'Default Voice 3'];
  }
}

// Store user voice assignments
const userVoices = {};

// Initialize with reference to user histories
let userHistories = {};

// TTS Queue System
let ttsQueue = [];
let isSpeaking = false;
let ttsMuted = false; // Global TTS mute state
const MAX_TTS_LENGTH = 256; // Maximum length for TTS segments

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

// Assign a specific voice to a user
export function setUserVoice(username, voiceName) {
  if (VOICES.includes(voiceName)) {
    userVoices[username] = voiceName;
    
    // Save to localStorage
    try {
      localStorage.setItem('twitchChatUserVoices', JSON.stringify(userVoices));
    } catch (err) {
      console.error('Error saving voice assignments:', err);
    }
    
    // Update user history profile
    addVoiceToUserHistory(username, true);
    
    return true;
  }
  return false;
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
  const matchingVoice = voices.find(v => v.name === userVoices[item.username]);
  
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

// Speak a message using a user's assigned voice
export function speakMessage(message, username) {
  if (!userVoices[username]) {
    assignVoiceToUser(username);
  }
  
  // Split long messages into chunks of MAX_TTS_LENGTH
  if (message.length > MAX_TTS_LENGTH) {
    // Find sentence break points to split the message more naturally
    const sentences = message.match(/[^.!?]+[.!?]+/g) || [message];
    let currentChunk = '';
    
    for (let sentence of sentences) {
      // If adding this sentence would exceed the limit, add current chunk to queue and start a new chunk
      if (currentChunk.length + sentence.length > MAX_TTS_LENGTH) {
        if (currentChunk.length > 0) {
          ttsQueue.push({ message: currentChunk.trim(), username });
          currentChunk = '';
        }
        
        // If the sentence itself is too long, split it
        if (sentence.length > MAX_TTS_LENGTH) {
          let remainingSentence = sentence;
          while (remainingSentence.length > 0) {
            const chunk = remainingSentence.substring(0, MAX_TTS_LENGTH);
            ttsQueue.push({ message: chunk.trim(), username });
            remainingSentence = remainingSentence.substring(MAX_TTS_LENGTH);
          }
        } else {
          currentChunk = sentence;
        }
      } else {
        currentChunk += sentence;
      }
    }
    
    // Add any remaining text as a final chunk
    if (currentChunk.length > 0) {
      ttsQueue.push({ message: currentChunk.trim(), username });
    }
  } else {
    // Message is under the limit, add it directly to the queue
    ttsQueue.push({ message, username });
  }
  
  // Start processing queue if not already speaking
  if (!isSpeaking && !ttsMuted) {
    processQueue();
  }
}

// Check if TTS is currently muted
export function isTTSMuted() {
  return ttsMuted;
}

// Add voice information to user history data structure
export function addVoiceToUserHistory(username, forceUpdate = false) {
  if (!userHistories[username]) {
    userHistories[username] = [];
  }
  
  if (!userVoices[username]) {
    assignVoiceToUser(username);
  }
  
  // Store voice info in history profile if it's not already there or force update
  const voiceInfoIndex = userHistories[username].findIndex(entry => entry.type === 'profile');
  
  if (voiceInfoIndex === -1) {
    // No profile entry exists, add one
    userHistories[username].push({
      type: 'profile',
      voice: userVoices[username]
    });
  } else if (forceUpdate) {
    // Update existing profile entry
    userHistories[username][voiceInfoIndex].voice = userVoices[username];
  }
}

// Get all users with their assigned voices
export function getAllUserVoices() {
  return {...userVoices};
}