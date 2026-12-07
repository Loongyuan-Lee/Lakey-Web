import React, { useEffect, useState } from 'react';
import { I18nStrings } from '../core/i18n';
import { KeyerAlgorithm } from '../core/keyerEngine';
import { KOCH_RECOMMENDED_ORDER, paramsToWpm, wpmToParams } from '../core/morseTable';
import { NetworkStatus } from '../core/networkEngine';
import { LakeySerialEngine, SerialInputState } from '../core/serialEngine';
import {
  formatKeyCodeLabel,
  KEY_ADAPTER_PRESETS,
  LakeySettings,
  sanitizeSettings,
  SerialKeyPin,
} from '../core/settings';

interface SettingsModalProps {
  settings: LakeySettings;
  t: I18nStrings;
  networkStatus: NetworkStatus;
  serialConnected: boolean;
  serialInputState: SerialInputState;
  onConnectSerial: () => Promise<boolean>;
  onDisconnectSerial: () => Promise<void>;
  onSave: (next: LakeySettings) => void;
  onClose: () => void;
}

type TabKey = 'general' | 'send' | 'recv' | 'koch' | 'network' | 'io';
type CaptureTarget = null | 'straight' | 'leftPaddle' | 'rightPaddle';

interface NumericInputProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  isFloat?: boolean;
  style?: React.CSSProperties;
  onCommit: (val: number) => void;
}

/**
 * Controlled numeric input that lets users freely backspace/clear/retype without snapping mid-edit,
 * while propagating valid in-range numbers immediately and clamping cleanly on blur.
 */
const NumericInput: React.FC<NumericInputProps> = ({
  value,
  min,
  max,
  step,
  isFloat = false,
  style,
  onCommit,
}) => {
  const [text, setText] = useState<string>(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(String(value));
    }
  }, [value, focused]);

  const parseAndClamp = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = isFloat ? parseFloat(trimmed) : parseInt(trimmed, 10);
    if (!Number.isFinite(n)) return null;
    return Math.max(min, Math.min(max, n));
  };

  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      style={style}
      value={text}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        const trimmed = raw.trim();
        if (!trimmed) return;
        const n = isFloat ? parseFloat(trimmed) : parseInt(trimmed, 10);
        if (Number.isFinite(n) && n >= min && n <= max) {
          onCommit(n);
        }
      }}
      onBlur={() => {
        setFocused(false);
        const clamped = parseAndClamp(text);
        if (clamped !== null) {
          onCommit(clamped);
          setText(String(clamped));
        } else {
          setText(String(value));
        }
      }}
    />
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  t,
  networkStatus,
  serialConnected,
  serialInputState,
  onConnectSerial,
  onDisconnectSerial,
  onSave,
  onClose,
}) => {
  const [tab, setTab] = useState<TabKey>('general');
  const [draft, setDraft] = useState<LakeySettings>({
    ...settings,
    hosts: settings.hosts.map((h) => ({ ...h })),
  });

  const [wpmText, setWpmText] = useState<string>(() =>
    String(
      paramsToWpm({
        di: settings.shortHit,
        dah: settings.longHit,
        hdelay: settings.hitDelay,
        ldelay: settings.letterDelay,
        wdelay: settings.wordDelay,
      })
    )
  );
  const [wpmDirty, setWpmDirty] = useState(false);

  // Network add host form
  const [hostInput, setHostInput] = useState('');
  const [portInput, setPortInput] = useState(String(settings.localPort));
  const [selectedHostIdx, setSelectedHostIdx] = useState<number>(-1);
  const [captureTarget, setCaptureTarget] = useState<CaptureTarget>(null);

  // Window-level capture listener so Left/Right Shift, Ctrl, Enter, Space, etc. capture cleanly
  useEffect(() => {
    if (!captureTarget) return;
    const onCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setCaptureTarget(null);
        return;
      }
      const codeStr = e.code || e.key;
      const keyCode = e.keyCode || e.which || 13;
      if (captureTarget === 'straight') {
        setDraft((prev) => ({ ...prev, cwKeyCodeStr: codeStr, cwKeyCode: keyCode }));
      } else if (captureTarget === 'leftPaddle') {
        setDraft((prev) => ({ ...prev, leftPaddleCode: codeStr }));
      } else if (captureTarget === 'rightPaddle') {
        setDraft((prev) => ({ ...prev, rightPaddleCode: codeStr }));
      }
      setCaptureTarget(null);
    };
    window.addEventListener('keydown', onCapture, true);
    return () => window.removeEventListener('keydown', onCapture, true);
  }, [captureTarget]);

  const applyWpmToDraft = (rawStr: string, base: LakeySettings): LakeySettings => {
    const parsed = parseInt(rawStr.trim(), 10);
    if (!Number.isFinite(parsed)) return base;
    const safe = Math.max(5, Math.min(60, parsed));
    const p = wpmToParams(safe);
    return {
      ...base,
      shortHit: p.di,
      longHit: p.dah,
      hitDelay: p.hdelay,
      letterDelay: p.ldelay,
      wordDelay: p.wdelay,
      sendSpeedWpm: Math.max(5, Math.min(30, safe)),
    };
  };

  const handleWpmBlur = () => {
    const parsed = parseInt(wpmText.trim(), 10);
    if (!Number.isFinite(parsed)) {
      const calc = paramsToWpm({
        di: draft.shortHit,
        dah: draft.longHit,
        hdelay: draft.hitDelay,
        ldelay: draft.letterDelay,
        wdelay: draft.wordDelay,
      });
      setWpmText(String(calc));
      setWpmDirty(false);
      return;
    }
    const safe = Math.max(5, Math.min(60, parsed));
    setWpmText(String(safe));
    setDraft((prev) => applyWpmToDraft(String(safe), prev));
    setWpmDirty(false);
  };

  const handleCalcSpeed = () => {
    const calc = paramsToWpm({
      di: draft.shortHit,
      dah: draft.longHit,
      hdelay: draft.hitDelay,
      ldelay: draft.letterDelay,
      wdelay: draft.wordDelay,
    });
    setWpmText(String(calc));
    setWpmDirty(false);
    setDraft((prev) => ({ ...prev, sendSpeedWpm: Math.max(5, Math.min(30, calc)) }));
  };

  const handleAddHost = () => {
    const hostName = hostInput.trim();
    const portNum = parseInt(portInput, 10);
    if (!hostName) return;
    if (Number.isNaN(portNum) || portNum <= 0 || portNum >= 65535) return;
    setDraft((prev) => ({
      ...prev,
      hosts: [...prev.hosts, { hostName, port: String(portNum) }],
    }));
    setHostInput('');
  };

  const handleDelHost = () => {
    if (selectedHostIdx < 0 || selectedHostIdx >= draft.hosts.length) return;
    setDraft((prev) => ({
      ...prev,
      hosts: prev.hosts.filter((_, i) => i !== selectedHostIdx),
    }));
    setSelectedHostIdx(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (captureTarget) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const handleConfirmSave = () => {
    const withWpm = wpmDirty ? applyWpmToDraft(wpmText, draft) : draft;
    const sanitized = sanitizeSettings(withWpm, settings);
    onSave(sanitized);
    onClose();
  };

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'general', label: t.tabGeneral },
    { key: 'send', label: t.tabSend },
    { key: 'recv', label: t.tabRecv },
    { key: 'koch', label: t.tabKoch },
    { key: 'network', label: t.tabNetwork },
    { key: 'io', label: t.tabIO },
  ];

  const serialSupported = LakeySerialEngine.isSupported();

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="win-dialog settings-dialog"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="win-titlebar">
          <span>{t.settingsTitle}</span>
          <button className="win-close-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="settings-body">
          <div className="win-tabs">
            {tabs.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`win-tab ${tab === item.key ? 'active' : ''}`}
                onClick={() => {
                  if (tab === 'general' && wpmDirty) {
                    handleWpmBlur();
                  }
                  setTab(item.key);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="win-tab-panel">
            {tab === 'general' && (
              <>
                <fieldset className="win-fieldset">
                  <legend>{t.cwRuleGroup}</legend>
                  <div className="form-grid-3">
                    <label>
                      <span>{t.diLen}</span>
                      <NumericInput
                        min={10}
                        max={2000}
                        value={draft.shortHit}
                        onCommit={(v) => {
                          setWpmDirty(false);
                          setDraft((prev) => ({ ...prev, shortHit: v }));
                        }}
                      />
                      <span className="unit">(ms)</span>
                    </label>
                    <label>
                      <span>{t.hitDelay}</span>
                      <NumericInput
                        min={10}
                        max={2000}
                        value={draft.hitDelay}
                        onCommit={(v) => {
                          setWpmDirty(false);
                          setDraft((prev) => ({ ...prev, hitDelay: v }));
                        }}
                      />
                      <span className="unit">(ms)</span>
                    </label>
                    <label>
                      <span>{t.keySpeed}</span>
                      <input
                        type="number"
                        min={5}
                        max={60}
                        value={wpmText}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setWpmText(raw);
                          setWpmDirty(true);
                          const n = parseInt(raw.trim(), 10);
                          if (Number.isFinite(n) && n >= 5 && n <= 60) {
                            setDraft((prev) => applyWpmToDraft(String(n), prev));
                          }
                        }}
                        onBlur={handleWpmBlur}
                      />
                      <span className="unit">(wpm)</span>
                    </label>

                    <label>
                      <span>{t.dahLen}</span>
                      <NumericInput
                        min={20}
                        max={5000}
                        value={draft.longHit}
                        onCommit={(v) => {
                          setWpmDirty(false);
                          setDraft((prev) => ({ ...prev, longHit: v }));
                        }}
                      />
                      <span className="unit">(ms)</span>
                    </label>
                    <label>
                      <span>{t.letterDelay}</span>
                      <NumericInput
                        min={20}
                        max={5000}
                        value={draft.letterDelay}
                        onCommit={(v) => {
                          setWpmDirty(false);
                          setDraft((prev) => ({ ...prev, letterDelay: v }));
                        }}
                      />
                      <span className="unit">(ms)</span>
                    </label>
                    <div className="calc-btn-cell">
                      <button type="button" className="win-btn full" onClick={handleCalcSpeed}>
                        {t.calcSpeed}
                      </button>
                    </div>
                  </div>
                </fieldset>
                <p className="tab-desc">{t.generalHint}</p>
              </>
            )}

            {tab === 'send' && (
              <>
                <fieldset className="win-fieldset">
                  <legend>{t.sendGroup}</legend>
                  <div className="form-grid-2">
                    <label>
                      <span>{t.toneFreq}</span>
                      <NumericInput
                        step={10}
                        min={150}
                        max={3000}
                        isFloat
                        value={draft.beepFreq}
                        onCommit={(v) => setDraft((prev) => ({ ...prev, beepFreq: v }))}
                      />
                      <span className="unit">(Hz)</span>
                    </label>
                    <label>
                      <span>{t.idleStop}</span>
                      <NumericInput
                        min={100}
                        max={5000}
                        value={draft.sendIdleLimit}
                        onCommit={(v) => setDraft((prev) => ({ ...prev, sendIdleLimit: v }))}
                      />
                      <span className="unit">(ms)</span>
                    </label>

                    <label>
                      <span>{t.toneVol}</span>
                      <NumericInput
                        step={0.05}
                        min={0}
                        max={1}
                        isFloat
                        value={draft.beepVol}
                        onCommit={(v) => setDraft((prev) => ({ ...prev, beepVol: v }))}
                      />
                      <span className="unit">0~1.0</span>
                    </label>
                    <label>
                      <span>{t.wordDelay}</span>
                      <NumericInput
                        min={20}
                        max={5000}
                        value={draft.wordDelay}
                        onCommit={(v) => setDraft((prev) => ({ ...prev, wordDelay: v }))}
                      />
                      <span className="unit">(ms)</span>
                    </label>

                    <label>
                      <span>{t.sampleInterval}</span>
                      <NumericInput
                        min={5}
                        max={100}
                        value={draft.sendJournalPeriod}
                        onCommit={(v) => setDraft((prev) => ({ ...prev, sendJournalPeriod: v }))}
                      />
                      <span className="unit">(ms)</span>
                    </label>
                  </div>
                </fieldset>

                <fieldset className="win-fieldset">
                  <legend>{t.keyerGroup}</legend>
                  <div className="keyer-config-grid">
                    <label className="keyer-select-row">
                      <span>{t.keyerModeLabel}</span>
                      <select
                        className="wide-select"
                        value={draft.keyerMode}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            keyerMode: e.target.value as KeyerAlgorithm,
                          }))
                        }
                      >
                        <option value="classic">{t.keyerModeClassic}</option>
                        <option value="iambicA">{t.keyerModeIambicA}</option>
                        <option value="iambicB">{t.keyerModeIambicB}</option>
                        <option value="bug">{t.keyerModeBug}</option>
                      </select>
                    </label>

                    <label className="keyer-select-row">
                      <span>{t.keyPresetLabel}</span>
                      <select
                        className="wide-select"
                        value={
                          KEY_ADAPTER_PRESETS.find(
                            (p) =>
                              p.cwKeyCodeStr === draft.cwKeyCodeStr &&
                              p.leftPaddleCode === draft.leftPaddleCode &&
                              p.rightPaddleCode === draft.rightPaddleCode
                          )?.id || 'custom'
                        }
                        onChange={(e) => {
                          const preset = KEY_ADAPTER_PRESETS.find((p) => p.id === e.target.value);
                          if (preset) {
                            setDraft((prev) => ({
                              ...prev,
                              cwKeyCodeStr: preset.cwKeyCodeStr,
                              cwKeyCode: preset.cwKeyCode,
                              leftPaddleCode: preset.leftPaddleCode,
                              rightPaddleCode: preset.rightPaddleCode,
                            }));
                          }
                        }}
                      >
                        {KEY_ADAPTER_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {settings.lang === 'zh' ? p.labelZh : p.labelEn}
                          </option>
                        ))}
                        <option value="custom">
                          {settings.lang === 'zh' ? '自定义按键' : 'Custom Bindings'}
                        </option>
                      </select>
                    </label>

                    <div className="key-bind-cards">
                      <div className="key-bind-item">
                        <span className="key-bind-label">{t.cwKey}</span>
                        <code className="key-bind-badge">
                          {formatKeyCodeLabel(draft.cwKeyCodeStr)}
                        </code>
                        <button
                          type="button"
                          className={`win-btn mini ${captureTarget === 'straight' ? 'active' : ''}`}
                          onClick={() =>
                            setCaptureTarget((curr) => (curr === 'straight' ? null : 'straight'))
                          }
                        >
                          {captureTarget === 'straight' ? t.capturingPrompt : t.btnCaptureKey}
                        </button>
                      </div>

                      <div className="key-bind-item">
                        <span className="key-bind-label">{t.leftPaddleKey}</span>
                        <code className="key-bind-badge">
                          {formatKeyCodeLabel(draft.leftPaddleCode)}
                        </code>
                        <button
                          type="button"
                          className={`win-btn mini ${captureTarget === 'leftPaddle' ? 'active' : ''}`}
                          onClick={() =>
                            setCaptureTarget((curr) => (curr === 'leftPaddle' ? null : 'leftPaddle'))
                          }
                        >
                          {captureTarget === 'leftPaddle' ? t.capturingPrompt : t.btnCaptureKey}
                        </button>
                      </div>

                      <div className="key-bind-item">
                        <span className="key-bind-label">{t.rightPaddleKey}</span>
                        <code className="key-bind-badge">
                          {formatKeyCodeLabel(draft.rightPaddleCode)}
                        </code>
                        <button
                          type="button"
                          className={`win-btn mini ${captureTarget === 'rightPaddle' ? 'active' : ''}`}
                          onClick={() =>
                            setCaptureTarget((curr) =>
                              curr === 'rightPaddle' ? null : 'rightPaddle'
                            )
                          }
                        >
                          {captureTarget === 'rightPaddle' ? t.capturingPrompt : t.btnCaptureKey}
                        </button>
                      </div>
                    </div>
                  </div>
                </fieldset>
                <p className="tab-desc">{t.sendHint}</p>
              </>
            )}

            {tab === 'recv' && (
              <>
                <fieldset className="win-fieldset">
                  <legend>{t.recvGroup}</legend>
                  <div className="form-grid-2">
                    <label>
                      <span>{t.sampleCount}</span>
                      <select
                        value={draft.recvAnalyzeSamples}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            recvAnalyzeSamples: parseInt(e.target.value, 10) || 512,
                          }))
                        }
                      >
                        <option value={256}>256</option>
                        <option value={512}>512</option>
                        <option value={1024}>1024</option>
                        <option value={2048}>2048</option>
                      </select>
                      <span className="unit">{t.sampleUnit}</span>
                    </label>
                    <label>
                      <span>{t.thresholdLevel}</span>
                      <NumericInput
                        step={0.05}
                        min={0.02}
                        max={1}
                        isFloat
                        value={draft.recvThreshold}
                        onCommit={(v) => setDraft((prev) => ({ ...prev, recvThreshold: v }))}
                      />
                      <span className="unit">0~1.0</span>
                    </label>

                    <label>
                      <span>{t.sampleInterval}</span>
                      <NumericInput
                        min={5}
                        max={100}
                        value={draft.recvJournalPeriod}
                        onCommit={(v) => setDraft((prev) => ({ ...prev, recvJournalPeriod: v }))}
                      />
                      <span className="unit">(ms)</span>
                    </label>
                    <label>
                      <span>{t.startFreq}</span>
                      <NumericInput
                        step={50}
                        min={100}
                        max={11900}
                        value={draft.recvFreqStart}
                        onCommit={(v) => setDraft((prev) => ({ ...prev, recvFreqStart: v }))}
                      />
                      <span className="unit">(Hz)</span>
                    </label>

                    <label>
                      <span>{t.idleStop}</span>
                      <NumericInput
                        min={100}
                        max={5000}
                        value={draft.recvIdleLimit}
                        onCommit={(v) => setDraft((prev) => ({ ...prev, recvIdleLimit: v }))}
                      />
                      <span className="unit">(ms)</span>
                    </label>
                    <label>
                      <span>{t.endFreq}</span>
                      <NumericInput
                        step={50}
                        min={150}
                        max={12000}
                        value={draft.recvFreqEnd}
                        onCommit={(v) => setDraft((prev) => ({ ...prev, recvFreqEnd: v }))}
                      />
                      <span className="unit">(Hz)</span>
                    </label>
                  </div>
                </fieldset>
                <p className="tab-desc">{t.recvHint}</p>
              </>
            )}

            {tab === 'koch' && (
              <>
                <fieldset className="win-fieldset">
                  <legend>{t.kochGroup}</legend>
                  <div className="koch-form">
                    <label className="koch-row">
                      <span>{t.kochCharset}</span>
                      <input
                        type="text"
                        className="mono-input full-input"
                        value={draft.kochChars}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            kochChars: e.target.value.toUpperCase(),
                          }))
                        }
                      />
                    </label>
                    <div className="koch-row-inline">
                      <label>
                        <span>{t.kochWordLen}</span>
                        <NumericInput
                          min={1}
                          max={20}
                          style={{ width: 58 }}
                          value={draft.kochWordLen}
                          onCommit={(v) => setDraft((prev) => ({ ...prev, kochWordLen: v }))}
                        />
                      </label>
                      <label className="koch-slider">
                        <span>{t.kochQuickLevel}</span>
                        <input
                          type="range"
                          min={2}
                          max={KOCH_RECOMMENDED_ORDER.length}
                          value={Math.max(
                            2,
                            Math.min(KOCH_RECOMMENDED_ORDER.length, draft.kochChars.length)
                          )}
                          onChange={(e) => {
                            const n = parseInt(e.target.value, 10);
                            setDraft((prev) => ({
                              ...prev,
                              kochChars: KOCH_RECOMMENDED_ORDER.slice(0, n),
                            }));
                          }}
                        />
                        <strong>{draft.kochChars.length}</strong>
                      </label>
                    </div>
                  </div>
                </fieldset>
                <p className="tab-desc">{t.kochHint}</p>
                <div className="koch-ref-box">
                  <div>{t.kochOrderTitle}</div>
                  <code>
                    {KOCH_RECOMMENDED_ORDER.split('').join(' ')} &lt;BT&gt; &lt;SK&gt; &lt;AR&gt;
                  </code>
                </div>
              </>
            )}

            {tab === 'network' && (
              <>
                <fieldset className="win-fieldset">
                  <legend>{t.netGroup}</legend>
                  <div className="net-top-row">
                    <label>
                      <span>{t.localPort}</span>
                      <NumericInput
                        min={1}
                        max={65534}
                        style={{ width: 68 }}
                        value={draft.localPort}
                        onCommit={(v) => setDraft((prev) => ({ ...prev, localPort: v }))}
                      />
                    </label>
                    <label>
                      <span>{t.myPeerId}</span>
                      <input
                        type="text"
                        style={{ width: 120 }}
                        value={draft.peerId}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, peerId: e.target.value.trim() }))
                        }
                      />
                    </label>
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={draft.networkEnabled}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, networkEnabled: e.target.checked }))
                        }
                      />
                      <span>{t.enableNet}</span>
                    </label>
                  </div>

                  <div className="net-add-row">
                    <label>
                      <span>{t.hostIp}</span>
                      <input
                        type="text"
                        placeholder="LAKEY-1234"
                        value={hostInput}
                        onChange={(e) => setHostInput(e.target.value)}
                      />
                    </label>
                    <label>
                      <span>{t.hostPort}</span>
                      <input
                        type="number"
                        style={{ width: 62 }}
                        value={portInput}
                        onChange={(e) => setPortInput(e.target.value)}
                      />
                    </label>
                    <button type="button" className="win-btn" onClick={handleAddHost}>
                      {t.btnAdd}
                    </button>
                    <button type="button" className="win-btn" onClick={handleDelHost}>
                      {t.btnDel}
                    </button>
                  </div>

                  <div className="host-list-box">
                    <div className="host-list-head">
                      <span>{t.colHost}</span>
                      <span>{t.colPort}</span>
                    </div>
                    <div className="host-list-body">
                      {draft.hosts.length === 0 ? (
                        <div className="host-list-empty">—</div>
                      ) : (
                        draft.hosts.map((h, idx) => (
                          <div
                            key={`${h.hostName}-${idx}`}
                            className={`host-list-row ${selectedHostIdx === idx ? 'selected' : ''}`}
                            onClick={() => setSelectedHostIdx(idx)}
                          >
                            <span>{h.hostName}</span>
                            <span>{h.port}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  {networkStatus.active && (
                    <div className="net-status-line">
                      ID: <strong>{networkStatus.localPeerId}</strong> |{' '}
                      {networkStatus.peerReady ? 'P2P Ready' : 'Connecting...'} | {t.netPeers}:{' '}
                      {networkStatus.connectedPeers.length}
                      {networkStatus.error ? ` (${networkStatus.error})` : ''}
                    </div>
                  )}
                </fieldset>
                <p className="tab-desc">{t.netHint}</p>
              </>
            )}

            {tab === 'io' && (
              <>
                <fieldset className="win-fieldset">
                  <legend>{t.ioGroup}</legend>
                  <div className="io-row">
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={draft.extPortEnable}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, extPortEnable: e.target.checked }))
                        }
                      />
                      <span>{t.ioEnable}</span>
                    </label>
                    <label>
                      <span>{t.ioAddr}</span>
                      <input type="text" readOnly style={{ width: 52 }} value={draft.extPortAddr} />
                    </label>
                    <label>
                      <span>{t.ioOpen}</span>
                      <input
                        type="text"
                        maxLength={2}
                        style={{ width: 36 }}
                        value={draft.openByte}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, openByte: e.target.value.toUpperCase() }))
                        }
                      />
                    </label>
                    <label>
                      <span>{t.ioClose}</span>
                      <input
                        type="text"
                        maxLength={2}
                        style={{ width: 36 }}
                        value={draft.closeByte}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            closeByte: e.target.value.toUpperCase(),
                          }))
                        }
                      />
                    </label>
                  </div>

                  <div className="io-serial-row">
                    <label>
                      <span>{t.ioSerialPin}</span>
                      <select
                        value={draft.serialPin}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            serialPin: e.target.value as SerialKeyPin,
                          }))
                        }
                      >
                        <option value="dtr">DTR</option>
                        <option value="rts">RTS</option>
                        <option value="both">DTR + RTS</option>
                      </select>
                    </label>
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={draft.serialInvert}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, serialInvert: e.target.checked }))
                        }
                      />
                      <span>{t.ioSerialInvert}</span>
                    </label>
                    {serialSupported ? (
                      serialConnected ? (
                        <button
                          type="button"
                          className="win-btn"
                          onClick={() => void onDisconnectSerial()}
                        >
                          {t.ioSerialDisconnect}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="win-btn"
                          onClick={() => void onConnectSerial()}
                        >
                          {t.ioSerialConnect}
                        </button>
                      )
                    ) : (
                      <span className="io-unsupported">{t.ioSerialUnsupported}</span>
                    )}
                    {serialConnected && (
                      <span className="io-connected-pill">{t.ioSerialConnected}</span>
                    )}
                  </div>
                </fieldset>

                <fieldset className="win-fieldset">
                  <legend>{t.ioInputGroup}</legend>
                  <div className="io-input-col">
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={draft.serialInputEnable}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, serialInputEnable: e.target.checked }))
                        }
                      />
                      <span>{t.ioInputEnable}</span>
                    </label>
                    <div className="io-row" style={{ marginBottom: 0 }}>
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={draft.serialInputInvert}
                          onChange={(e) =>
                            setDraft((prev) => ({ ...prev, serialInputInvert: e.target.checked }))
                          }
                        />
                        <span>{t.ioInputInvert}</span>
                      </label>
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={draft.serialInputBiasPower}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              serialInputBiasPower: e.target.checked,
                            }))
                          }
                        />
                        <span>{t.ioInputBias}</span>
                      </label>
                    </div>
                    {serialConnected && (
                      <div className="serial-live-leds">
                        <span className={`serial-led-pill ${serialInputState.left ? 'on' : ''}`}>
                          ● CTS ({settings.lang === 'zh' ? '手键/左桨' : 'Key/Left'})
                        </span>
                        <span className={`serial-led-pill ${serialInputState.right ? 'on' : ''}`}>
                          ● DSR ({settings.lang === 'zh' ? '右桨' : 'Right'})
                        </span>
                      </div>
                    )}
                  </div>
                </fieldset>

                <p className="tab-desc">{t.ioDesc}</p>
                <div className="io-warn-box">{t.ioWarn}</div>
              </>
            )}
          </div>

          <div className="win-dialog-footer">
            <button type="button" className="win-btn" onClick={onClose}>
              {t.btnCancel}
            </button>
            <button type="button" className="win-btn primary" onClick={handleConfirmSave}>
              {t.btnOk}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
