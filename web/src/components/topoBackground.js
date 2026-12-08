/**
 * Clean Clinical Cartographic Backdrop on Canvas 2D:
 * Subtle precision coordinate dot-grid + faint medical crosshairs + gentle cobalt/teal radar arcs
 * designed specifically for our Light Clinical Ivory & Surgical Cobalt theme.
 */
export function createTopoBackground(canvas) {
  const ctx = canvas.getContext('2d');
  let rafId = 0;
  let running = true;
  let paused = false;
  let phase = 0;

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
    if (!paused) phase += 0.004;

    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    // 1. Subtle architectural cartographic dot grid (36px spacing)
    ctx.fillStyle = 'rgba(11, 94, 215, 0.085)';
    const gap = 36;
    for (let x = 24; x < w; x += gap) {
      for (let y = 78; y < h; y += gap) {
        ctx.fillRect(x, y, 1.4, 1.4);
      }
    }

    // 2. Faint surgical plus registration marks every 180px
    ctx.strokeStyle = 'rgba(13, 148, 136, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 96; x < w; x += 180) {
      for (let y = 114; y < h; y += 180) {
        ctx.beginPath();
        ctx.moveTo(x - 4.5, y);
        ctx.lineTo(x + 4.5, y);
        ctx.moveTo(x, y - 4.5);
        ctx.lineTo(x, y + 4.5);
        ctx.stroke();
      }
    }

    // 3. Soft concentric clinical radius rings behind the 3D Pekanbaru maket (right side)
    const cx = w * 0.67;
    const cy = h * 0.49;
    const radii = [160, 260, 360, 470];
    radii.forEach((baseR, idx) => {
      const r = baseR + Math.sin(phase + idx * 0.8) * 6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = idx % 2 === 0
        ? 'rgba(11, 94, 215, 0.07)'
        : 'rgba(13, 148, 136, 0.065)';
      ctx.lineWidth = 1;
      if (idx === 1 || idx === 3) ctx.setLineDash([5, 7]);
      else ctx.setLineDash([]);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // 4. Subtle animated clinical ECG pulse line running softly near lower-left baseline
    const pulseY = h - 108;
    const startX = Math.max(36, w * 0.045);
    const pulseW = Math.min(340, w * 0.28);
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(11, 94, 215, 0.13)';
    ctx.lineWidth = 1.4;
    for (let px = 0; px <= pulseW; px += 2) {
      const u = (px / pulseW + phase * 0.08) % 1;
      let dy = 0;
      if (u > 0.42 && u < 0.46) dy = -5 * Math.sin(((u - 0.42) / 0.04) * Math.PI);
      else if (u >= 0.48 && u < 0.50) dy = 6;
      else if (u >= 0.50 && u < 0.53) dy = -19 * Math.sin(((u - 0.50) / 0.03) * Math.PI);
      else if (u >= 0.53 && u < 0.55) dy = 9;
      else if (u >= 0.58 && u < 0.64) dy = -6 * Math.sin(((u - 0.58) / 0.06) * Math.PI);
      if (px === 0) ctx.moveTo(startX + px, pulseY + dy);
      else ctx.lineTo(startX + px, pulseY + dy);
    }
    ctx.stroke();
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
