// Constants and voice-specific functionality
export const DEFAULT_VOICES = [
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

// Map neural voice names to actual browser voices
export function findMatchingBrowserVoice(neuralVoiceName) {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) {
    return null; // No voices loaded yet
  }
  
  // Extract the name component without Neural suffix
  const voiceBase = neuralVoiceName.split('-')[2].replace('Neural', '');
  const languageCode = neuralVoiceName.split('-')[0] + '-' + neuralVoiceName.split('-')[1];
  
  // Try to find matching voice by name and language
  let matchingVoice = voices.find(v => 
    v.name.includes(voiceBase) && v.lang.startsWith(languageCode)
  );
  
  // If no matching voice found, try just by language
  if (!matchingVoice) {
    matchingVoice = voices.find(v => v.lang.startsWith(languageCode));
  }
  
  // If still no match, just get any English voice
  if (!matchingVoice) {
    matchingVoice = voices.find(v => v.lang.startsWith('en'));
  }
  
  // Last resort - use the first available voice
  return matchingVoice || (voices.length > 0 ? voices[0] : null);
}

// Simple string hash function for deterministic voice assignment
export function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return hash;
}