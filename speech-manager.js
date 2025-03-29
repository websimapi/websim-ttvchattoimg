// Speech Manager Module
// This file handles browser speech capabilities and TTS voice management

// Get the browser's speech synthesis capabilities
const synth = window.speechSynthesis;

// Function to check if browser supports speech synthesis
export function isSpeechSupported() {
  return 'speechSynthesis' in window;
}

// Get all available voices from the browser
export function getBrowserVoices() {
  return synth.getVoices();
}

// Get all English voices (or filtered by a criteria)
export function getEnglishVoices() {
  return getBrowserVoices().filter(voice => voice.lang.startsWith('en'));
}

// Test a specific voice
export function testVoice(voiceName, testPhrase = "This is a test of this voice.") {
  if (!isSpeechSupported()) {
    console.error("Speech synthesis not supported in this browser");
    return false;
  }
  
  const utterance = new SpeechSynthesisUtterance(testPhrase);
  const voices = getBrowserVoices();
  const voice = voices.find(v => v.name === voiceName);
  
  if (voice) {
    utterance.voice = voice;
    synth.speak(utterance);
    return true;
  }
  
  return false;
}

// Cancel all speech
export function cancelSpeech() {
  if (isSpeechSupported()) {
    synth.cancel();
  }
}

