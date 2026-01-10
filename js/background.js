// Background service worker for ScreenCapture Pro

// Store captured screenshots
let capturedScreenshots = [];
let captureSettings = {};

// Listen for keyboard shortcut
chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'capture-full-page') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      const settings = await chrome.storage.local.get({
        format: 'png',
        quality: 92,
        openEditor: true
      });
      startCapture(tab.id, settings);
    }
  }
});

// Listen for messages from popup and content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'startCapture') {
    startCapture(message.tabId, message.settings);
    return true;
  } else if (message.type === 'startSectionCapture') {
    startSectionCapture(message.tabId, message.settings);
    return true;
  } else if (message.type === 'captureSectionArea') {
    captureSectionArea(sender.tab.id, message.rect, message.settings);
    return true;
  }
});

// Start section capture mode
async function startSectionCapture(tabId, settings) {
  try {
    await ensureContentScript(tabId);
    await sendToContent(tabId, { type: 'startSectionSelect', settings });
  } catch (error) {
    console.error('Section capture error:', error);
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon48.png',
      title: 'Capture Failed',
      message: error.message || 'Failed to start section capture.'
    });
  }
}

// Capture a specific section of the visible viewport
async function captureSectionArea(tabId, rect, settings) {
  try {
    // Capture the visible tab
    const screenshot = await captureVisibleTab();

    // Crop to the selected region
    const croppedImage = await cropScreenshot(screenshot, rect);

    // Store the result
    await chrome.storage.local.set({
      capturedImage: croppedImage,
      captureTime: Date.now(),
      pageTitle: (await chrome.tabs.get(tabId)).title || 'screenshot',
      settings: settings
    });

    // Open editor or download
    if (settings.openEditor) {
      chrome.tabs.create({
        url: chrome.runtime.getURL('editor.html')
      });
    } else {
      downloadImage(croppedImage, settings);
    }
  } catch (error) {
    console.error('Section capture error:', error);
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon48.png',
      title: 'Capture Failed',
      message: error.message || 'Failed to capture section.'
    });
  }
}

// Crop screenshot to selected region
async function cropScreenshot(dataUrl, rect) {
  const blob = await dataUrlToBlob(dataUrl);
  const img = await createImageBitmap(blob);

  // Account for device pixel ratio
  const dpr = rect.devicePixelRatio || 1;
  const x = Math.round(rect.x * dpr);
  const y = Math.round(rect.y * dpr);
  const width = Math.round(rect.width * dpr);
  const height = Math.round(rect.height * dpr);

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');

  ctx.drawImage(img, x, y, width, height, 0, 0, width, height);
  img.close();

  const resultBlob = await canvas.convertToBlob({ type: 'image/png' });
  return await blobToDataUrl(resultBlob);
}

// Verify content script is available, inject if missing
async function ensureContentScript(tabId) {
  try {
    // Try to ping the content script
    await chrome.tabs.sendMessage(tabId, { type: 'getPageInfo' });
  } catch (e) {
    // Content script not available - try to inject it
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ['js/content.js']
      });
      // Wait a moment for the script to initialize
      await new Promise(resolve => setTimeout(resolve, 100));
      // Verify it's now available
      await chrome.tabs.sendMessage(tabId, { type: 'getPageInfo' });
    } catch (injectError) {
      console.error('Failed to inject content script:', injectError);
      throw new Error('Cannot capture this page. Please try a different website.');
    }
  }
}

// Send message to content script and wait for response
function sendToContent(tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

// Capture visible tab
function captureVisibleTab() {
  return new Promise((resolve, reject) => {
    chrome.tabs.captureVisibleTab(null, { format: 'png' }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(dataUrl);
      }
    });
  });
}

// Update progress
function updateProgress(progress, text) {
  chrome.runtime.sendMessage({
    type: 'captureProgress',
    progress,
    text
  }).catch(() => {
    // Popup might be closed, ignore
  });
}

// Main capture function
async function startCapture(tabId, settings) {
  captureSettings = settings;
  capturedScreenshots = [];

  try {
    updateProgress(5, 'Preparing page...');

    // Ensure content script is loaded
    await ensureContentScript(tabId);

    // Prepare the page for capture
    const prepareResult = await sendToContent(tabId, { type: 'prepareCapture' });
    const pageInfo = prepareResult.pageInfo;

    updateProgress(10, 'Analyzing page dimensions...');

    const { fullWidth, fullHeight, viewportWidth, viewportHeight, devicePixelRatio } = pageInfo;

    // Calculate number of screenshots needed
    const cols = Math.ceil(fullWidth / viewportWidth);
    const rows = Math.ceil(fullHeight / viewportHeight);
    const totalCaptures = cols * rows;

    updateProgress(15, `Capturing ${totalCaptures} sections...`);

    // Capture each section
    let captureIndex = 0;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = col * viewportWidth;
        const y = row * viewportHeight;

        // Scroll to position
        await sendToContent(tabId, { type: 'scrollTo', x, y });

        // Wait for rendering and to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 350));

        // Capture the visible area
        const screenshot = await captureVisibleTab();

        capturedScreenshots.push({
          dataUrl: screenshot,
          x,
          y,
          width: viewportWidth,
          height: viewportHeight
        });

        captureIndex++;
        const progress = 15 + (captureIndex / totalCaptures) * 60;
        updateProgress(progress, `Captured ${captureIndex} of ${totalCaptures} sections`);
      }
    }

    updateProgress(80, 'Stitching images...');

    // Restore the page
    await sendToContent(tabId, { type: 'finishCapture' });

    // Stitch images together
    const stitchedImage = await stitchImages(
      capturedScreenshots,
      fullWidth,
      fullHeight,
      viewportWidth,
      viewportHeight,
      devicePixelRatio
    );

    updateProgress(95, 'Finishing up...');

    // Store the result
    await chrome.storage.local.set({
      capturedImage: stitchedImage,
      captureTime: Date.now(),
      pageTitle: (await chrome.tabs.get(tabId)).title || 'screenshot',
      settings: captureSettings
    });

    updateProgress(100, 'Done!');

    // Open editor or download directly
    if (settings.openEditor) {
      chrome.tabs.create({
        url: chrome.runtime.getURL('editor.html')
      });
    } else {
      // Direct download
      downloadImage(stitchedImage, settings);
    }

  } catch (error) {
    console.error('Capture error:', error);
    // Try to restore the page
    try {
      await sendToContent(tabId, { type: 'finishCapture' });
    } catch (e) {
      // Ignore
    }
    // Show error notification
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon48.png',
      title: 'Capture Failed',
      message: error.message || 'An error occurred while capturing the page.'
    });
  }
}

// Convert data URL to blob for createImageBitmap
async function dataUrlToBlob(dataUrl) {
  const response = await fetch(dataUrl);
  return await response.blob();
}

// Stitch images together using OffscreenCanvas and createImageBitmap
async function stitchImages(screenshots, fullWidth, fullHeight, viewportWidth, viewportHeight, devicePixelRatio) {
  // Create canvas
  const canvas = new OffscreenCanvas(
    Math.round(fullWidth * devicePixelRatio),
    Math.round(fullHeight * devicePixelRatio)
  );
  const ctx = canvas.getContext('2d');

  // Load and draw each screenshot
  for (const screenshot of screenshots) {
    // Convert data URL to blob, then create ImageBitmap
    const blob = await dataUrlToBlob(screenshot.dataUrl);
    const img = await createImageBitmap(blob);

    // Calculate the actual position and size to draw
    const drawX = Math.round(screenshot.x * devicePixelRatio);
    const drawY = Math.round(screenshot.y * devicePixelRatio);

    // Calculate how much of this screenshot to use (handle edges)
    const remainingWidth = Math.round(Math.min(viewportWidth, fullWidth - screenshot.x) * devicePixelRatio);
    const remainingHeight = Math.round(Math.min(viewportHeight, fullHeight - screenshot.y) * devicePixelRatio);

    ctx.drawImage(
      img,
      0, 0, remainingWidth, remainingHeight,
      drawX, drawY, remainingWidth, remainingHeight
    );

    // Close the ImageBitmap to free memory
    img.close();
  }

  // Convert to data URL
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return await blobToDataUrl(blob);
}

// Convert blob to data URL
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// Download image directly
async function downloadImage(dataUrl, settings) {
  const format = settings.format || 'png';

  if (format === 'pdf') {
    // PDF export is handled in the editor
    chrome.tabs.create({
      url: chrome.runtime.getURL('editor.html') + '?download=pdf'
    });
  } else {
    const filename = `screenshot-${Date.now()}.png`;
    chrome.downloads.download({
      url: dataUrl,
      filename: filename,
      saveAs: true
    });
  }
}
