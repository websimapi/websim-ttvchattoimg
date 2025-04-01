// Filter controls module for handling filter settings
import { DEFAULT_FILTER_SETTINGS } from './config.js';

// Current filter settings
let filterSettings = { ...DEFAULT_FILTER_SETTINGS };

// DOM elements
let wordFilterToggle = null;
let profanityFilterToggle = null;

// Initialize filter control elements
export function initFilterControls() {
  // Create container for filter controls
  const filterControlsContainer = document.createElement('div');
  filterControlsContainer.id = 'filter-controls';
  filterControlsContainer.className = 'filter-controls';
  
  // Create heading
  const heading = document.createElement('h3');
  heading.textContent = 'Filter Settings';
  filterControlsContainer.appendChild(heading);
  
  // Create word filter toggle
  const wordFilterLabel = document.createElement('label');
  wordFilterLabel.className = 'toggle-label';
  wordFilterToggle = document.createElement('input');
  wordFilterToggle.type = 'checkbox';
  wordFilterToggle.id = 'word-filter-toggle';
  wordFilterToggle.checked = filterSettings.wordFilterEnabled;
  const wordFilterText = document.createElement('span');
  wordFilterText.textContent = 'Approved Words Filter';
  wordFilterLabel.appendChild(wordFilterToggle);
  wordFilterLabel.appendChild(wordFilterText);
  
  // Create profanity filter toggle
  const profanityFilterLabel = document.createElement('label');
  profanityFilterLabel.className = 'toggle-label';
  profanityFilterToggle = document.createElement('input');
  profanityFilterToggle.type = 'checkbox';
  profanityFilterToggle.id = 'profanity-filter-toggle';
  profanityFilterToggle.checked = filterSettings.profanityFilterEnabled;
  const profanityFilterText = document.createElement('span');
  profanityFilterText.textContent = 'Profanity Filter';
  profanityFilterLabel.appendChild(profanityFilterToggle);
  profanityFilterLabel.appendChild(profanityFilterText);
  
  // Add toggle controls to container
  filterControlsContainer.appendChild(wordFilterLabel);
  filterControlsContainer.appendChild(profanityFilterLabel);
  
  // Add event listeners
  wordFilterToggle.addEventListener('change', (e) => {
    filterSettings.wordFilterEnabled = e.target.checked;
  });
  
  profanityFilterToggle.addEventListener('change', (e) => {
    filterSettings.profanityFilterEnabled = e.target.checked;
  });
  
  // Add container to DOM - find the image column
  const imageColumn = document.getElementById('image-column');
  if (imageColumn) {
    // Insert at the top of the column
    imageColumn.insertBefore(filterControlsContainer, imageColumn.firstChild);
  }
  
  return filterSettings;
}

// Get current filter settings
export function getFilterSettings() {
  return { ...filterSettings };
}

// Update filter settings externally
export function updateFilterSettings(settings) {
  filterSettings = { ...filterSettings, ...settings };
  
  // Update UI to match if elements exist
  if (wordFilterToggle) {
    wordFilterToggle.checked = filterSettings.wordFilterEnabled;
  }
  
  if (profanityFilterToggle) {
    profanityFilterToggle.checked = filterSettings.profanityFilterEnabled;
  }
  
  return filterSettings;
}