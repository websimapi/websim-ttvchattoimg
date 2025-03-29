import { MAX_USER_HISTORY } from './config.js';

// Will hold our approved words list from words.json
let approvedWords = [];

// Initialize with approved words list
export async function initImageProcessor() {
  try {
    const response = await fetch('/words.json');
    if (!response.ok) {
      throw new Error(`Failed to load words.json: ${response.status}`);
    }
    approvedWords = await response.json();
    console.log(`Loaded ${approvedWords.length} approved words`);
  } catch (error) {
    console.error('Error loading approved words:', error);
    approvedWords = []; // Empty array as fallback
  }
}

// Process image prompt by filtering out non-approved words
export function filterPrompt(originalPrompt) {
  if (!approvedWords || approvedWords.length === 0) {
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
    
    if (cleanWord && approvedWords.includes(cleanWord.toLowerCase())) {
      filteredWords.push(word); // Keep original form with punctuation
    } else if (cleanWord) {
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