import React, { useEffect, useRef, useState } from 'react';

interface RotaryKnobProps {
  label: string;
  unit?: string;
  min: number;
  max: number;
  value: number;
  defaultValue?: number;
  onChange: (value: number) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Modern theme-aware rotary knob preserving ALL Lakey CLaTuner interactions:
 * - Drag up/down/left/right (mouse & touch)
 * - Mouse wheel fine adjustment
 * - Classic Lakey: hold Left button to decrease, hold Right button to increase (with acceleration)
 * - Double-click to reset to default
 */
export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  unit = '',
  min,
  max,
  value,
  defaultValue,
  onChange,
}) => {
  const [hover, setHover] = useState(false);
  const [active, setActive] = useState(false);

  const valRef = useRef(value);
  valRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const holdTimerRef = useRef<number | null>(null);
  const holdDelayRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startVal: number;
  } | null>(null);

  const clamp = (v: number) => Math.max(min, Math.min(max, v));

  const stopHold = () => {
    if (holdDelayRef.current !== null) {
      clearTimeout(holdDelayRef.current);
      holdDelayRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const startHold = (direction: -1 | 1) => {
    stopHold();
    const baseStep = (max - min) / 256;
    let accel = 0;

    holdDelayRef.current = window.setTimeout(() => {
      holdTimerRef.current = window.setInterval(() => {
        const delta = (baseStep + accel) * direction;
        accel += baseStep;
        const next = clamp(valRef.current + delta);
        valRef.current = next;
        onChangeRef.current(next);
      }, 60);
    }, 140);
  };

  useEffect(() => {
    const onMove = (clientX: number, clientY: number) => {
      const ds = dragStateRef.current;
      if (!ds || !ds.active) return;
      const dx = clientX - ds.startX;
      const dy = ds.startY - clientY;
      if (!ds.moved && Math.hypot(dx, dy) > 4) {
        ds.moved = true;
        stopHold();
      }
      if (ds.moved) {
        const delta = ((dy + dx * 0.6) / 120) * (max - min);
        const next = clamp(ds.startVal + delta);
        valRef.current = next;
        onChangeRef.current(next);
      }
    };

    const onWinMouseMove = (e: MouseEvent) => onMove(e.clientX, e.clientY);
    const onWinTouchMove = (e: TouchEvent) => {
      if (dragStateRef.current?.active && e.touches[0]) {
        onMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onWinUp = () => {
      if (dragStateRef.current) dragStateRef.current = null;
      stopHold();
      setActive(false);
    };

    window.addEventListener('mousemove', onWinMouseMove);
    window.addEventListener('mouseup', onWinUp);
    window.addEventListener('touchmove', onWinTouchMove, { passive: true });
    window.addEventListener('touchend', onWinUp);
    return () => {
      window.removeEventListener('mousemove', onWinMouseMove);
      window.removeEventListener('mouseup', onWinUp);
      window.removeEventListener('touchmove', onWinTouchMove);
      window.removeEventListener('touchend', onWinUp);
      stopHold();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [min, max]);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setActive(true);
    if (e.button === 0) {
      dragStateRef.current = {
        active: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        startVal: valRef.current,
      };
      startHold(-1);
    } else if (e.button === 2) {
      startHold(1);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    setActive(true);
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: touch.clientX,
      startY: touch.clientY,
      startVal: valRef.current,
    };
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const step = (max - min) / 40;
    const next = clamp(valRef.current + (e.deltaY < 0 ? step : -step));
    valRef.current = next;
    onChangeRef.current(next);
  };

  const handleDoubleClick = () => {
    if (defaultValue !== undefined) {
      const next = clamp(defaultValue);
      valRef.current = next;
      onChangeRef.current(next);
    }
  };

  const W = 104;
  const H = 96;
  const cx = W / 2;
  const cy = 46;
  const r = 27;
  const arcR = 35;

  const startAngle = Math.PI * 0.75; // 135 deg
  const sweepAngle = Math.PI * 1.5; // 270 deg
  const endAngle = startAngle + sweepAngle;

  const ratio = Math.max(0, Math.min(1, (value - min) / (max - min || 1)));
  const currentAngle = startAngle + sweepAngle * ratio;

  const trackPath = describeArc(cx, cy, arcR, startAngle, endAngle);
  const progressPath = ratio > 0.005 ? describeArc(cx, cy, arcR, startAngle, currentAngle) : '';

  const dotPos = polarToCartesian(cx, cy, r - 7.5, currentAngle);

  const ticks: React.ReactNode[] = [];
  const scaleCount = 10;
  for (let i = 0; i <= scaleCount; i++) {
    const a = startAngle + (sweepAngle * i) / scaleCount;
    const p1 = polarToCartesian(cx, cy, arcR + 3, a);
    const p2 = polarToCartesian(cx, cy, arcR + (i === 0 || i === scaleCount ? 8 : 6), a);
    const lit = i / scaleCount <= ratio + 0.001;
    ticks.push(
      <line
        key={i}
        x1={p1.x}
        y1={p1.y}
        x2={p2.x}
        y2={p2.y}
        stroke={lit ? 'var(--accent)' : 'var(--knob-tick)'}
        strokeWidth={i === 0 || i === scaleCount ? '1.6' : '1.1'}
        strokeLinecap="round"
      />
    );
  }

  const range = Math.abs(max - min);
  const formattedVal =
    range > 20 ? value.toFixed(0) : range > 2 ? value.toFixed(1) : value.toFixed(2);

  return (
    <div
      className={`rotary-knob ${hover ? 'hover' : ''} ${active ? 'active' : ''}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onMouseDown={handleMouseDown}
      onTouchStart={handleTouchStart}
      onWheel={handleWheel}
      onDoubleClick={handleDoubleClick}
      onContextMenu={(e) => e.preventDefault()}
      title={`${label}: ${formattedVal}${unit ? ' ' + unit : ''} (拖动 / 滚轮 / 双击重置 / 左键长按- / 右键长按+)`}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="rotary-knob-svg">
        {ticks}
        <path
          d={trackPath}
          fill="none"
          stroke="var(--knob-track)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {progressPath && (
          <path
            d={progressPath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        )}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="var(--knob-face)"
          stroke={active || hover ? 'var(--accent)' : 'var(--knob-border)'}
          strokeWidth={active ? '1.8' : '1.3'}
        />
        <circle cx={dotPos.x} cy={dotPos.y} r={3.2} fill="var(--accent)" />
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          fontSize="12"
          fontWeight="700"
          fill="var(--text-primary)"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
        >
          {formattedVal}
        </text>
        <text
          x="13"
          y={cy + 36}
          textAnchor="middle"
          fontSize="9.5"
          fill="var(--text-muted)"
          fontFamily="ui-monospace, monospace"
        >
          {min}
        </text>
        <text
          x={W - 13}
          y={cy + 36}
          textAnchor="middle"
          fontSize="9.5"
          fill="var(--text-muted)"
          fontFamily="ui-monospace, monospace"
        >
          {max}
        </text>
      </svg>
      <div className="rotary-knob-label">{label}</div>
    </div>
  );
};
