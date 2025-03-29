// Utility functions for downloading images

// Import JSZip library from CDN
import { MAX_GALLERY_IMAGES } from './config.js';

// Function to download all gallery images as a zip file
export async function downloadGalleryImages(images, zipFilename = 'gallery-images.zip') {
  try {
    // Check if we have any images to download
    if (!images || images.length === 0) {
      alert('No images available to download');
      return;
    }
    
    // Load JSZip dynamically
    if (!window.JSZip) {
      await loadJSZip();
    }
    
    // Create new zip file
    const zip = new JSZip();
    
    // Add loading indicator
    const downloadBtn = document.getElementById('download-gallery-btn');
    const originalText = downloadBtn.textContent;
    downloadBtn.disabled = true;
    downloadBtn.textContent = 'Creating ZIP...';
    
    // Process each image in the gallery
    const downloadPromises = images.map((imgData, index) => {
      return fetch(imgData.url)
        .then(response => response.blob())
        .then(blob => {
          // Create a filename based on index and prompt
          const safePrompt = imgData.prompt.substring(0, 20)
            .replace(/[^a-z0-9]/gi, '_')
            .toLowerCase();
          const filename = `image_${index+1}_${safePrompt}.png`;
          
          // Add file to zip
          zip.file(filename, blob);
          
          // Update button text with progress
          downloadBtn.textContent = `Processing ${index+1}/${images.length}`;
        });
    });
    
    // Wait for all downloads to complete
    await Promise.all(downloadPromises);
    
    // Generate zip file
    downloadBtn.textContent = 'Creating ZIP file...';
    const zipBlob = await zip.generateAsync({type: 'blob'});
    
    // Create download link and trigger download
    const downloadLink = document.createElement('a');
    downloadLink.href = URL.createObjectURL(zipBlob);
    downloadLink.download = zipFilename;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
    
    // Clean up
    URL.revokeObjectURL(downloadLink.href);
    
    // Reset button
    downloadBtn.textContent = originalText;
    downloadBtn.disabled = false;
    
  } catch (error) {
    console.error('Error downloading images:', error);
    alert('Failed to download images: ' + (error.message || 'Unknown error'));
    
    // Reset button on error
    const downloadBtn = document.getElementById('download-gallery-btn');
    if (downloadBtn) {
      downloadBtn.textContent = 'Download Gallery';
      downloadBtn.disabled = false;
    }
  }
}

// Function to dynamically load JSZip library
async function loadJSZip() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
    script.integrity = 'sha512-XMVd28F1oH/O71fzwBnV7HucLxVwtxf26XV8P4wPk26EDxuGZ91N8bsOttmnomcCD3CS5ZMRL50H0GgOHvegtg==';
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load JSZip library'));
    document.head.appendChild(script);
  });
}