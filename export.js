// Functions for exporting chat history and images
import { MAX_GALLERY_IMAGES } from './config.js';

// Variables to be initialized from chat.js
let userHistories = {};
let galleryImages = [];

// Initialize with references to the data structures
export function initExport(histories, images) {
  userHistories = histories;
  galleryImages = images;
}

// Generate chat history JSON for download
export function exportChatHistory() {
  // Create a JSON object containing all user histories
  const historyData = {
    timestamp: new Date().toISOString(),
    userHistories: userHistories,
    totalUsers: Object.keys(userHistories).length,
    totalMessages: Object.values(userHistories).reduce((total, messages) => total + messages.length, 0)
  };
  
  // Convert to JSON string
  const jsonString = JSON.stringify(historyData, null, 2);
  
  // Create download link
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `chat-history-${timestamp}.json`;
  
  // Create and trigger download
  createAndTriggerDownload(jsonString, filename, 'application/json');
  
  return Object.keys(userHistories).length; // Return number of users for status message
}

// Export all gallery images as a zip file
export async function exportGalleryImages() {
  // Check if any images exist
  if (!galleryImages || galleryImages.length === 0) {
    return 0;
  }
  
  try {
    // Import JSZip dynamically (loaded from CDN in index.html)
    const JSZip = window.JSZip;
    
    if (!JSZip) {
      console.error('JSZip library not available');
      throw new Error('Image export requires JSZip library');
    }
    
    // Create a new zip file
    const zip = new JSZip();
    
    // Create a folder for the images
    const imgFolder = zip.folder("generated-images");
    
    // Create a metadata.json file with image info
    const metadata = {
      exportDate: new Date().toISOString(),
      totalImages: galleryImages.length,
      images: galleryImages.map((img, index) => ({
        index,
        prompt: img.prompt,
        originalPrompt: img.originalPrompt,
        username: img.username,
        omittedWords: img.omittedWords || []
      }))
    };
    
    zip.file("metadata.json", JSON.stringify(metadata, null, 2));
    
    // Add each image as a file in the zip
    const downloadPromises = galleryImages.map(async (img, index) => {
      try {
        // Fetch the image
        const response = await fetch(img.url);
        if (!response.ok) throw new Error(`Failed to fetch image: ${response.status}`);
        
        // Get image as blob
        const blob = await response.blob();
        
        // Create sanitized filename with index, username and truncated prompt
        const safePrompt = img.prompt.replace(/[^a-z0-9]/gi, '_').substring(0, 30);
        const safeUsername = img.username.replace(/[^a-z0-9]/gi, '_');
        const filename = `${index+1}_${safeUsername}_${safePrompt}.${getExtensionFromMimeType(blob.type)}`;
        
        // Add to zip
        imgFolder.file(filename, blob);
        
        return true;
      } catch (error) {
        console.error(`Error adding image ${index} to zip:`, error);
        return false;
      }
    });
    
    // Wait for all images to be processed
    await Promise.all(downloadPromises);
    
    // Generate the zip file
    const zipBlob = await zip.generateAsync({type: 'blob'});
    
    // Create timestamp for filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `generated-images-${timestamp}.zip`;
    
    // Trigger download
    createAndTriggerDownload(zipBlob, filename, 'application/zip');
    
    return galleryImages.length; // Return number of images for status message
  } catch (error) {
    console.error('Error creating zip file:', error);
    throw error;
  }
}

// Helper function to create and trigger a download
function createAndTriggerDownload(content, filename, mimeType) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  
  document.body.appendChild(link);
  link.click();
  
  // Clean up
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 100);
}

// Helper to get file extension from mime type
function getExtensionFromMimeType(mimeType) {
  switch(mimeType) {
    case 'image/png': return 'png';
    case 'image/jpeg': return 'jpg';
    case 'image/webp': return 'webp';
    default: return 'png'; // Default to png
  }
}