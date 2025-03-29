// TTS Control Module
import { toggleTTS, isTTSMuted } from './tts-manager.js';

// Initialize TTS controls
export function initTTSControls() {
  const ttsToggle = document.getElementById('tts-toggle');
  
  // Set initial state
  updateTTSToggleState(isTTSMuted());
  
  // Add event listener
  ttsToggle.addEventListener('click', () => {
    const isMuted = toggleTTS();
    updateTTSToggleState(isMuted);
  });
}

// Update the TTS toggle button state
function updateTTSToggleState(isMuted) {
  const ttsToggle = document.getElementById('tts-toggle');
  const ttsIcon = ttsToggle.querySelector('i');
  
  if (isMuted) {
    ttsToggle.classList.add('muted');
    ttsToggle.title = 'TTS is Off (click to enable)';
    ttsIcon.className = 'fa-solid fa-volume-xmark';
  } else {
    ttsToggle.classList.remove('muted');
    ttsToggle.title = 'TTS is On (click to disable)';
    ttsIcon.className = 'fa-solid fa-volume-high';
  }
}