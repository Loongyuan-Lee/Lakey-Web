import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { ThemeMode } from '../core/settings';

export interface JournalPanelHandle {
  pushSample: (state: 0 | 1) => void;
  pushChar: (ch: string) => void;
  clear: () => void;
}

interface JournalPanelCanvasProps {
  theme: ThemeMode;
  accent?: 'recv' | 'send';
}

const LOGICAL_H = 42;

/**
 * Theme-aware, ResizeObserver-driven port of CLaJournalPanel (src/LaJournalPanel.cpp):
 * Scrolling Morse tape with key-down bars on top and decoded ASCII characters underneath.
 */
export const JournalPanelCanvas = React.forwardRef<JournalPanelHandle, JournalPanelCanvasProps>(
  ({ theme, accent = 'send' }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const offRef = useRef<HTMLCanvasElement | null>(null);
    const widthRef = useRef<number>(600);
    const themeRef = useRef<ThemeMode>(theme);
    themeRef.current = theme;
    const accentRef = useRef(accent);
    accentRef.current = accent;

    const getPalette = () => {
      if (themeRef.current === 'dark') {
        return {
          bg: '#0c131d',
          bar: accentRef.current === 'recv' ? '#38bdf8' : '#22f56b',
          text: '#f1f5f9',
          track: 'rgba(148, 163, 184, 0.10)',
        };
      }
      return {
        bg: '#ffffff',
        bar: accentRef.current === 'recv' ? '#0284c7' : '#0f172a',
        text: '#0f172a',
        track: 'rgba(15, 23, 42, 0.05)',
      };
    };

    const blit = () => {
      const off = offRef.current;
      const canvas = canvasRef.current;
      if (!off || !canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(off, 0, 0);
    };

    const fillBackground = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      const pal = getPalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = pal.track;
      ctx.fillRect(0, 5, w, 8);
    };

    const initOrResize = (w: number) => {
      const safeW = Math.max(200, w);
      const prev = offRef.current;
      const off = document.createElement('canvas');
      off.width = safeW;
      off.height = LOGICAL_H;
      const octx = off.getContext('2d');
      if (octx) {
        fillBackground(octx, safeW, LOGICAL_H);
        if (prev && prev.width > 0) {
          const dx = Math.max(0, safeW - prev.width);
          const sx = Math.max(0, prev.width - safeW);
          const copyW = Math.min(safeW, prev.width);
          octx.drawImage(prev, sx, 0, copyW, LOGICAL_H, dx, 0, copyW, LOGICAL_H);
        }
      }
      offRef.current = off;
      widthRef.current = safeW;

      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = safeW;
        canvas.height = LOGICAL_H;
      }
      blit();
    };

    const clearCanvas = () => {
      const off = offRef.current;
      if (!off) return;
      const octx = off.getContext('2d');
      if (!octx) return;
      fillBackground(octx, off.width, LOGICAL_H);
      blit();
    };

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const update = () => {
        const w = Math.floor(el.getBoundingClientRect().width);
        if (w > 40 && w !== widthRef.current) {
          initOrResize(w);
        }
      };
      initOrResize(Math.floor(el.getBoundingClientRect().width) || 600);
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Clear cleanly when switching Dark <-> Light theme so background matches immediately
    useEffect(() => {
      clearCanvas();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [theme]);

    useImperativeHandle(ref, () => ({
      clear() {
        clearCanvas();
      },
      pushSample(state: 0 | 1) {
        const off = offRef.current;
        if (!off) return;
        const octx = off.getContext('2d');
        if (!octx) return;
        const w = off.width;
        const pal = getPalette();

        // Scroll left by 1px
        octx.drawImage(off, 1, 0, w - 1, LOGICAL_H, 0, 0, w - 1, LOGICAL_H);

        // Clear rightmost column
        octx.fillStyle = pal.bg;
        octx.fillRect(w - 1, 0, 1, LOGICAL_H);
        octx.fillStyle = pal.track;
        octx.fillRect(w - 1, 5, 1, 8);

        if (state === 1) {
          octx.fillStyle = pal.bar;
          octx.fillRect(w - 1, 5, 1, 8);
        }
        blit();
      },
      pushChar(ch: string) {
        const off = offRef.current;
        if (!off) return;
        const octx = off.getContext('2d');
        if (!octx) return;
        const pal = getPalette();

        octx.fillStyle = pal.text;
        octx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        octx.textAlign = 'center';
        octx.textBaseline = 'middle';
        octx.fillText(ch, off.width - 8, LOGICAL_H - 12);
        blit();
      },
    }));

    return (
      <div ref={containerRef} className="journal-canvas-wrap">
        <canvas ref={canvasRef} className="journal-canvas" />
      </div>
    );
  }
);

JournalPanelCanvas.displayName = 'JournalPanelCanvas';
