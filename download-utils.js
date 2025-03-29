import jszip from 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm';

// Prepare chat history for download
export function prepareChatHistory(userHistories) {
  let chatLog = "CHAT HISTORY\n\n";
  
  // Process each user's messages
  Object.entries(userHistories).forEach(([username, messages]) => {
    chatLog += `=== ${username} ===\n`;
    
    messages.forEach(msg => {
      chatLog += `[${msg.timestamp}] ${msg.message}\n`;
      
      // Add details about filtered prompts if applicable
      if (msg.type === 'image' && msg.wasFiltered) {
        if (msg.filteredMessage) {
          chatLog += `  -> Filtered to: ${msg.filteredMessage}\n`;
        }
        if (msg.omittedWords && msg.omittedWords.length > 0) {
          chatLog += `  -> Omitted words: ${msg.omittedWords.join(', ')}\n`;
        }
      }
    });
    
    chatLog += "\n";
  });
  
  return chatLog;
}

// Download all images and chat history as a zip file
export async function downloadAllContent(galleryImages, userHistories) {
  try {
    const zip = new jszip();
    const imgFolder = zip.folder("images");
    const chatLog = prepareChatHistory(userHistories);
    
    // Add chat history as text file
    zip.file("chat_history.txt", chatLog);
    
    // Add all images
    const fetchPromises = galleryImages.map(async (img, index) => {
      try {
        // Try with original URL first
        let response = await fetch(img.url);
        
        // If CORS error or other failure, try alternate proxies
        if (!response.ok) {
          console.log(`Trying CORS proxy for image ${index+1}`);
          // Try CORS proxies as fallbacks (multiple options)
          const corsProxies = [
            `https://corsproxy.io/?${encodeURIComponent(img.url)}`,
            `https://cors-anywhere.herokuapp.com/${img.url}`,
            `https://api.allorigins.win/raw?url=${encodeURIComponent(img.url)}`
          ];
          
          for (const proxyUrl of corsProxies) {
            try {
              response = await fetch(proxyUrl);
              if (response.ok) {
                console.log(`Successfully retrieved image via proxy: ${proxyUrl}`);
                break;
              }
            } catch (proxyError) {
              console.warn(`Proxy fetch failed: ${proxyError.message}`);
              // Continue to next proxy
            }
          }
        }
        
        // If still not OK after trying proxies, throw error
        if (!response.ok) throw new Error(`Failed to fetch image: ${response.status}`);
        
        const blob = await response.blob();
        
        // Verify we got valid image data
        if (blob.size < 100) {
          throw new Error(`Retrieved image is too small (${blob.size} bytes)`);
        }
        
        // Use descriptive filenames with index to ensure uniqueness
        const safeUsername = img.username.replace(/[^a-z0-9]/gi, '_').substring(0, 20);
        const filename = `image_${index+1}_${safeUsername}.png`;
        
        imgFolder.file(filename, blob);
        
        // Create a metadata file for each image with prompt information
        const metadata = `Prompt: "${img.prompt}"\n` +
                        `User: ${img.username}\n` +
                        (img.originalPrompt ? `Original prompt: "${img.originalPrompt}"\n` : '') +
                        (img.omittedWords && img.omittedWords.length > 0 ? 
                         `Omitted words: ${img.omittedWords.join(', ')}\n` : '');
        
        imgFolder.file(`${filename}.txt`, metadata);
        
        return true;
      } catch (error) {
        console.error(`Error processing image ${index}:`, error);
        // Add error info file instead of failing the whole download
        const errorFilename = `image_${index+1}_error.txt`;
        imgFolder.file(errorFilename, 
          `Error downloading image:\n` +
          `URL: ${img.url}\n` +
          `Prompt: "${img.prompt}"\n` +
          `User: ${img.username}\n` +
          `Error: ${error.message || "Unknown error"}\n`
        );
        return false;
      }
    });
    
    // Wait for all image fetches to complete
    await Promise.all(fetchPromises);
    
    // Generate the zip file
    const content = await zip.generateAsync({
      type: "blob",
      compression: "DEFLATE",
      compressionOptions: { level: 6 }
    });
    
    // Create download link
    const url = URL.createObjectURL(content);
    const link = document.createElement("a");
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
    link.href = url;
    link.download = `twitch-images-${timestamp}.zip`;
    document.body.appendChild(link);
    link.click();
    
    // Clean up
    setTimeout(() => {
      URL.revokeObjectURL(url);
      document.body.removeChild(link);
    }, 100);
    
    return true;
  } catch (error) {
    console.error("Error creating zip file:", error);
    return false;
  }
}