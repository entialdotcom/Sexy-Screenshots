# ScreenCapture Pro

A powerful Chrome extension for capturing full-page and section screenshots with a built-in annotation editor. Export your captures to PNG or PDF with professional editing tools.

## Features

### Capture Modes
- **Full Page Capture** - Automatically scrolls and stitches together entire web pages, handling fixed/sticky elements intelligently
- **Section Capture** - Click and drag to select any rectangular area of the page

### Built-in Editor
Once captured, screenshots open in a full-featured editor with:

**Drawing Tools**
- Freehand pen/brush
- Straight lines
- Arrows with auto-generated arrowheads

**Shapes**
- Rectangle, Square, Circle, Ellipse, Triangle, Star
- Both outlined and filled variants for each shape

**Annotation Tools**
- Text with customizable font family, size, weight (bold), and style (italic)
- Emoji stamps with adjustable size
- Highlighter with multiple color options (yellow, green, blue, pink, orange)
- Blur tool for redacting sensitive information

**Editing Features**
- Crop tool with resizable handles
- Color picker for all drawing tools
- Adjustable stroke width/size
- Undo/Redo support (up to 50 history states)
- Reset to original image

### Export Options
- **PNG** - High-quality lossless image format
- **PDF** - Document format with automatic orientation

### Keyboard Shortcuts
- `Alt+Shift+P` - Quick capture full page
- `Ctrl/Cmd+Z` - Undo
- `Ctrl/Cmd+Y` or `Ctrl/Cmd+Shift+Z` - Redo
- `Ctrl/Cmd+S` - Save as PNG
- `V` - Select tool
- `C` - Crop
- `D` - Draw
- `L` - Line
- `A` - Arrow
- `R` - Rectangle
- `E` - Ellipse
- `T` - Text
- `H` - Highlight
- `B` - Blur

## Installation

1. Download or clone this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" in the top right
4. Click "Load unpacked" and select the extension folder
5. The ScreenCapture Pro icon will appear in your toolbar

## Usage

1. Navigate to any web page you want to capture
2. Click the ScreenCapture Pro icon in the toolbar
3. Choose **Full Page** or **Section** capture
4. Select your preferred export format (PNG or PDF)
5. Edit your screenshot in the built-in editor
6. Download your annotated screenshot

## Technical Details

- Manifest Version 3 compatible
- Handles high-DPI/Retina displays with proper scaling
- Automatically hides fixed/sticky navigation elements during full-page capture
- Restores scroll position after capture completes

## Permissions

- `activeTab` - Access to the current tab for capturing
- `scripting` - Inject capture scripts into pages
- `storage` - Save user preferences and temporary capture data
- `downloads` - Save exported images and PDFs
- `notifications` - Display capture completion notifications

## License

MIT License - see [LICENSE](LICENSE) for details.

---

Made with Love + Code by [Ential](https://ential.com)