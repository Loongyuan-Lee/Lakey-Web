import React from 'react';
import { I18nStrings } from '../core/i18n';

interface AboutModalProps {
  t: I18nStrings;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ t, onClose }) => {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="win-dialog about-dialog"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="win-titlebar">
          <span>{t.aboutTitle}</span>
          <button className="win-close-btn" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="about-body">
          <div className="about-top">
            <img src="./logo.jpg" alt="Lakey Logo" className="about-logo" />
            <div className="about-info">
              <div className="about-ver">Lakey Web — Version 2.2.0020 (Paper)</div>
              <div>Original Lakey (C) 2006-2020 DE BG1VLZ</div>
              <div>idirect3d@hotmail.com · GPLv3 Open Source</div>
              <div className="about-73">VY 73 ^_^</div>
              <div className="about-link">
                <a
                  href="https://github.com/idirect3d/lakey"
                  target="_blank"
                  rel="noreferrer"
                >
                  github.com/idirect3d/lakey
                </a>
              </div>
            </div>
          </div>
          <div className="about-cq">
            -.-. --.- -.-. --.- -.-. --.- -.-. --.- -.-. --.- -.-. --.- -.-. --.-
          </div>
        </div>
        <div className="win-dialog-footer">
          <button type="button" className="win-btn primary" onClick={onClose}>
            {t.btnOk}
          </button>
        </div>
      </div>
    </div>
  );
};
