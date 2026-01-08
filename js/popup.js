document.addEventListener('DOMContentLoaded', async () => {
  const captureFullBtn = document.getElementById('captureFullBtn');
  const captureSectionBtn = document.getElementById('captureSectionBtn');
  const formatBtns = document.querySelectorAll('.format-btn');
  const progressContainer = document.getElementById('progressContainer');
  const progressFill = document.getElementById('progressFill');
  const progressText = document.getElementById('progressText');

  // Load saved settings
  const settings = await chrome.storage.local.get({
    format: 'png'
  });

  // Set active format button
  formatBtns.forEach(btn => {
    if (btn.dataset.format === settings.format) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  // Format toggle
  formatBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      formatBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      chrome.storage.local.set({ format: btn.dataset.format });
    });
  });

  // Listen for progress updates from background
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'captureProgress') {
      progressFill.style.width = message.progress + '%';
      progressText.textContent = message.text || 'Capturing...';
    }
  });

  // Get current format
  function getSettings() {
    const activeFormat = document.querySelector('.format-btn.active');
    return {
      format: activeFormat ? activeFormat.dataset.format : 'png',
      quality: 100,
      openEditor: true
    };
  }

  // Capture full page
  captureFullBtn.addEventListener('click', async () => {
    await startCapture('full');
  });

  // Capture section
  captureSectionBtn.addEventListener('click', async () => {
    await startCapture('section');
  });

  async function startCapture(mode) {
    try {
      captureFullBtn.disabled = true;
      captureSectionBtn.disabled = true;

      // Get the current tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      if (!tab) {
        throw new Error('No active tab found');
      }

      // Check if we can capture this tab
      if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://')) {
        throw new Error('Cannot capture browser pages. Please navigate to a website.');
      }

      if (mode === 'section') {
        // Close popup and start section selection on the page
        chrome.runtime.sendMessage({
          type: 'startSectionCapture',
          tabId: tab.id,
          settings: getSettings()
        });
        window.close();
      } else {
        // Full page capture
        progressContainer.style.display = 'block';
        progressFill.style.width = '0%';
        progressText.textContent = 'Starting capture...';

        chrome.runtime.sendMessage({
          type: 'startCapture',
          tabId: tab.id,
          settings: getSettings()
        });

        // Close popup after a short delay
        setTimeout(() => {
          window.close();
        }, 500);
      }

    } catch (error) {
      progressContainer.style.display = 'none';
      captureFullBtn.disabled = false;
      captureSectionBtn.disabled = false;
      alert('Error: ' + error.message);
    }
  }
});
