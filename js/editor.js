// ScreenCapture Pro - Editor
class ScreenCaptureEditor {
  constructor() {
    this.canvas = document.getElementById('mainCanvas');
    this.overlay = document.getElementById('overlayCanvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.overlayCtx = this.overlay.getContext('2d');
    this.container = document.getElementById('canvasContainer');

    this.image = null;
    this.originalImage = null;
    this.currentTool = 'select';
    this.color = '#D95030';
    this.strokeWidth = 3;
    this.fontFamily = 'Inter';
    this.fontSize = 24;
    this.fontWeight = 'normal';
    this.fontStyle = 'normal'; // 'normal' or 'italic'
    this.currentShape = 'rectangle';
    this.shapeFilled = false;
    this.highlightColor = '#FFFF00'; // Default yellow
    this.currentEmoji = '😊';
    this.emojiSize = 29; // 20 + (3 * 3), matches default stroke width
    this.isDrawing = false;
    this.startX = 0;
    this.startY = 0;

    // History for undo/redo
    this.history = [];
    this.historyIndex = -1;
    this.maxHistory = 50;

    // Annotations storage
    this.annotations = [];

    // Crop state
    this.cropRect = { x: 0, y: 0, width: 0, height: 0 };
    this.isCropping = false;
    this.cropHandle = null;

    // Drawing state
    this.currentPath = [];

    this.init();
  }

  async init() {
    await this.loadImage();
    this.setupEventListeners();
    this.saveToHistory();
  }

  async loadImage() {
    try {
      const data = await chrome.storage.local.get(['capturedImage', 'pageTitle']);

      if (!data.capturedImage) {
        alert('No screenshot found. Please capture a page first.');
        return;
      }

      this.pageTitle = data.pageTitle || 'screenshot';

      // Load image
      this.image = new Image();
      await new Promise((resolve, reject) => {
        this.image.onload = resolve;
        this.image.onerror = reject;
        this.image.src = data.capturedImage;
      });

      // Store original
      this.originalImage = this.image;

      // Set canvas size
      this.resizeCanvas();
      this.draw();

      // Update status
      document.getElementById('imageSize').textContent =
        `${this.image.width} x ${this.image.height}px`;

    } catch (error) {
      console.error('Error loading image:', error);
      alert('Failed to load the captured screenshot.');
    }
  }

  resizeCanvas() {
    // Calculate display size (fit in viewport with padding)
    const maxWidth = window.innerWidth - 100;
    const maxHeight = window.innerHeight - 180;

    let scale = 1;
    if (this.image.width > maxWidth || this.image.height > maxHeight) {
      scale = Math.min(maxWidth / this.image.width, maxHeight / this.image.height);
    }

    const displayWidth = this.image.width * scale;
    const displayHeight = this.image.height * scale;

    // Set canvas to actual image size (for quality)
    this.canvas.width = this.image.width;
    this.canvas.height = this.image.height;
    this.overlay.width = this.image.width;
    this.overlay.height = this.image.height;

    // Set display size
    this.canvas.style.width = displayWidth + 'px';
    this.canvas.style.height = displayHeight + 'px';
    this.overlay.style.width = displayWidth + 'px';
    this.overlay.style.height = displayHeight + 'px';

    this.container.style.width = displayWidth + 'px';
    this.container.style.height = displayHeight + 'px';

    this.displayScale = scale;
    document.getElementById('zoomLevel').textContent = Math.round(scale * 100) + '%';
  }

  draw() {
    // Clear canvas
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Draw image
    if (this.image) {
      this.ctx.drawImage(this.image, 0, 0);
    }

    // Draw annotations
    this.drawAnnotations();
  }

  drawAnnotations() {
    for (const annotation of this.annotations) {
      this.drawAnnotation(annotation);
    }
  }

  drawAnnotation(annotation, ctx = this.ctx) {
    ctx.save();
    ctx.strokeStyle = annotation.color;
    ctx.fillStyle = annotation.color;
    ctx.lineWidth = annotation.strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    switch (annotation.type) {
      case 'draw':
        if (annotation.points.length > 1) {
          ctx.beginPath();
          ctx.moveTo(annotation.points[0].x, annotation.points[0].y);
          for (let i = 1; i < annotation.points.length; i++) {
            ctx.lineTo(annotation.points[i].x, annotation.points[i].y);
          }
          ctx.stroke();
        }
        break;

      case 'line':
        ctx.beginPath();
        ctx.moveTo(annotation.x, annotation.y);
        ctx.lineTo(annotation.x + annotation.width, annotation.y + annotation.height);
        ctx.stroke();
        break;

      case 'rectangle':
        ctx.strokeRect(annotation.x, annotation.y, annotation.width, annotation.height);
        break;

      case 'rectangle-filled':
        ctx.fillRect(annotation.x, annotation.y, annotation.width, annotation.height);
        break;

      case 'square':
        const squareSize = Math.min(Math.abs(annotation.width), Math.abs(annotation.height));
        const sqW = annotation.width >= 0 ? squareSize : -squareSize;
        const sqH = annotation.height >= 0 ? squareSize : -squareSize;
        ctx.strokeRect(annotation.x, annotation.y, sqW, sqH);
        break;

      case 'square-filled':
        const squareSizeF = Math.min(Math.abs(annotation.width), Math.abs(annotation.height));
        const sqWF = annotation.width >= 0 ? squareSizeF : -squareSizeF;
        const sqHF = annotation.height >= 0 ? squareSizeF : -squareSizeF;
        ctx.fillRect(annotation.x, annotation.y, sqWF, sqHF);
        break;

      case 'circle':
        const radius = Math.min(Math.abs(annotation.width), Math.abs(annotation.height)) / 2;
        ctx.beginPath();
        ctx.arc(
          annotation.x + (annotation.width >= 0 ? radius : -radius),
          annotation.y + (annotation.height >= 0 ? radius : -radius),
          radius, 0, Math.PI * 2
        );
        ctx.stroke();
        break;

      case 'circle-filled':
        const radiusF = Math.min(Math.abs(annotation.width), Math.abs(annotation.height)) / 2;
        ctx.beginPath();
        ctx.arc(
          annotation.x + (annotation.width >= 0 ? radiusF : -radiusF),
          annotation.y + (annotation.height >= 0 ? radiusF : -radiusF),
          radiusF, 0, Math.PI * 2
        );
        ctx.fill();
        break;

      case 'triangle':
        this.drawTriangle(ctx, annotation.x, annotation.y, annotation.width, annotation.height, false);
        break;

      case 'triangle-filled':
        this.drawTriangle(ctx, annotation.x, annotation.y, annotation.width, annotation.height, true);
        break;

      case 'star':
        this.drawStar(ctx, annotation.x, annotation.y, annotation.width, annotation.height, false);
        break;

      case 'star-filled':
        this.drawStar(ctx, annotation.x, annotation.y, annotation.width, annotation.height, true);
        break;

      case 'ellipse':
        ctx.beginPath();
        ctx.ellipse(
          annotation.x + annotation.width / 2,
          annotation.y + annotation.height / 2,
          Math.abs(annotation.width / 2),
          Math.abs(annotation.height / 2),
          0, 0, Math.PI * 2
        );
        ctx.stroke();
        break;

      case 'ellipse-filled':
        ctx.beginPath();
        ctx.ellipse(
          annotation.x + annotation.width / 2,
          annotation.y + annotation.height / 2,
          Math.abs(annotation.width / 2),
          Math.abs(annotation.height / 2),
          0, 0, Math.PI * 2
        );
        ctx.fill();
        break;

      case 'arrow':
        this.drawArrow(ctx, annotation.x, annotation.y,
          annotation.x + annotation.width,
          annotation.y + annotation.height,
          annotation.strokeWidth);
        break;

      case 'text':
        ctx.font = `${annotation.fontStyle || 'normal'} ${annotation.fontWeight || 'normal'} ${annotation.fontSize}px ${annotation.fontFamily || 'Inter'}, sans-serif`;
        ctx.fillText(annotation.text, annotation.x, annotation.y);
        break;

      case 'emoji':
        ctx.font = `${annotation.size}px sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillText(annotation.emoji, annotation.x, annotation.y);
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'start';
        break;

      case 'highlight':
        ctx.globalAlpha = 0.3;
        ctx.fillRect(
          annotation.x,
          annotation.y,
          annotation.width,
          annotation.height
        );
        ctx.globalAlpha = 1;
        break;

      case 'blur':
        this.applyBlur(annotation);
        break;
    }

    ctx.restore();
  }

  drawArrow(ctx, fromX, fromY, toX, toY, width) {
    const headLength = Math.max(width * 4, 15);
    const angle = Math.atan2(toY - fromY, toX - fromX);

    // Draw line
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();

    // Draw arrowhead
    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(
      toX - headLength * Math.cos(angle - Math.PI / 6),
      toY - headLength * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      toX - headLength * Math.cos(angle + Math.PI / 6),
      toY - headLength * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();
  }

  drawTriangle(ctx, x, y, width, height, filled) {
    const x1 = x + width / 2;
    const y1 = y;
    const x2 = x + width;
    const y2 = y + height;
    const x3 = x;
    const y3 = y + height;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.closePath();

    if (filled) {
      ctx.fill();
    } else {
      ctx.stroke();
    }
  }

  drawStar(ctx, x, y, width, height, filled) {
    const cx = x + width / 2;
    const cy = y + height / 2;
    const outerRadius = Math.min(Math.abs(width), Math.abs(height)) / 2;
    const innerRadius = outerRadius * 0.4;
    const points = 5;

    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const radius = i % 2 === 0 ? outerRadius : innerRadius;
      const angle = (i * Math.PI / points) - Math.PI / 2;
      const px = cx + radius * Math.cos(angle);
      const py = cy + radius * Math.sin(angle);
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.closePath();

    if (filled) {
      ctx.fill();
    } else {
      ctx.stroke();
    }
  }

  applyBlur(annotation) {
    // Get image data for the region
    const x = Math.max(0, Math.floor(annotation.x));
    const y = Math.max(0, Math.floor(annotation.y));
    const w = Math.min(Math.ceil(annotation.width), this.canvas.width - x);
    const h = Math.min(Math.ceil(annotation.height), this.canvas.height - y);

    if (w <= 0 || h <= 0) return;

    const imageData = this.ctx.getImageData(x, y, w, h);
    const data = imageData.data;

    // Simple box blur
    const blurRadius = 10;
    const tempData = new Uint8ClampedArray(data);

    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        let r = 0, g = 0, b = 0, count = 0;

        for (let dy = -blurRadius; dy <= blurRadius; dy++) {
          for (let dx = -blurRadius; dx <= blurRadius; dx++) {
            const nx = px + dx;
            const ny = py + dy;
            if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
              const i = (ny * w + nx) * 4;
              r += tempData[i];
              g += tempData[i + 1];
              b += tempData[i + 2];
              count++;
            }
          }
        }

        const i = (py * w + px) * 4;
        data[i] = r / count;
        data[i + 1] = g / count;
        data[i + 2] = b / count;
      }
    }

    this.ctx.putImageData(imageData, x, y);
  }

  getCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / this.displayScale,
      y: (e.clientY - rect.top) / this.displayScale
    };
  }

  setupEventListeners() {
    // Tool selection
    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentTool = btn.dataset.tool;
        this.handleToolChange();
      });
    });

    // Color picker
    const colorPicker = document.getElementById('colorPicker');
    const colorPreview = document.getElementById('colorPreview');
    colorPicker.addEventListener('input', (e) => {
      this.color = e.target.value;
      colorPreview.style.background = e.target.value;
    });

    // Stroke width / Size
    const strokeWidth = document.getElementById('strokeWidth');
    const strokeWidthValue = document.getElementById('strokeWidthValue');
    strokeWidth.addEventListener('input', (e) => {
      this.strokeWidth = parseInt(e.target.value);
      this.emojiSize = 20 + (this.strokeWidth * 3); // Scale emoji size (26px to 80px)
      strokeWidthValue.textContent = e.target.value + 'px';
    });

    // Font options
    const fontFamily = document.getElementById('fontFamily');
    const fontSize = document.getElementById('fontSize');
    const fontWeightBtn = document.getElementById('fontWeightBtn');

    fontFamily.addEventListener('change', (e) => {
      this.fontFamily = e.target.value;
      // Update dropdown to show selected font
      fontFamily.style.fontFamily = `'${e.target.value}', sans-serif`;
    });

    fontSize.addEventListener('change', (e) => {
      this.fontSize = parseInt(e.target.value);
    });

    fontWeightBtn.addEventListener('click', () => {
      this.fontWeight = this.fontWeight === 'normal' ? 'bold' : 'normal';
      fontWeightBtn.classList.toggle('active', this.fontWeight === 'bold');
    });

    // Italic button
    const fontItalicBtn = document.getElementById('fontItalicBtn');
    fontItalicBtn.addEventListener('click', () => {
      this.fontStyle = this.fontStyle === 'normal' ? 'italic' : 'normal';
      fontItalicBtn.classList.toggle('active', this.fontStyle === 'italic');
    });

    // Shape dropdown buttons
    document.querySelectorAll('.shape-dropdown-content button').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const shape = btn.dataset.shape;
        const filled = btn.dataset.filled === 'true';

        this.currentShape = shape;
        this.shapeFilled = filled;
        this.currentTool = filled ? shape + '-filled' : shape;

        // Update active state on tool buttons
        document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
        const parentBtn = btn.closest('.shape-dropdown').querySelector('.tool-btn');
        parentBtn.classList.add('active');

        // Update the button icon to show selected shape
        this.updateShapeButtonIcon(parentBtn, shape, filled);

        this.handleToolChange();
      });
    });

    // Highlight color dropdown
    document.querySelectorAll('#highlightMenu button').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.highlightColor = btn.dataset.highlightColor;
        this.currentTool = 'highlight';

        // Update active state on tool buttons
        document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
        document.getElementById('highlightBtn').classList.add('active');

        // Update the highlight button to show selected color
        const swatch = btn.querySelector('.highlight-swatch');
        const highlightBtn = document.getElementById('highlightBtn');
        highlightBtn.style.color = this.highlightColor;

        this.handleToolChange();
      });
    });

    // Emoji dropdown
    document.querySelectorAll('#emojiMenu button').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.currentEmoji = btn.dataset.emoji;
        this.currentTool = 'emoji';

        // Update active state on tool buttons
        document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
        document.getElementById('emojiBtn').classList.add('active');

        // Update the emoji button to show selected emoji
        document.getElementById('emojiBtn').innerHTML = `<span style="font-size: 16px;">${this.currentEmoji}</span>`;

        this.handleToolChange();
      });
    });

    // Canvas events
    this.overlay.style.pointerEvents = 'auto';
    this.overlay.addEventListener('mousedown', (e) => this.onMouseDown(e));
    this.overlay.addEventListener('mousemove', (e) => this.onMouseMove(e));
    this.overlay.addEventListener('mouseup', (e) => this.onMouseUp(e));
    this.overlay.addEventListener('mouseleave', (e) => this.onMouseUp(e));

    // Undo/Redo
    document.getElementById('undoBtn').addEventListener('click', () => this.undo());
    document.getElementById('redoBtn').addEventListener('click', () => this.redo());

    // Reset
    document.getElementById('resetBtn').addEventListener('click', () => this.reset());

    // Export
    document.querySelectorAll('#exportDropdown button').forEach(btn => {
      btn.addEventListener('click', () => this.export(btn.dataset.format));
    });

    document.getElementById('downloadBtn').addEventListener('click', (e) => {
      e.stopPropagation();
    });

    // Crop controls
    document.getElementById('applyCrop').addEventListener('click', () => this.applyCrop());
    document.getElementById('cancelCrop').addEventListener('click', () => this.cancelCrop());

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => this.handleKeyboard(e));

    // Text input
    const textInput = document.getElementById('textInput');
    textInput.addEventListener('blur', () => this.finishTextInput());
    textInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.finishTextInput();
      }
      if (e.key === 'Escape') {
        textInput.style.display = 'none';
      }
    });

    // Window resize
    window.addEventListener('resize', () => {
      if (this.image) {
        this.resizeCanvas();
        this.draw();
      }
    });
  }

  handleToolChange() {
    const cropOverlay = document.getElementById('cropOverlay');
    const cropControls = document.getElementById('cropControls');
    const textInput = document.getElementById('textInput');
    const textOptions = document.getElementById('textOptions');
    const strokeOptions = document.getElementById('strokeOptions');

    textInput.style.display = 'none';

    // Show/hide options based on tool
    if (this.currentTool === 'text') {
      textOptions.style.display = 'flex';
      strokeOptions.style.display = 'none';
    } else if (this.currentTool === 'emoji') {
      textOptions.style.display = 'none';
      strokeOptions.style.display = 'flex';
      // Update label for emoji size
      document.querySelector('#strokeOptions label').textContent = 'Size:';
    } else {
      textOptions.style.display = 'none';
      strokeOptions.style.display = 'flex';
      document.querySelector('#strokeOptions label').textContent = 'Size:';
    }

    if (this.currentTool === 'crop') {
      this.initCrop();
      cropOverlay.style.display = 'block';
      cropControls.style.display = 'flex';
    } else {
      cropOverlay.style.display = 'none';
      cropControls.style.display = 'none';
    }
  }

  updateShapeButtonIcon(btn, shape, filled) {
    const icons = {
      rectangle: filled
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect x="3" y="5" width="18" height="14" rx="1"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="1"/></svg>',
      square: filled
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect x="3" y="3" width="18" height="18" rx="1"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="1"/></svg>',
      circle: filled
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="12" cy="12" r="9"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/></svg>',
      triangle: filled
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="12,3 22,21 2,21"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12,3 22,21 2,21"/></svg>',
      star: filled
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="12,2 15,9 22,9 17,14 19,21 12,17 5,21 7,14 2,9 9,9"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12,2 15,9 22,9 17,14 19,21 12,17 5,21 7,14 2,9 9,9"/></svg>'
    };
    btn.innerHTML = icons[shape] || icons.rectangle;
  }

  onMouseDown(e) {
    if (this.currentTool === 'crop') return;

    const coords = this.getCanvasCoords(e);
    this.isDrawing = true;
    this.startX = coords.x;
    this.startY = coords.y;

    if (this.currentTool === 'draw') {
      this.currentPath = [{ x: coords.x, y: coords.y }];
    } else if (this.currentTool === 'text') {
      this.showTextInput(coords.x, coords.y);
      this.isDrawing = false;
    } else if (this.currentTool === 'emoji') {
      // Place emoji immediately on click
      this.annotations.push({
        type: 'emoji',
        emoji: this.currentEmoji,
        x: coords.x,
        y: coords.y,
        size: this.emojiSize
      });
      this.draw();
      this.saveToHistory();
      this.isDrawing = false;
    }
  }

  onMouseMove(e) {
    if (!this.isDrawing) return;

    const coords = this.getCanvasCoords(e);

    // Clear overlay
    this.overlayCtx.clearRect(0, 0, this.overlay.width, this.overlay.height);

    if (this.currentTool === 'draw') {
      this.currentPath.push({ x: coords.x, y: coords.y });
      this.drawAnnotation({
        type: 'draw',
        points: this.currentPath,
        color: this.color,
        strokeWidth: this.strokeWidth
      }, this.overlayCtx);
    } else {
      const shapeTools = ['line', 'rectangle', 'rectangle-filled', 'square', 'square-filled',
        'circle', 'circle-filled', 'triangle', 'triangle-filled', 'star', 'star-filled',
        'ellipse', 'ellipse-filled', 'arrow', 'highlight', 'blur'];

      if (shapeTools.includes(this.currentTool)) {
        const width = coords.x - this.startX;
        const height = coords.y - this.startY;

        this.drawAnnotation({
          type: this.currentTool,
          x: this.startX,
          y: this.startY,
          width,
          height,
          color: this.currentTool === 'highlight' ? this.highlightColor : this.color,
          strokeWidth: this.strokeWidth
        }, this.overlayCtx);
      }
    }
  }

  onMouseUp(e) {
    if (!this.isDrawing) return;
    this.isDrawing = false;

    const coords = this.getCanvasCoords(e);

    // Create annotation
    let annotation = null;

    if (this.currentTool === 'draw' && this.currentPath.length > 1) {
      annotation = {
        type: 'draw',
        points: [...this.currentPath],
        color: this.color,
        strokeWidth: this.strokeWidth
      };
    } else {
      const shapeTools = ['line', 'rectangle', 'rectangle-filled', 'square', 'square-filled',
        'circle', 'circle-filled', 'triangle', 'triangle-filled', 'star', 'star-filled',
        'ellipse', 'ellipse-filled', 'arrow', 'highlight', 'blur'];

      if (shapeTools.includes(this.currentTool)) {
        const width = coords.x - this.startX;
        const height = coords.y - this.startY;

        if (Math.abs(width) > 5 || Math.abs(height) > 5) {
          annotation = {
            type: this.currentTool,
            x: this.startX,
            y: this.startY,
            width,
            height,
            color: this.currentTool === 'highlight' ? this.highlightColor : this.color,
            strokeWidth: this.strokeWidth
          };
        }
      }
    }

    if (annotation) {
      this.annotations.push(annotation);
      this.draw();
      this.saveToHistory();
    }

    // Clear overlay
    this.overlayCtx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    this.currentPath = [];
  }

  showTextInput(x, y) {
    const textInput = document.getElementById('textInput');

    // Position relative to the canvas container (not viewport)
    textInput.style.display = 'block';
    textInput.style.left = (x * this.displayScale) + 'px';
    textInput.style.top = (y * this.displayScale) + 'px';
    textInput.style.color = this.color;
    textInput.style.fontFamily = `'${this.fontFamily}', sans-serif`;
    textInput.style.fontSize = (this.fontSize * this.displayScale) + 'px';
    textInput.style.fontWeight = this.fontWeight;
    textInput.style.fontStyle = this.fontStyle;
    textInput.value = '';

    // Use setTimeout to ensure the element is visible before focusing
    setTimeout(() => {
      textInput.focus();
    }, 10);

    this.textPosition = { x, y };
  }

  finishTextInput() {
    const textInput = document.getElementById('textInput');
    const text = textInput.value.trim();

    if (text && this.textPosition) {
      this.annotations.push({
        type: 'text',
        text,
        x: this.textPosition.x,
        y: this.textPosition.y + this.fontSize, // Baseline adjustment
        color: this.color,
        fontSize: this.fontSize,
        fontFamily: this.fontFamily,
        fontWeight: this.fontWeight,
        fontStyle: this.fontStyle,
        strokeWidth: this.strokeWidth
      });

      this.draw();
      this.saveToHistory();
    }

    textInput.style.display = 'none';
    textInput.value = '';
    this.textPosition = null;
  }

  initCrop() {
    // Initialize crop area to full image
    this.cropRect = {
      x: this.canvas.width * 0.1,
      y: this.canvas.height * 0.1,
      width: this.canvas.width * 0.8,
      height: this.canvas.height * 0.8
    };
    this.updateCropArea();
    this.setupCropEvents();
  }

  updateCropArea() {
    const cropArea = document.getElementById('cropArea');
    cropArea.style.left = (this.cropRect.x * this.displayScale) + 'px';
    cropArea.style.top = (this.cropRect.y * this.displayScale) + 'px';
    cropArea.style.width = (this.cropRect.width * this.displayScale) + 'px';
    cropArea.style.height = (this.cropRect.height * this.displayScale) + 'px';
  }

  setupCropEvents() {
    const cropOverlay = document.getElementById('cropOverlay');
    const cropArea = document.getElementById('cropArea');
    const handles = cropArea.querySelectorAll('.crop-handle');

    let isDragging = false;
    let dragType = null;
    let dragStartX = 0;
    let dragStartY = 0;
    let startRect = {};

    const onMouseDown = (e) => {
      e.preventDefault();
      isDragging = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      startRect = { ...this.cropRect };

      if (e.target.classList.contains('crop-handle')) {
        dragType = e.target.dataset.handle;
      } else if (e.target === cropArea) {
        dragType = 'move';
      } else {
        isDragging = false;
      }
    };

    const onMouseMove = (e) => {
      if (!isDragging) return;

      const dx = (e.clientX - dragStartX) / this.displayScale;
      const dy = (e.clientY - dragStartY) / this.displayScale;

      switch (dragType) {
        case 'move':
          this.cropRect.x = Math.max(0, Math.min(this.canvas.width - startRect.width,
            startRect.x + dx));
          this.cropRect.y = Math.max(0, Math.min(this.canvas.height - startRect.height,
            startRect.y + dy));
          break;
        case 'nw':
          this.cropRect.x = startRect.x + dx;
          this.cropRect.y = startRect.y + dy;
          this.cropRect.width = startRect.width - dx;
          this.cropRect.height = startRect.height - dy;
          break;
        case 'n':
          this.cropRect.y = startRect.y + dy;
          this.cropRect.height = startRect.height - dy;
          break;
        case 'ne':
          this.cropRect.y = startRect.y + dy;
          this.cropRect.width = startRect.width + dx;
          this.cropRect.height = startRect.height - dy;
          break;
        case 'w':
          this.cropRect.x = startRect.x + dx;
          this.cropRect.width = startRect.width - dx;
          break;
        case 'e':
          this.cropRect.width = startRect.width + dx;
          break;
        case 'sw':
          this.cropRect.x = startRect.x + dx;
          this.cropRect.width = startRect.width - dx;
          this.cropRect.height = startRect.height + dy;
          break;
        case 's':
          this.cropRect.height = startRect.height + dy;
          break;
        case 'se':
          this.cropRect.width = startRect.width + dx;
          this.cropRect.height = startRect.height + dy;
          break;
      }

      // Ensure minimum size
      this.cropRect.width = Math.max(50, this.cropRect.width);
      this.cropRect.height = Math.max(50, this.cropRect.height);

      this.updateCropArea();
    };

    const onMouseUp = () => {
      isDragging = false;
      dragType = null;
    };

    cropOverlay.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);

    // Store cleanup function
    this._cropCleanup = () => {
      cropOverlay.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
  }

  applyCrop() {
    // Create cropped image
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = this.cropRect.width;
    tempCanvas.height = this.cropRect.height;
    const tempCtx = tempCanvas.getContext('2d');

    tempCtx.drawImage(
      this.canvas,
      this.cropRect.x, this.cropRect.y,
      this.cropRect.width, this.cropRect.height,
      0, 0,
      this.cropRect.width, this.cropRect.height
    );

    // Create new image from cropped canvas
    const croppedImage = new Image();
    croppedImage.onload = () => {
      this.image = croppedImage;
      this.annotations = []; // Clear annotations after crop
      this.resizeCanvas();
      this.draw();
      this.saveToHistory();

      // Update size display
      document.getElementById('imageSize').textContent =
        `${this.image.width} x ${this.image.height}px`;
    };
    croppedImage.src = tempCanvas.toDataURL('image/png');

    this.cancelCrop();
  }

  cancelCrop() {
    document.getElementById('cropOverlay').style.display = 'none';
    document.getElementById('cropControls').style.display = 'none';

    // Clean up crop events
    if (this._cropCleanup) {
      this._cropCleanup();
      this._cropCleanup = null;
    }

    // Reset tool to select
    document.querySelector('[data-tool="select"]').click();
  }

  saveToHistory() {
    // Remove any redo states
    this.history = this.history.slice(0, this.historyIndex + 1);

    // Save current state
    const state = {
      imageData: this.canvas.toDataURL('image/png'),
      annotations: JSON.parse(JSON.stringify(this.annotations))
    };

    this.history.push(state);
    this.historyIndex++;

    // Limit history size
    if (this.history.length > this.maxHistory) {
      this.history.shift();
      this.historyIndex--;
    }

    this.updateHistoryButtons();
  }

  undo() {
    if (this.historyIndex > 0) {
      this.historyIndex--;
      this.restoreFromHistory();
    }
  }

  redo() {
    if (this.historyIndex < this.history.length - 1) {
      this.historyIndex++;
      this.restoreFromHistory();
    }
  }

  restoreFromHistory() {
    const state = this.history[this.historyIndex];

    const img = new Image();
    img.onload = () => {
      this.image = img;
      this.annotations = JSON.parse(JSON.stringify(state.annotations));
      this.resizeCanvas();
      this.draw();
      this.updateHistoryButtons();
    };
    img.src = state.imageData;
  }

  updateHistoryButtons() {
    document.getElementById('undoBtn').disabled = this.historyIndex <= 0;
    document.getElementById('redoBtn').disabled = this.historyIndex >= this.history.length - 1;
  }

  reset() {
    if (confirm('Reset all changes? This cannot be undone.')) {
      this.image = this.originalImage;
      this.annotations = [];
      this.history = [];
      this.historyIndex = -1;
      this.resizeCanvas();
      this.draw();
      this.saveToHistory();

      document.getElementById('imageSize').textContent =
        `${this.image.width} x ${this.image.height}px`;
    }
  }

  handleKeyboard(e) {
    // Ignore if typing in text input
    if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;

    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'z') {
        e.preventDefault();
        this.undo();
      } else if (e.key === 'y' || (e.shiftKey && e.key === 'z')) {
        e.preventDefault();
        this.redo();
      } else if (e.key === 's') {
        e.preventDefault();
        this.export('png');
      }
    } else {
      // Tool shortcuts
      const shortcuts = {
        'v': 'select',
        'c': 'crop',
        'd': 'draw',
        'l': 'line',
        'a': 'arrow',
        'r': 'rectangle',
        'e': 'ellipse',
        't': 'text',
        'h': 'highlight',
        'b': 'blur'
      };

      if (shortcuts[e.key.toLowerCase()]) {
        document.querySelector(`[data-tool="${shortcuts[e.key.toLowerCase()]}"]`)?.click();
      }
    }
  }

  async export(format) {
    // Draw final image
    this.draw();

    const filename = `${this.pageTitle.replace(/[^a-z0-9]/gi, '_')}-${Date.now()}`;

    if (format === 'png') {
      this.downloadCanvas(`${filename}.png`);
    } else if (format === 'pdf') {
      this.exportPDF(filename);
    }
  }

  downloadCanvas(filename) {
    const dataUrl = this.canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = filename;
    link.href = dataUrl;
    link.click();
  }

  exportPDF(filename) {
    // Check if jsPDF is loaded
    if (typeof window.jspdf === 'undefined') {
      alert('PDF export library not loaded. Please try again.');
      return;
    }

    const { jsPDF } = window.jspdf;

    const imgWidth = this.canvas.width;
    const imgHeight = this.canvas.height;
    const orientation = imgWidth > imgHeight ? 'landscape' : 'portrait';

    const pdf = new jsPDF({
      orientation,
      unit: 'px',
      format: [imgWidth, imgHeight]
    });

    const imgData = this.canvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
    pdf.save(`${filename}.pdf`);
  }
}

// Initialize editor when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new ScreenCaptureEditor();
});
