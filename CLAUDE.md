# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

ScreenCapture Pro is a Chrome extension (Manifest V3) for capturing full-page and section screenshots with a built-in annotation editor. Users can capture pages, annotate with drawing tools, shapes, text, blur, and export to PNG or PDF.

## Development

This is a vanilla JavaScript Chrome extension with no build process. To develop:

1. Load the extension in Chrome: `chrome://extensions/` → Enable "Developer mode" → "Load unpacked" → select this folder
2. After code changes, click the refresh icon on the extension card in `chrome://extensions/`
3. For content script changes, also refresh the target web page

## Architecture

**Extension Components:**
- `manifest.json` - Extension configuration (Manifest V3)
- `js/background.js` - Service worker handling capture orchestration, image stitching, and message routing between components
- `js/content.js` - Content script injected into pages for scroll control, fixed element hiding, and section selection UI
- `js/popup.js` - Popup UI controller for initiating captures
- `js/editor.js` - Full annotation editor (`ScreenCaptureEditor` class) with canvas-based drawing, shapes, text, blur, crop, and undo/redo

**Message Flow:**
1. Popup sends `startCapture` or `startSectionCapture` to background
2. Background injects content script and orchestrates capture via messages (`prepareCapture`, `scrollTo`, `finishCapture`)
3. Background stitches screenshots using `OffscreenCanvas` and stores result in `chrome.storage.local`
4. Editor loads image from storage and provides annotation tools

**Key Implementation Details:**
- Full-page capture works by scrolling viewport, capturing each section, then stitching with `OffscreenCanvas`
- Fixed/sticky elements are hidden during capture to prevent duplicate rendering
- Device pixel ratio is handled throughout for Retina display support
- Section capture overlays a selection UI directly on the page via content script
