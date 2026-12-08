/**
 * Lightweight animated topographic contour lines on Canvas 2D
 * tailored for the deep emerald hero backdrop (#0b4438).
 */
export function createTopoBackground(canvas) {
  const ctx = canvas.getContext('2d');
  let rafId = 0;
  let running = true;
  let paused = false;
  let phase = 0;

  const rings = [
    { cx: 0.16, cy: 0.24, rx: 0.34, ry: 0.28, wob: 0.11, freq: 3, label: '15m', count: 5 },
    { cx: 0.82, cy: 0.22, rx: 0.30, ry: 0.26, wob: 0.09, freq: 4, label: '25m', count: 4 },
    { cx: 0.56, cy: 0.86, rx: 0.36, ry: 0.24, wob: 0.12, freq: 3, label: '35m', count: 4 },
    { cx: 0.14, cy: 0.88, rx: 0.26, ry: 0.22, wob: 0.08, freq: 5, label: '20m', count: 3 },
  ];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();

  function drawFrame() {
    if (!running) return;
    rafId = requestAnimationFrame(drawFrame);
    if (!paused) phase += 0.0032;

    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    // Subtle coordinate crosshairs (cartographic accent unique to GIS)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    const step = 120;
    for (let gx = 60; gx < w; gx += step) {
      for (let gy = 60; gy < h; gy += step) {
        ctx.beginPath();
        ctx.moveTo(gx - 4, gy);
        ctx.lineTo(gx + 4, gy);
        ctx.moveTo(gx, gy - 4);
        ctx.lineTo(gx, gy + 4);
        ctx.stroke();
      }
    }

    // Organic drifting topographic elevation contours
    rings.forEach((group, gi) => {
      const gx = group.cx * w + Math.sin(phase + gi * 1.4) * 14;
      const gy = group.cy * h + Math.cos(phase * 0.8 + gi) * 10;

      for (let k = 1; k <= group.count; k++) {
        const scale = 0.42 + (k / group.count) * 0.85;
        const rx = group.rx * w * scale;
        const ry = group.ry * h * scale;
        const isMajor = k === group.count - 1;

        ctx.beginPath();
        const steps = 96;
        let labelX = 0;
        let labelY = 0;
        let labelAngle = 0;

        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const wave =
            1 +
            group.wob * Math.sin(a * group.freq + phase * 1.1 + gi) +
            group.wob * 0.55 * Math.cos(a * (group.freq + 2) - phase * 0.7);
          const x = gx + Math.cos(a) * rx * wave;
          const y = gy + Math.sin(a) * ry * wave;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          if (i === Math.floor(steps * (0.14 + gi * 0.19))) {
            labelX = x;
            labelY = y;
            labelAngle = a + Math.PI / 2;
          }
        }
        ctx.closePath();
        ctx.strokeStyle = isMajor ? 'rgba(242, 166, 59, 0.12)' : 'rgba(147, 213, 187, 0.085)';
        ctx.lineWidth = isMajor ? 1.15 : 0.85;
        ctx.stroke();

        if (isMajor && labelX > 24 && labelX < w - 40 && labelY > 70 && labelY < h - 30) {
          ctx.save();
          ctx.translate(labelX, labelY);
          const normAng = ((labelAngle + Math.PI / 2) % Math.PI) - Math.PI / 2;
          ctx.rotate(normAng * 0.35);
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillStyle = 'rgba(242, 166, 59, 0.34)';
          ctx.fillText(group.label, -10, 3);
          ctx.restore();
        }
      }
    });
  }

  window.addEventListener('resize', resize);
  drawFrame();

  return {
    setPaused(flag) {
      paused = Boolean(flag);
    },
    dispose() {
      running = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    },
  };
}
