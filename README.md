<div align="center">

# Lakey Web

**A faithful, zero-install web port of the classic CW / Morse code training tool [idirect3d/lakey](https://github.com/idirect3d/lakey) (v2.2 Paper).**

[English](./README.md) · [简体中文](./README_ZH.md)

[![Deploy to GitHub Pages](https://github.com/Loongyuan-Lee/Lakey-Web/actions/workflows/deploy.yml/badge.svg)](https://github.com/Loongyuan-Lee/Lakey-Web/actions/workflows/deploy.yml)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](./LICENSE)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

**[Live Demo (Cloudflare Pages)](https://lakey-web.pages.dev)** · **[Mirror (GitHub Pages)](https://loongyuan-lee.github.io/Lakey-Web/)**

<br />

![Lakey Web Workbench Preview](./docs/preview.png)

</div>

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Keyboard & Mouse Controls](#keyboard--mouse-controls)
- [Quick Start](#quick-start)
- [Deployment](#deployment)
- [Project Structure](#project-structure)
- [Credits & License](#credits--license)

---

## Overview

**Lakey Web** brings every core DSP, keying, decoding, and training capability of the beloved Windows amateur-radio software **Lakey 2.2 (Paper)** by **BG1VLZ** directly into modern web browsers—reimagined with a responsive full-viewport SDR-style workbench, native Dark/Light themes, serverless P2P WebRTC QSO, and Web Serial hardware transceiver keying.

No downloads, no backend server required, and 100% open source under **GPL-3.0**.

---

## Features

### 1. Four CW Sending Modes & Universal Keyer / Adapter Compatibility
- **Manual Straight Key (`Manual`)**: Key with the on-screen CW pad (mouse/touch), `Enter`, or **any custom keyboard / USB HID CW adapter** via one-click **Key Capture** in Settings → Send (distinguishes exact physical keys like `ShiftLeft`/`ShiftRight` and `ControlLeft`/`ControlRight`).
- **Multi-Mode Paddle Keyer (`Auto(L/R)` / `Auto(R/L)`)**: Built-in **Iambic B** (default), **Iambic A**, **Lakey Classic**, and semi-automatic **Bug** keyer algorithms with dual-button mouse squeeze on the CW pad and one-click USB adapter presets (**Lakey Default**, **VBand L/R Ctrl**, **VBand `[` / `]`**, **L/R Shift**, **Z / X**, **Arrow Keys**).
- **Direct Keyboard & 42-Key Morse Keypad**: Type letters, digits, or punctuation directly on your keyboard or click the 42-key visual keypad to enqueue up to **8,192 characters**.
- **Text File Streaming**: Load any `.txt` script (`F6`) into the transmit queue with instant Pause/Continue (`F5`) and Clear controls.

### 2. Real-Time Oscilloscope, FFT Spectrum & Waterfall Spectrogram
- **Dual Audio Input Sources**:
  - **Internal Loopback** (default): Immediately visualizes your own sidetone, QRM interference, and decoded Morse with zero hardware required.
  - **Microphone / Line-In**: Captures raw un-processed audio (`echoCancellation`, `noiseSuppression`, and `autoGainControl` disabled) from a real receiver to decode on-air CW signals.
- **Oscilloscope & FFT Analyzer**: Logarithmic `100 Hz – 16 kHz` frequency ruler, `dB` / `%` vertical scale, cubic-decay peak-hold dots (`~~~`), passband window highlight (`recvFreqStart – recvFreqEnd`), waveform gain cycling (`W`, `+6 dB` to `+30 dB`), and display freeze (`Pause`).
- **Time-Frequency Waterfall Spectrogram**: Low frequencies at bottom, adjustable brightness via the **Spec Gain (dB)** knob, plus `1:1 BIN` zoom toggle.
- **Authentic Shortwave QRM / QRN Simulator (`Disturb`)**: Faithful Web Audio `AudioWorklet` port of Lakey's `CSinSound::FillNoises` DSP (white static + wandering heterodyne carrier + intermittent 50 Hz AC hum).

### 3. Training Modes & Portable WAV Export
- **Koch Copy Training (`Ctrl+K`)**: Classic Ludwig Koch reflex-training copy pad with configurable character set, group length, real-time red error highlighting, elapsed timer, accuracy stats, and reference comparison.
- **Send Training**: Load a `.txt` script or built-in HAM QSO sample, key manually/by paddle, and receive a full PARIS-standard WPM & accuracy report with downloadable `.jrn` journal output.
- **CW & Koch WAV Generator**: Pure client-side 16-bit mono PCM `.wav` encoder with click-free raised-cosine ramps for portable mobile listening practice.

### 4. Full Configuration, Serverless Network QSO & Hardware Keying
- **6-Tab Settings & `lakey.ini` Compatibility**: Configure General (PARIS WPM calculator), Send, Receive, Koch, Network, and I/O parameters; persist locally in `localStorage` and export/import `lakey.ini`.
- **Serverless Network CW QSO**:
  - Instant offline same-browser multi-tab QSO via `BroadcastChannel`.
  - Cross-Internet low-latency P2P CW QSO via WebRTC DataChannels (`PeerJS`), with automatic incoming peer discovery.
- **Web Serial Hardware Keying & Physical Key Input (I/O)**: From desktop Chrome/Edge, key real CW transceivers via USB-to-Serial `DTR` / `RTS` output pins *and* connect physical straight keys or dual paddles via `CTS` / `DSR` input lines (with optional polarity inversion and `DTR+RTS` bias power).
- **Responsive Design & Native Themes**: Edge-to-edge fluid layout adapting from mobile phones to 4K monitors, with crisp `ResizeObserver` HiDPI canvases and one-click Dark/Light & English/Chinese switching.

---

## Keyboard & Mouse Controls

| Control / Shortcut | Action |
| :--- | :--- |
| `Enter` (customizable) / Hold **CW Pad** | Manual CW key down / up (supports USB HID straight-key adapters via Key Capture) |
| `Tab` | Cycle keying mode: `Manual` → `Auto(L/R)` → `Auto(R/L)` (`Classic` / `Iambic A` / `Iambic B` / `Bug`) |
| **CW Pad** L/R Squeeze or Bound Paddles (`[` `]`, `L/R Ctrl`, `L/R Shift`, `Z`/`X`, `←`/`→`) | Di / Dah paddle keying in Auto mode (VBand & custom USB paddle adapters supported) |
| `A–Z`, `0–9`, `?`, `/`, `(`, `-`, `.`, `,`, `Space` | Queue character for automatic CW transmission |
| `F5` | Pause / Continue transmit queue |
| `F6` | Open `.txt` file to send |
| `F7` | Toggle shortwave `Disturb` (QRM/QRN) interference |
| `Ctrl + K` | Start Koch Copy Training (`ESC` exits) |
| `Pause` | Freeze / Unfreeze oscilloscope & spectrum display |
| `Alt + ?` / `Alt + /` | Open About dialog |
| **Left-click** Spectrum / **Right-click** Spectrum | Cycle waveform gain / Cycle `LOG`, `LINEAR`, Peak-hold |
| **Right-click** Waterfall | Toggle `1:1 BIN` raw bin zoom |
| **Rotary Knobs** | Drag, mouse wheel, double-click reset, or classic Left/Right hold |

---

## Quick Start

### Prerequisites

- **Node.js** `>= 20` (recommended `22+`)
- **npm** `>= 10`

### Local Development

```bash
# 1. Clone the repository
git clone https://github.com/Loongyuan-Lee/Lakey-Web.git
cd Lakey-Web

# 2. Install dependencies
npm install

# 3. Start the Vite development server
npm run dev

# 4. Type-check and build for production
npm run build

# 5. Preview the production build locally
npm run preview
```

---

## Deployment

Lakey Web compiles to pure static assets in `dist/` (`base: './'`) and deploys for free on any static host:

### Option 1: GitHub Pages (Automated)
1. Push to the `main` branch.
2. In your repository, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. The included workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) automatically builds and publishes to `https://loongyuan-lee.github.io/Lakey-Web/`.

### Option 2: Cloudflare Pages
1. Connect this GitHub repository in **Cloudflare Dashboard → Workers & Pages → Create → Pages**.
2. Set **Build command** to `npm run build`, **Build output directory** to `dist`, and environment variable `NODE_VERSION=22`.
3. Deploy to get a free `*.pages.dev` HTTPS domain (e.g. [`https://lakey-web.pages.dev`](https://lakey-web.pages.dev)) or bind your own custom domain.

---

## Project Structure

```text
Lakey-Web/
├── .github/workflows/
│   └── deploy.yml                # GitHub Pages automated CI/CD workflow
├── docs/
│   └── preview.png               # Workbench preview screenshot
├── public/
│   ├── favicon.svg               # Vector CW waveform icon
│   └── logo.jpg                  # Classic Lakey logo (from idirect3d/lakey)
├── src/
│   ├── core/
│   │   ├── audioEngine.ts        # Web Audio CW sidetone, QRM AudioWorklet, Mic/Loopback capture
│   │   ├── keyerEngine.ts        # Classic, Iambic A, Iambic B & Bug paddle keyer state machine
│   │   ├── fft.ts                # Radix-2 Cooley-Tukey FFT & waveform trigger sync
│   │   ├── morseTable.ts         # 42-char Morse bitmask table & PARIS WPM math
│   │   ├── morseParser.ts        # Binary-tree Morse decoder & jitter filter
│   │   ├── wavExport.ts          # 16-bit PCM RIFF WAVE generator & Koch sample builder
│   │   ├── networkEngine.ts      # BroadcastChannel + PeerJS WebRTC serverless QSO
│   │   ├── serialEngine.ts       # Web Serial API DTR/RTS keying output & CTS/DSR physical key input
│   │   ├── settings.ts           # Settings, USB adapter presets, validation & lakey.ini I/O
│   │   └── i18n.ts               # Bilingual Chinese / English strings
│   ├── components/
│   │   ├── WaveCaptureCanvas.tsx # HiDPI ResizeObserver oscilloscope & FFT analyzer
│   │   ├── SpectrogramCanvas.tsx # HiDPI ResizeObserver scrolling waterfall spectrogram
│   │   ├── JournalPanelCanvas.tsx# Theme-aware scrolling Receive/Send Morse tape
│   │   ├── RotaryKnob.tsx        # SVG rotary dial (drag/wheel/hold/double-click)
│   │   ├── SettingsModal.tsx     # 6-tab settings modal with numeric validation
│   │   ├── KochCopyPadModal.tsx  # Real-time red-highlight Koch copy training pad
│   │   ├── SendTrainingModal.tsx # Send practice setup, PARIS WPM stats & .jrn export
│   │   ├── PromptWaveModal.tsx   # Custom text-to-WAV generator dialog
│   │   ├── ManualModal.tsx       # Built-in user manual & CW learning guide
│   │   └── AboutModal.tsx        # Classic About dialog
│   ├── App.tsx                   # Main full-viewport workbench & keyer state machine
│   ├── styles.css                # Responsive CSS with native Dark/Light themes
│   └── main.tsx                  # React entry point
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── LICENSE                       # GNU General Public License v3.0
```

---

## Credits & License

- Original **Lakey** desktop software created by **BG1VLZ** ([idirect3d/lakey](https://github.com/idirect3d/lakey)).
- Released under the **[GNU General Public License v3.0 (GPL-3.0)](./LICENSE)** in compliance with the original project.

VY 73! `-.-. --.-`
