import React, { useRef, useState } from 'react';
import { I18nStrings } from '../core/i18n';
import { downloadBlob } from '../core/wavExport';

export interface SendTrainingResult {
  filename: string;
  elapsedSec: number;
  totalChars: number;
  okChars: number;
  accuracyPct: number;
  avgWpm: number;
  okWpm: number;
  journalText: string;
  summaryText: string;
}

interface SendTrainingSetupModalProps {
  t: I18nStrings;
  onStart: (text: string, filename: string) => void;
  onClose: () => void;
}

const SAMPLE_QSO = 'CQ CQ DE BG1VLZ PSE K 73';

export const SendTrainingSetupModal: React.FC<SendTrainingSetupModalProps> = ({
  t,
  onStart,
  onClose,
}) => {
  const [text, setText] = useState('');
  const [filename, setFilename] = useState('send_practice.txt');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setText(reader.result.toUpperCase());
      }
    };
    reader.readAsText(file);
  };

  const handleStart = () => {
    const stripped = text.replace(/[\r\n\t ]+/g, '');
    if (!stripped) return;
    onStart(text.toUpperCase(), filename);
    onClose();
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="win-dialog sendtrng-dialog"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="win-titlebar">
          <span>{t.sendTrngTitle}</span>
          <button className="win-close-btn" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="prompt-body">
          <p className="tab-desc" style={{ marginTop: 0 }}>{t.sendTrngChoose}</p>
          <div className="inline-actions">
            <button
              type="button"
              className="win-btn"
              onClick={() => fileRef.current?.click()}
            >
              {t.sendTrngLoadFile}
            </button>
            <button
              type="button"
              className="win-btn"
              onClick={() => {
                setText(SAMPLE_QSO);
                setFilename('sample_qso.txt');
              }}
            >
              {t.sendTrngSample}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,text/plain"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>
          <textarea
            className="mono-textarea"
            rows={5}
            value={text}
            onChange={(e) => setText(e.target.value.toUpperCase())}
            placeholder="CQ CQ DE BG1VLZ..."
          />
        </div>
        <div className="win-dialog-footer">
          <button type="button" className="win-btn" onClick={onClose}>
            {t.btnCancel}
          </button>
          <button
            type="button"
            className="win-btn primary"
            disabled={!text.replace(/\s+/g, '')}
            onClick={handleStart}
          >
            {t.sendTrngStart}
          </button>
        </div>
      </div>
    </div>
  );
};

interface SendTrainingResultModalProps {
  t: I18nStrings;
  result: SendTrainingResult;
  onClose: () => void;
}

export const SendTrainingResultModal: React.FC<SendTrainingResultModalProps> = ({
  t,
  result,
  onClose,
}) => {
  const handleDownloadJrn = () => {
    const content = `${result.journalText}\r\n================${result.summaryText}\r\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, `${result.filename}.jrn`);
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="win-dialog sendtrng-dialog"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="win-titlebar">
          <span>{t.sendTrngStatsTitle}</span>
          <button className="win-close-btn" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="prompt-body">
          <pre className="stats-pre">{result.summaryText.trim()}</pre>
          <div className="jrn-preview">
            <strong>{result.filename}.jrn:</strong>
            <code>{result.journalText}</code>
          </div>
        </div>
        <div className="win-dialog-footer">
          <button type="button" className="win-btn" onClick={handleDownloadJrn}>
            {t.sendTrngDownloadJrn}
          </button>
          <button type="button" className="win-btn primary" onClick={onClose}>
            {t.btnOk}
          </button>
        </div>
      </div>
    </div>
  );
};
