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

// Function to initialize with data structure references
export function initTTSManager(histories) {
  userHistories = histories;

  // Load any saved voice assignments from localStorage
  try {
    const savedVoices = localStorage.getItem('twitchChatUserVoices');
    if (savedVoices) {
      Object.assign(userVoices, JSON.parse(savedVoices));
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
  
  // Use Web Speech API for TTS
  const utterance = new SpeechSynthesisUtterance(message);
  
  // Try to find a voice that matches the assigned voice name
  const voices = window.speechSynthesis.getVoices();
  const matchingVoice = voices.find(v => 
    v.name.includes(userVoices[username].split('-')[2].replace('Neural', ''))
  );
  
  if (matchingVoice) {
    utterance.voice = matchingVoice;
  }
  
  window.speechSynthesis.speak(utterance);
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