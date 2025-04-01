import { MAX_USER_HISTORY } from './config.js';
import { getFilterSettings } from './filter-controls.js';

// Will hold our approved words list from words.json
let approvedWords = [];
// Will hold profane words list
let profaneWords = [];

// Initialize with approved words list and profane words list
export async function initImageProcessor() {
  try {
    // Load approved words
    const approvedResponse = await fetch('/words.json');
    if (!approvedResponse.ok) {
      throw new Error(`Failed to load words.json: ${approvedResponse.status}`);
    }
    approvedWords = await approvedResponse.json();
    console.log(`Loaded ${approvedWords.length} approved words`);
    
    // Load profane words
    const profaneResponse = await fetch('/profane_words.json');
    if (!profaneResponse.ok) {
      throw new Error(`Failed to load profane_words.json: ${profaneResponse.status}`);
    }
    const profaneData = await profaneResponse.json();
    profaneWords = profaneData.words || [];
    console.log(`Loaded ${profaneWords.length} profane words`);
  } catch (error) {
    console.error('Error loading word lists:', error);
    // Empty arrays as fallback
    approvedWords = []; 
    profaneWords = [];
  }
}

// Process image prompt by filtering out non-approved words and profane words
export function filterPrompt(originalPrompt) {
  // Get current filter settings
  const { wordFilterEnabled, profanityFilterEnabled } = getFilterSettings();
  
  // If both filters are disabled, return the original prompt unchanged
  if (!wordFilterEnabled && !profanityFilterEnabled) {
    return { 
      filteredPrompt: originalPrompt, 
      omittedWords: [], 
      wasFiltered: false 
    };
  }
  
  // If word lists are empty and filters are enabled, return original as fallback
  if ((!approvedWords || approvedWords.length === 0) && 
      (!profaneWords || profaneWords.length === 0) && 
      (wordFilterEnabled || profanityFilterEnabled)) {
    return { 
      filteredPrompt: originalPrompt, 
      omittedWords: [], 
      wasFiltered: false 
    };
  }
  
  const words = originalPrompt.toLowerCase().split(/\s+/);
  const filteredWords = [];
  const omittedWords = [];
  
  words.forEach(word => {
    // Remove punctuation for checking
    const cleanWord = word.replace(/[^\w\s]/gi, '');
    
    // Skip empty words
    if (!cleanWord) return;
    
    // Check if word is profane (if profanity filter is enabled)
    if (profanityFilterEnabled && profaneWords.includes(cleanWord.toLowerCase())) {
      omittedWords.push(word);
      return;
    }
    
    // Check if word is in approved list (if word filter is enabled)
    if (!wordFilterEnabled || approvedWords.includes(cleanWord.toLowerCase())) {
      filteredWords.push(word); // Keep original form with punctuation
    } else {
      omittedWords.push(word);
    }
  });
  
  return {
    filteredPrompt: filteredWords.join(' '),
    omittedWords,
    wasFiltered: omittedWords.length > 0
  };
}

// Generate image using the provided imageGen function
export async function generateImage(imageGen, prompt, username, displayName, addNoticeMessage) {
  if (!prompt) {
    addNoticeMessage(`Usage: !img <your image prompt>`, null, 'info');
    return null;
  }
  
  if (!imageGen) {
    addNoticeMessage(`Image generation feature not available.`, null, 'error');
    console.warn('websim.imageGen function not found.');
    return null;
  }
  
  try {
    const result = await imageGen({ prompt });
    return result.url;
  } catch (error) {
    console.error('Image generation failed:', error);
    addNoticeMessage(`Failed to generate image: ${error.message || error}`, null, 'error');
    return null;
  }
}