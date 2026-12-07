import React, { useState } from 'react';
import { I18nStrings } from '../core/i18n';

interface PromptWaveModalProps {
  t: I18nStrings;
  initialText: string;
  onGenerate: (text: string) => void;
  onClose: () => void;
}

export const PromptWaveModal: React.FC<PromptWaveModalProps> = ({
  t,
  initialText,
  onGenerate,
  onClose,
}) => {
  const [text, setText] = useState(initialText);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.trim().toUpperCase();
    if (!cleaned) return;
    onGenerate(cleaned);
    onClose();
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="win-dialog prompt-dialog"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="win-titlebar">
          <span>{t.promptWaveTitle}</span>
          <button className="win-close-btn" onClick={onClose}>
            ×
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="prompt-body">
            <label className="prompt-label">{t.promptWaveMsg}</label>
            <input
              type="text"
              className="mono-input full-input"
              maxLength={200}
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value.toUpperCase())}
              placeholder="CQ CQ CQ DE BG1VLZ K"
            />
          </div>
          <div className="win-dialog-footer">
            <button type="button" className="win-btn" onClick={onClose}>
              {t.btnCancel}
            </button>
            <button type="submit" className="win-btn primary" disabled={!text.trim()}>
              {t.btnSubmit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
