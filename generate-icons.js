// Simple icon generator using HTML canvas in browser
// This creates an HTML file that generates icons when opened in a browser
// Braun/Dieter Rams inspired design

const fs = require('fs');
const path = require('path');

const html = `<!DOCTYPE html>
<html>
<head>
  <title>Icon Generator</title>
</head>
<body style="background: #E5E4E1; font-family: -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif;">
  <h1 style="color: #2C2C2C;">ScreenCapture Pro Icon Generator</h1>
  <p style="color: #6B6B6B;">Right-click each icon and save as PNG:</p>
  <div id="icons"></div>

  <script>
    const sizes = [16, 32, 48, 128];

    // Braun design system colors
    const colors = {
      accent: '#D95030',
      accentDark: '#C44528',
      bgPrimary: '#F7F6F3',
      bgSecondary: '#EEEDEA',
      textPrimary: '#2C2C2C'
    };

    function createIcon(size) {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');

      // Solid accent color background (Braun orange-red)
      const radius = size * 0.22;
      ctx.beginPath();
      ctx.moveTo(radius, 0);
      ctx.lineTo(size - radius, 0);
      ctx.quadraticCurveTo(size, 0, size, radius);
      ctx.lineTo(size, size - radius);
      ctx.quadraticCurveTo(size, size, size - radius, size);
      ctx.lineTo(radius, size);
      ctx.quadraticCurveTo(0, size, 0, size - radius);
      ctx.lineTo(0, radius);
      ctx.quadraticCurveTo(0, 0, radius, 0);
      ctx.closePath();
      ctx.fillStyle = colors.accent;
      ctx.fill();

      // Minimal screenshot/capture icon - clean geometric design
      ctx.strokeStyle = '#fff';
      ctx.fillStyle = '#fff';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const lineWidth = Math.max(1.5, size / 10);
      ctx.lineWidth = lineWidth;

      // Outer frame corners (screenshot brackets)
      const margin = size * 0.2;
      const cornerLen = size * 0.22;

      // Top-left corner
      ctx.beginPath();
      ctx.moveTo(margin, margin + cornerLen);
      ctx.lineTo(margin, margin);
      ctx.lineTo(margin + cornerLen, margin);
      ctx.stroke();

      // Top-right corner
      ctx.beginPath();
      ctx.moveTo(size - margin - cornerLen, margin);
      ctx.lineTo(size - margin, margin);
      ctx.lineTo(size - margin, margin + cornerLen);
      ctx.stroke();

      // Bottom-left corner
      ctx.beginPath();
      ctx.moveTo(margin, size - margin - cornerLen);
      ctx.lineTo(margin, size - margin);
      ctx.lineTo(margin + cornerLen, size - margin);
      ctx.stroke();

      // Bottom-right corner
      ctx.beginPath();
      ctx.moveTo(size - margin - cornerLen, size - margin);
      ctx.lineTo(size - margin, size - margin);
      ctx.lineTo(size - margin, size - margin - cornerLen);
      ctx.stroke();

      // Center dot (capture indicator)
      const dotRadius = size * 0.08;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, dotRadius, 0, Math.PI * 2);
      ctx.fill();

      return canvas;
    }

    const container = document.getElementById('icons');
    sizes.forEach(size => {
      const div = document.createElement('div');
      div.style.marginBottom = '20px';

      const canvas = createIcon(size);
      canvas.style.border = '1px solid #ccc';

      const label = document.createElement('p');
      label.textContent = 'icon' + size + '.png (' + size + 'x' + size + ')';

      // Download link
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = 'icon' + size + '.png';
      link.textContent = 'Download';
      link.style.marginLeft = '10px';

      div.appendChild(canvas);
      div.appendChild(label);
      div.appendChild(link);
      container.appendChild(div);
    });

    // Auto-download all
    const downloadAll = document.createElement('button');
    downloadAll.textContent = 'Download All Icons';
    downloadAll.style.padding = '10px 20px';
    downloadAll.style.marginTop = '20px';
    downloadAll.onclick = () => {
      sizes.forEach(size => {
        const canvas = createIcon(size);
        const link = document.createElement('a');
        link.href = canvas.toDataURL('image/png');
        link.download = 'icon' + size + '.png';
        link.click();
      });
    };
    container.insertBefore(downloadAll, container.firstChild);
  </script>
</body>
</html>`;

fs.writeFileSync(path.join(__dirname, 'icon-generator.html'), html);
console.log('Created icon-generator.html');
console.log('Open this file in a browser and click "Download All Icons"');
console.log('Then move the downloaded icons to the icons/ folder');
