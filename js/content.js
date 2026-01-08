// Content script for ScreenCapture Pro
// This script is injected into pages to help with full page capture

(function() {
  // Get page dimensions and viewport info
  function getPageInfo() {
    const body = document.body;
    const html = document.documentElement;

    // Calculate full page dimensions
    const fullWidth = Math.max(
      body.scrollWidth || 0,
      body.offsetWidth || 0,
      html.clientWidth || 0,
      html.scrollWidth || 0,
      html.offsetWidth || 0
    );

    const fullHeight = Math.max(
      body.scrollHeight || 0,
      body.offsetHeight || 0,
      html.clientHeight || 0,
      html.scrollHeight || 0,
      html.offsetHeight || 0
    );

    // Get viewport dimensions
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Get current scroll position
    const scrollX = window.scrollX || window.pageXOffset;
    const scrollY = window.scrollY || window.pageYOffset;

    // Get device pixel ratio for high DPI screens
    const devicePixelRatio = window.devicePixelRatio || 1;

    return {
      fullWidth,
      fullHeight,
      viewportWidth,
      viewportHeight,
      scrollX,
      scrollY,
      devicePixelRatio
    };
  }

  // Scroll to a specific position
  function scrollTo(x, y) {
    window.scrollTo(x, y);
    return new Promise(resolve => {
      // Wait for scroll to complete
      setTimeout(resolve, 100);
    });
  }

  // Hide fixed/sticky elements during capture
  function hideFixedElements() {
    const fixedElements = [];
    const allElements = document.querySelectorAll('*');

    allElements.forEach(el => {
      const style = getComputedStyle(el);
      if (style.position === 'fixed' || style.position === 'sticky') {
        fixedElements.push({
          element: el,
          originalVisibility: el.style.visibility
        });
        el.style.visibility = 'hidden';
      }
    });

    return fixedElements;
  }

  // Restore fixed/sticky elements after capture
  function restoreFixedElements(fixedElements) {
    fixedElements.forEach(({ element, originalVisibility }) => {
      element.style.visibility = originalVisibility;
    });
  }

  // Store original scroll position
  let originalScrollX = 0;
  let originalScrollY = 0;

  // Message handler
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message.type) {
      case 'getPageInfo':
        sendResponse(getPageInfo());
        break;

      case 'scrollTo':
        scrollTo(message.x, message.y).then(() => {
          sendResponse({ success: true });
        });
        return true; // Indicates async response

      case 'saveScrollPosition':
        originalScrollX = window.scrollX || window.pageXOffset;
        originalScrollY = window.scrollY || window.pageYOffset;
        sendResponse({ success: true });
        break;

      case 'restoreScrollPosition':
        window.scrollTo(originalScrollX, originalScrollY);
        sendResponse({ success: true });
        break;

      case 'hideFixedElements':
        const hiddenElements = hideFixedElements();
        // Store reference for later restoration
        window.__screenCapturePro_hiddenElements = hiddenElements;
        sendResponse({ count: hiddenElements.length });
        break;

      case 'restoreFixedElements':
        if (window.__screenCapturePro_hiddenElements) {
          restoreFixedElements(window.__screenCapturePro_hiddenElements);
          delete window.__screenCapturePro_hiddenElements;
        }
        sendResponse({ success: true });
        break;

      case 'prepareCapture':
        // Store scroll position and hide fixed elements
        originalScrollX = window.scrollX || window.pageXOffset;
        originalScrollY = window.scrollY || window.pageYOffset;
        const hidden = hideFixedElements();
        window.__screenCapturePro_hiddenElements = hidden;

        // Scroll to top
        window.scrollTo(0, 0);

        setTimeout(() => {
          sendResponse({
            success: true,
            pageInfo: getPageInfo(),
            hiddenCount: hidden.length
          });
        }, 200);
        return true;

      case 'finishCapture':
        // Restore everything
        if (window.__screenCapturePro_hiddenElements) {
          restoreFixedElements(window.__screenCapturePro_hiddenElements);
          delete window.__screenCapturePro_hiddenElements;
        }
        window.scrollTo(originalScrollX, originalScrollY);
        sendResponse({ success: true });
        break;

      case 'startSectionSelect':
        startSectionSelection(message.settings);
        sendResponse({ success: true });
        break;

      default:
        sendResponse({ error: 'Unknown message type' });
    }
  });

  // Section selection functionality
  function startSectionSelection(settings) {
    // Remove any existing overlay
    const existing = document.getElementById('screencapture-pro-overlay');
    if (existing) existing.remove();

    // Create overlay
    const overlay = document.createElement('div');
    overlay.id = 'screencapture-pro-overlay';
    overlay.innerHTML = `
      <style>
        #screencapture-pro-overlay {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          background: rgba(0, 0, 0, 0.3);
          z-index: 2147483647;
          cursor: crosshair;
          font-family: -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif;
        }
        #screencapture-pro-selection {
          position: absolute;
          border: 2px solid #D95030;
          background: rgba(217, 80, 48, 0.1);
          box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.4);
          display: none;
        }
        #screencapture-pro-instructions {
          position: absolute;
          top: 20px;
          left: 50%;
          transform: translateX(-50%);
          background: #F7F6F3;
          color: #2C2C2C;
          padding: 10px 20px;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 500;
          box-shadow: 0 4px 12px rgba(0,0,0,0.15);
          pointer-events: none;
        }
        #screencapture-pro-instructions kbd {
          background: #E5E4E1;
          padding: 2px 6px;
          border-radius: 4px;
          font-size: 11px;
          margin-left: 4px;
        }
        #screencapture-pro-selection {
          pointer-events: none;
        }
        #screencapture-pro-dimensions {
          position: absolute;
          background: #2C2C2C;
          color: white;
          padding: 4px 8px;
          border-radius: 4px;
          font-size: 11px;
          font-weight: 500;
          pointer-events: none;
          display: none;
        }
      </style>
      <div id="screencapture-pro-instructions">
        Click and drag to select area <kbd>ESC</kbd> to cancel
      </div>
      <div id="screencapture-pro-selection"></div>
      <div id="screencapture-pro-dimensions"></div>
    `;

    document.body.appendChild(overlay);

    const selection = document.getElementById('screencapture-pro-selection');
    const dimensions = document.getElementById('screencapture-pro-dimensions');
    const instructions = document.getElementById('screencapture-pro-instructions');

    let isSelecting = false;
    let startX = 0;
    let startY = 0;

    function updateSelection(e) {
      const currentX = e.clientX;
      const currentY = e.clientY;

      const left = Math.min(startX, currentX);
      const top = Math.min(startY, currentY);
      const width = Math.abs(currentX - startX);
      const height = Math.abs(currentY - startY);

      selection.style.left = left + 'px';
      selection.style.top = top + 'px';
      selection.style.width = width + 'px';
      selection.style.height = height + 'px';

      // Update dimensions display
      dimensions.textContent = `${width} × ${height}`;
      dimensions.style.left = (left + width + 10) + 'px';
      dimensions.style.top = (top + height + 10) + 'px';
      dimensions.style.display = 'block';
    }

    function onMouseDown(e) {
      e.preventDefault();
      isSelecting = true;
      startX = e.clientX;
      startY = e.clientY;
      selection.style.display = 'block';
      instructions.style.display = 'none';
      updateSelection(e);
    }

    function onMouseMove(e) {
      if (isSelecting) {
        updateSelection(e);
      }
    }

    function onMouseUp(e) {
      if (isSelecting) {
        isSelecting = false;

        const rect = selection.getBoundingClientRect();

        // Minimum size check
        if (rect.width < 10 || rect.height < 10) {
          cleanup();
          return;
        }

        // Store the rect info before cleanup
        const captureRect = {
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
          devicePixelRatio: window.devicePixelRatio || 1
        };

        // Remove overlay FIRST, then wait for repaint before capturing
        cleanup();

        // Wait for the overlay to be fully removed and page to repaint
        requestAnimationFrame(() => {
          setTimeout(() => {
            chrome.runtime.sendMessage({
              type: 'captureSectionArea',
              rect: captureRect,
              settings: settings
            });
          }, 50);
        });
      }
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        cleanup();
      }
    }

    function cleanup() {
      overlay.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
    }

    overlay.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('keydown', onKeyDown);
  }
})();
