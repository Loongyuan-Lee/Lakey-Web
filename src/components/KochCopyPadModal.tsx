import React, { useEffect, useRef, useState } from 'react';
import { I18nStrings } from '../core/i18n';
import { MAX_KOCH_SAMPLE } from '../core/wavExport';

interface KochCopyPadModalProps {
  sampleText: string;
  t: I18nStrings;
  onStartTransmit: (text: string) => void;
  onStopTransmit: () => void;
  onClose: () => void;
}

function formatHMS(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Exact port of IDD_COPYPAD + Ready prompt (src/LakeyMain.cpp lines 784-962)
 */
export const KochCopyPadModal: React.FC<KochCopyPadModalProps> = ({
  sampleText,
  t,
  onStartTransmit,
  onStopTransmit,
  onClose,
}) => {
  const [stage, setStage] = useState<'ready' | 'running' | 'finished'>('ready');
  const [copied, setCopied] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showRef, setShowRef] = useState(false);

  const startTsRef = useRef<number>(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const beginTraining = () => {
    setStage('running');
    setCopied('');
    setElapsedSec(0);
    startTsRef.current = Date.now();
    onStartTransmit(sampleText);
    setTimeout(() => textareaRef.current?.focus(), 20);
  };

  const finishTraining = () => {
    if (stage === 'running') {
      onStopTransmit();
      setStage('finished');
    } else {
      onStopTransmit();
      onClose();
    }
  };

  useEffect(() => {
    if (stage !== 'running') return;
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTsRef.current) / 1000));
    }, 220);
    return () => clearInterval(id);
  }, [stage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onStopTransmit();
        onClose();
      } else if (stage === 'ready' && e.key === 'Enter' && !e.repeat) {
        e.preventDefault();
        beginTraining();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, sampleText]);

  // Compute live statistics (identical to CopyPad EN_CHANGE handler)
  let correctCount = 0;
  for (let i = 0; i < copied.length; i++) {
    if (copied[i].toUpperCase() === (sampleText[i] || '').toUpperCase()) {
      correctCount++;
    }
  }
  const errorCount = copied.length - correctCount;
  const accuracyStr =
    copied.length > 0 ? `${((100 * correctCount) / copied.length).toFixed(1)}%` : '0%';

  if (stage === 'ready') {
    return (
      <div className="modal-backdrop">
        <div className="win-dialog prompt-dialog">
          <div className="win-titlebar">
            <span>{t.copyReadyTitle}</span>
            <button
              className="win-close-btn"
              onClick={() => {
                onStopTransmit();
                onClose();
              }}
            >
              ×
            </button>
          </div>
          <div className="prompt-body">
            <p className="ready-msg">{t.copyReadyMsg}</p>
          </div>
          <div className="win-dialog-footer">
            <button type="button" className="win-btn primary" autoFocus onClick={beginTraining}>
              {t.btnOk}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop">
      <div className="win-dialog copypad-dialog">
        <div className="win-titlebar">
          <span>{t.copyPadTitle}</span>
          <button
            className="win-close-btn"
            onClick={() => {
              onStopTransmit();
              onClose();
            }}
          >
            ×
          </button>
        </div>

        <div className="copypad-body">
          <div className="copypad-editor-wrap">
            {/* Highlighted backdrop showing correct chars in black and errors in red */}
            <div ref={overlayRef} className="copypad-highlight-layer" aria-hidden="true">
              {copied.split('').map((ch, idx) => {
                const expected = (sampleText[idx] || '').toUpperCase();
                const isOk = ch.toUpperCase() === expected;
                return (
                  <span key={idx} className={isOk ? 'copy-ok' : 'copy-err'}>
                    {ch === ' ' ? '\u00A0' : ch}
                  </span>
                );
              })}
            </div>
            <textarea
              ref={textareaRef}
              className="copypad-textarea"
              value={copied}
              readOnly={stage === 'finished'}
              maxLength={MAX_KOCH_SAMPLE}
              spellCheck={false}
              autoCapitalize="characters"
              placeholder={t.copyPlaceholder}
              onChange={(e) => {
                const nextVal = e.target.value.toUpperCase();
                setCopied(nextVal);
                if (stage === 'running' && nextVal.length >= sampleText.length && sampleText.length > 0) {
                  onStopTransmit();
                  setStage('finished');
                }
              }}
              onScroll={(e) => {
                if (overlayRef.current) {
                  overlayRef.current.scrollTop = e.currentTarget.scrollTop;
                }
              }}
            />
          </div>

          {stage === 'finished' && showRef && (
            <div className="copypad-ref-box">
              <div className="copypad-ref-label">{t.showReference}:</div>
              <div className="copypad-ref-text">{sampleText.slice(0, Math.max(copied.length, 40))}</div>
            </div>
          )}

          <div className="copypad-stats-bar">
            <fieldset className="stat-box">
              <legend>{t.statElapsed}</legend>
              <div>{formatHMS(elapsedSec)}</div>
            </fieldset>
            <fieldset className="stat-box">
              <legend>{t.statCopied}</legend>
              <div className="num">{copied.length}</div>
            </fieldset>
            <fieldset className="stat-box">
              <legend>{t.statIncorrect}</legend>
              <div className="num err">{errorCount}</div>
            </fieldset>
            <fieldset className="stat-box">
              <legend>{t.statAccuracy}</legend>
              <div className="num">{accuracyStr}</div>
            </fieldset>

            <div className="copypad-actions">
              {stage === 'finished' && (
                <button
                  type="button"
                  className="win-btn"
                  onClick={() => setShowRef((v) => !v)}
                >
                  {t.showReference}
                </button>
              )}
              <button type="button" className="win-btn primary" onClick={finishTraining}>
                {stage === 'running' ? t.btnFinish : t.btnClose}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
