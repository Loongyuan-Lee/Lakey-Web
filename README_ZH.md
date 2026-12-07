<div align="center">

# Lakey Web

**经典开源摩尔斯电码 (CW) 练习软件 [idirect3d/lakey](https://github.com/idirect3d/lakey)（v2.2 Paper）的零安装纯前端完整复刻版**

[English](./README.md) · [简体中文](./README_ZH.md)

[![Deploy to GitHub Pages](https://github.com/Loongyuan-Lee/Lakey-Web/actions/workflows/deploy.yml/badge.svg)](https://github.com/Loongyuan-Lee/Lakey-Web/actions/workflows/deploy.yml)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](./LICENSE)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

**[在线体验（Cloudflare Pages 主站）](https://lakey-web.pages.dev)** · **[备用镜像（GitHub Pages）](https://loongyuan-lee.github.io/Lakey-Web/)**

<br />

![Lakey Web 工作台界面预览](./docs/preview.png)

</div>

---

## 目录

- [项目简介](#项目简介)
- [核心功能](#核心功能)
- [快捷键与操控指南](#快捷键与操控指南)
- [快速开始](#快速开始)
- [免费部署上线](#免费部署上线)
- [项目结构](#项目结构)
- [致谢与开源协议](#致谢与开源协议)

---

## 项目简介

**Lakey Web** 完整移植了业余无线电爱好者 **BG1VLZ** 开发的经典 Windows CW 练习软件 **Lakey 2.2 (Paper)** 的全部核心音频 DSP、发报键控、FFT 频谱瀑布图、摩尔斯码二叉树解析与 Koch/发报训练功能，并面向现代浏览器重构为**全屏自适应 SDR 工作台界面**，新增原生深浅双主题、免服务器 WebRTC P2P 网络通联与 Web Serial 串口真机电台键控。

纯静态前端实现，无需安装、无需自建后端，遵循 **GPL-3.0** 协议完全开源免费。

---

## 核心功能

### 1. 四种发报方式与全键形 / 硬件练习器兼容
- **手动键 (`手动 / Manual`)**：鼠标/触屏按住右下角大号 `CW` 键板，或使用键盘/USB HID 练习器按键（默认 `Enter`），在 `设置 → 发送` 中支持**一键按键捕获**（精准区分左/右 `Ctrl`、左/右 `Shift` 等物理键码）自由绑定。
- **多模式双桨自动键 (`自动(左/右)` / `自动(右/左)`)**：内置 **Iambic B**（默认双桨挤压交替）、**Iambic A**、**Lakey 原版经典**与 **Bug 半自动键**四种专业电键算法；支持在 `CW` 键板上左右键同时挤压拍发，并提供 **Lakey 默认、VBand (左/右 Ctrl)、VBand (`[` / `]`)、左/右 Shift、Z / X、方向键** 等主流 USB 练习器一键预设。
- **字符发报与 42 键速发键盘**：直接敲击键盘字母/数字/符号或点击左下角 42 个电码按键，字符自动进入发送队列（最长 **8,192 字符**）。
- **文本文件发报**：打开本地 `.txt` 报文文件（`F6`）自动发报，支持随时暂停/继续（`F5`）与清空队列。

### 2. 实时示波器、FFT 频谱分析与瀑布图
- **双音频采集源**：
  - **内录监听**（默认）：无需连接麦克风或收信机，开机即见实时发报波形、干扰频谱与收报译码。
  - **麦克风 / Line-In**：关闭浏览器回声消除、降噪与自动增益，直连收信机音频输出实现真实空中 CW 解码。
- **示波器 & FFT 频谱仪**：`100 Hz – 16 kHz` 对数频率标尺、`dB` / `%` 纵轴切换、三次衰减峰值保持浮标（`~~~`）、接收通带高亮（`起始频率 – 截止频率`）、波形增益切换（`W`, `+6 dB ~ +30 dB`）与画面冻结（`Pause`）。
- **时频瀑布图 (Spectrogram)**：遵循 v2.1 Pencil 规范低频在下、高频在上，配合 **频谱增益 (dB)** 旋钮实时调亮，支持 `1:1 BIN` 局部放大。
- **真实短波干扰模拟 (`干扰 / Disturb`)**：基于原版 `CSinSound::FillNoises` 算法在 `AudioWorklet` 中实时合成白噪声 + 漂移异频 QRM + 间歇 50 Hz 交流声干扰。

### 3. 专业听抄/发报训练与 WAV 音频导出
- **Koch 听抄训练法 (`Ctrl+K`)**：内置准备提示与抄报栏，支持自定义字符集与字组长度，抄录时实时红色错码标示、计时、正确率统计与原报文对照。
- **发送训练（发报练习）**：导入 `.txt` 报底或载入内置 HAM 通联示例，从拍下第一键起按 PARIS 标准统计正确率与 WPM，并可导出 `.jrn` 记录文件。
- **CW / Koch WAV 音频生成**：纯前端生成 16-bit 单声道 PCM `.wav` 文件（带升余弦平滑包络无爆音），便于传至手机随时听抄练习。

### 4. 完整参数配置、免服务器网络通联与串口键控
- **6 标签页设置 & `lakey.ini` 兼容**：完整保留 `常规`（含 PARIS 键速互算）、`发送`、`接收`、`Koch训练`、`网络`、`I/O` 六大配置页，自动保存至浏览器本地并支持导入/导出 `lakey.ini`。
- **免服务器网络 CW 通联**：
  - 同浏览器多标签页通过 `BroadcastChannel` 零延迟互通，适合本地自测与双人教学。
  - 跨互联网通过 WebRTC DataChannel (`PeerJS`) 填写对方呼号/ID 即可低延迟实时通联，支持自动发现连入节点。
- **Web Serial 硬件串口键控与物理电键输入 (I/O)**：在桌面版 Chrome / Edge 中既可通过 USB 转串口控制 `DTR` / `RTS` 引脚（支持反相）键控外部 CW 发信机，也支持直接读取串口 `CTS` / `DSR` 引脚接入真实物理手键或双桨电键（支持反相与 `DTR+RTS` 偏置供电）。
- **全屏响应式 & 双主题双语**：基于 `ResizeObserver` 的高分屏自适应画布，完美适配手机、笔记本及 2K/4K 宽屏，一键切换深色/浅色主题与中/英文界面。

---

## 快捷键与操控指南

| 快捷键 / 操控 | 功能说明 |
| :--- | :--- |
| `Enter`（支持按键捕获自定义）/ 按住 **CW 键板** | 手动键按下 / 抬起发报（兼容各类 USB HID 单键练习器） |
| `Tab` | 循环切换发报模式：`手动` → `自动(左/右)` → `自动(右/左)`（支持 `Classic` / `Iambic A` / `Iambic B` / `Bug`） |
| **CW 键板**左右键挤压 或 自定义双桨键位（`[` `]` / `L/R Ctrl` / `L/R Shift` / `Z`/`X` / `←`/`→`） | 自动键模式下拍发嘀 / 嗒（兼容 VBand 及各类 USB 双桨转接器） |
| `A–Z`, `0–9`, `?`, `/`, `(`, `-`, `.`, `,`, `Space` | 直接将字符推入发送队列自动发报 |
| `F5` | 暂停 / 继续发送队列 |
| `F6` | 打开本地 `.txt` 文件发报 |
| `F7` | 开启 / 关闭短波 `干扰` (QRM/QRN) 模拟 |
| `Ctrl + K` | 启动 Koch 听抄训练（按 `ESC` 退出） |
| `Pause` | 冻结 / 恢复示波器与频谱画面 |
| `Alt + ?` / `Alt + /` | 打开关于窗口 |
| **左键** / **右键** 点击频谱画布 | 切换波形增益 / 切换 `LOG`、`LINEAR` 与峰值保持 |
| **右键** 点击瀑布图 | 切换 `1:1 BIN` 局部放大 |
| **4 个旋钮** | 上下拖动、鼠标滚轮微调、双击重置，同时兼容原版左/右键长按加速 |

---

## 快速开始

### 环境要求

- **Node.js** `>= 20`（推荐 `22+`）
- **npm** `>= 10`

### 本地运行与构建

```bash
# 1. 克隆仓库
git clone https://github.com/Loongyuan-Lee/Lakey-Web.git
cd Lakey-Web

# 2. 安装依赖
npm install

# 3. 启动本地开发服务器
npm run dev

# 4. 类型检查并打包生产静态文件
npm run build

# 5. 本地预览打包产物
npm run preview
```

---

## 免费部署上线

本项目打包后为纯静态文件（输出至 `dist/`，相对路径 `base: './'`），可零成本部署到任意静态托管平台：

### 方式一：GitHub Pages（已内置自动化工作流）
1. 将代码推送到 `main` 分支。
2. 打开仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. 工作流 [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) 将自动构建并上线至 `https://loongyuan-lee.github.io/Lakey-Web/`。

### 方式二：Cloudflare Pages（全球 CDN，国内访问更稳）
1. 登录 **Cloudflare Dashboard → Workers & Pages → Create → Pages** 并关联本 GitHub 仓库。
2. 构建命令填写 `npm run build`，输出目录填写 `dist`，并添加环境变量 `NODE_VERSION=22`。
3. 部署完成后即可获得免费 `*.pages.dev` HTTPS 域名（如 [`https://lakey-web.pages.dev`](https://lakey-web.pages.dev)），亦可一键绑定自定义域名。

---

## 项目结构

```text
Lakey-Web/
├── .github/workflows/
│   └── deploy.yml                # GitHub Pages 自动构建部署工作流
├── docs/
│   └── preview.png               # 界面实机预览图
├── public/
│   ├── favicon.svg               # CW 波形矢量图标
│   └── logo.jpg                  # Lakey 经典徽标（源自 idirect3d/lakey）
├── src/
│   ├── core/
│   │   ├── audioEngine.ts        # Web Audio 侧音合成、干扰 AudioWorklet、内录/麦克风采集
│   │   ├── keyerEngine.ts        # Classic / Iambic A / Iambic B / Bug 多模式自动键状态机
│   │   ├── fft.ts                # 基-2 Cooley-Tukey FFT 与波形同步触发
│   │   ├── morseTable.ts         # 42 字符摩尔斯位掩码表与 PARIS 键速算法
│   │   ├── morseParser.ts        # 二叉树摩尔斯译码器与防抖滤波
│   │   ├── wavExport.ts          # 16-bit PCM WAV 生成器与 Koch 随机样本生成
│   │   ├── networkEngine.ts      # BroadcastChannel + PeerJS WebRTC 免服务器通联
│   │   ├── serialEngine.ts       # Web Serial API DTR/RTS 键控输出与 CTS/DSR 物理电键输入
│   │   ├── settings.ts           # 配置持久化、练习器键位预设、边界校验与 lakey.ini 导入/导出
│   │   └── i18n.ts               # 中/英文双语词条
│   ├── components/
│   │   ├── WaveCaptureCanvas.tsx # 高分屏自适应示波器与 FFT 频谱画布
│   │   ├── SpectrogramCanvas.tsx # 高分屏自适应滚动瀑布频谱图
│   │   ├── JournalPanelCanvas.tsx# 深浅主题自适应收/发报滚动记录条
│   │   ├── RotaryKnob.tsx        # SVG 现代旋钮（拖动/滚轮/长按/双击重置）
│   │   ├── SettingsModal.tsx     # 6 标签页设置对话框与数值输入校验
│   │   ├── KochCopyPadModal.tsx  # 实时错码标红 Koch 抄报栏
│   │   ├── SendTrainingModal.tsx # 发报训练设置、PARIS 统计与 .jrn 导出
│   │   ├── PromptWaveModal.tsx   # 自定义文本导出 CW WAV 对话框
│   │   ├── ManualModal.tsx       # 内置使用手册与 CW 练习技巧
│   │   └── AboutModal.tsx        # 关于窗口
│   ├── App.tsx                   # 全屏主工作台与键控状态机
│   ├── styles.css                # 响应式样式与原生深/浅色主题变量
│   └── main.tsx                  # React 入口
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── LICENSE                       # GNU General Public License v3.0
```

---

## 致谢与开源协议

- 致敬原版桌面端 **Lakey** 作者 **BG1VLZ** 及其开源项目 [idirect3d/lakey](https://github.com/idirect3d/lakey)。
- 本项目严格遵循原项目协议，采用 **[GNU General Public License v3.0 (GPL-3.0)](./LICENSE)** 开源。

VY 73! `-.-. --.-`
