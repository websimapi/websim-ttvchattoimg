import { downloadAllContent } from './download-utils.js';

// Reference to DOM elements
const downloadBtn = document.getElementById('download-btn');

// Initialize download button functionality
export function initDownloadButton(userHistories, galleryImages) {
  // Listen for click events on the download button
  downloadBtn.addEventListener('click', async () => {
    // Disable button during download
    downloadBtn.disabled = true;
    downloadBtn.innerHTML = '<span>Preparing download...</span>';
    
    try {
      const success = await downloadAllContent(galleryImages, userHistories);
      
      if (success) {
        downloadBtn.innerHTML = '<span class="download-icon">✓</span> Download Complete';
        // Reset button after 3 seconds
        setTimeout(() => {
          downloadBtn.innerHTML = '<span class="download-icon">↓</span> Download All Content';
          downloadBtn.disabled = false;
        }, 3000);
      } else {
        downloadBtn.innerHTML = '<span class="download-icon">✗</span> Download Failed';
        // Reset button after 3 seconds
        setTimeout(() => {
          downloadBtn.innerHTML = '<span class="download-icon">↓</span> Download All Content';
          downloadBtn.disabled = false;
        }, 3000);
      }
    } catch (error) {
      console.error('Download error:', error);
      downloadBtn.innerHTML = '<span class="download-icon">✗</span> Download Failed';
      // Reset button after 3 seconds
      setTimeout(() => {
        downloadBtn.innerHTML = '<span class="download-icon">↓</span> Download All Content';
        downloadBtn.disabled = false;
      }, 3000);
    }
  });
}

// Update download button state based on gallery content
export function updateDownloadButtonState(galleryImages) {
  if (galleryImages && galleryImages.length > 0) {
    downloadBtn.disabled = false;
  } else {
    downloadBtn.disabled = true;
  }
}