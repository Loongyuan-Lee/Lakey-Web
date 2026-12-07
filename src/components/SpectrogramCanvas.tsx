import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { AudioFrameData } from '../core/audioEngine';

export interface SpectrogramHandle {
  pushFrame: (frame: AudioFrameData) => void;
  setBrightness: (db: number) => void;
  toggleZoom: () => boolean;
  clear: () => void;
}

export const SpectrogramCanvas = React.forwardRef<SpectrogramHandle, { initialBrightnessDb: number }>(
  ({ initialBrightnessDb }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const bufferCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const sizeRef = useRef<{ w: number; h: number }>({ w: 560, h: 210 });

    const brightnessScaleRef = useRef<number>(Math.pow(10, initialBrightnessDb / 20));
    const orgSizeRef = useRef<boolean>(false);
    const [zoomMode, setZoomMode] = useState(false);

    const colAccumRef = useRef<Float32Array>(new Float32Array(400));
    const phaseRef = useRef<number>(0);

    const blit = () => {
      const canvas = canvasRef.current;
      const buf = bufferCanvasRef.current;
      if (!canvas || !buf) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(buf, 0, 0, canvas.width, canvas.height);
    };

    const resizeBuffers = (w: number, h: number) => {
      const safeW = Math.max(160, w);
      const safeH = Math.max(100, h);
      const prevBuf = bufferCanvasRef.current;

      const off = document.createElement('canvas');
      off.width = safeW;
      off.height = safeH;
      const octx = off.getContext('2d');
      if (octx) {
        octx.fillStyle = '#070b10';
        octx.fillRect(0, 0, safeW, safeH);
        if (prevBuf && prevBuf.width > 0 && prevBuf.height > 0) {
          // Preserve existing waterfall history aligned to the right edge
          const dx = Math.max(0, safeW - prevBuf.width);
          const sx = Math.max(0, prevBuf.width - safeW);
          const copyW = Math.min(safeW, prevBuf.width);
          octx.drawImage(prevBuf, sx, 0, copyW, prevBuf.height, dx, 0, copyW, safeH);
        }
      }
      bufferCanvasRef.current = off;
      colAccumRef.current = new Float32Array(safeH);
      sizeRef.current = { w: safeW, h: safeH };

      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = safeW;
        canvas.height = safeH;
      }
      blit();
    };

    const clearBuffer = () => {
      const buf = bufferCanvasRef.current;
      if (!buf) return;
      const bctx = buf.getContext('2d');
      if (!bctx) return;
      bctx.fillStyle = '#070b10';
      bctx.fillRect(0, 0, buf.width, buf.height);
      blit();
    };

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const update = () => {
        const rect = el.getBoundingClientRect();
        const w = Math.floor(rect.width);
        const h = Math.floor(rect.height);
        if (w > 40 && h > 40 && (w !== sizeRef.current.w || h !== sizeRef.current.h)) {
          resizeBuffers(w, h);
        }
      };
      resizeBuffers(560, 210);
      update();
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const toggleZoom = () => {
      orgSizeRef.current = !orgSizeRef.current;
      setZoomMode(orgSizeRef.current);
      return orgSizeRef.current;
    };

    useImperativeHandle(ref, () => ({
      setBrightness(db: number) {
        brightnessScaleRef.current = Math.pow(10, db / 20);
      },
      toggleZoom,
      clear() {
        clearBuffer();
      },
      pushFrame(frame: AudioFrameData) {
        const buf = bufferCanvasRef.current;
        if (!buf) return;
        const bctx = buf.getContext('2d');
        if (!bctx) return;

        const w = buf.width;
        const h = buf.height;
        const mags = frame.magnitudes;
        const accum = colAccumRef.current;
        const bScale = brightnessScaleRef.current;
        const orgSize = orgSizeRef.current;

        const binsToMap = orgSize
          ? Math.min(mags.length, h)
          : Math.min(
              mags.length,
              Math.max(64, Math.floor((6000 / (frame.sampleRate / 2)) * mags.length))
            );
        const paintScale = orgSize ? 1.0 : h / binsToMap;

        for (let i = 0; i < binsToMap; i++) {
          const yIdx = Math.floor(i * paintScale);
          if (yIdx >= h) break;
          const intensity = (mags[i] / 180) * bScale;
          if (intensity > accum[yIdx]) accum[yIdx] = intensity;
          const nextIdx = Math.min(h - 1, Math.floor((i + 1) * paintScale));
          for (let y = yIdx + 1; y < nextIdx; y++) {
            if (intensity > accum[y]) accum[y] = intensity;
          }
        }

        const phasesDiv = Math.max(1, Math.floor(512 / frame.analyzeSamples));
        if (++phaseRef.current < phasesDiv) return;
        phaseRef.current = 0;

        // Scroll left by 1px
        bctx.drawImage(buf, 1, 0, w - 1, h, 0, 0, w - 1, h);

        // Draw newest column on right (low freq at bottom, high freq at top)
        const colImg = bctx.createImageData(1, h);
        const data = colImg.data;
        for (let i = 0; i < h; i++) {
          const val = Math.max(0, Math.min(255, Math.round(accum[i])));
          accum[i] = 0;
          const row = h - 1 - i;
          const p = row * 4;
          // Crisp phosphor-neutral grayscale matching classic Lakey spectrogram with rich deep floor
          data[p] = Math.max(7, val);
          data[p + 1] = Math.max(11, Math.min(255, Math.round(val * 1.02)));
          data[p + 2] = Math.max(16, val);
          data[p + 3] = 255;
        }
        bctx.putImageData(colImg, w - 1, 0);
        blit();
      },
    }));

    const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (e.button === 2) toggleZoom();
    };

    return (
      <div ref={containerRef} className="visualizer-canvas-container">
        <canvas
          ref={canvasRef}
          className="visualizer-canvas"
          style={{ cursor: 'crosshair' }}
          onMouseDown={handleMouseDown}
          onContextMenu={(e) => e.preventDefault()}
          title="Right-click: Toggle 1:1 BIN Frequency Zoom"
        />
        {zoomMode && <div className="spec-zoom-badge">1:1 BIN</div>}
      </div>
    );
  }
);

SpectrogramCanvas.displayName = 'SpectrogramCanvas';
