import React from 'react';
import { Language } from '../core/settings';

interface ManualModalProps {
  lang: Language;
  onClose: () => void;
}

export const ManualModal: React.FC<ManualModalProps> = ({ lang, onClose }) => {
  const isZh = lang === 'zh';
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="win-dialog manual-dialog"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="win-titlebar">
          <span>{isZh ? 'Lakey Web 使用手册 & CW 练习技巧' : 'Lakey Web Manual & CW Guide'}</span>
          <button className="win-close-btn" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="manual-body">
          {isZh ? (
            <>
              <h3>1. 四种发报方式与多键形 / 练习器兼容</h3>
              <ul>
                <li><strong>手动键 (Manual)：</strong>鼠标/触屏按住右下角 <code>CW</code> 大按钮，或使用键盘/USB HID 练习器按键（默认 <code>Enter</code>，可在 <code>设置 → 发送</code> 中一键套用预设或直接<strong>按一下真实练习器捕获键码</strong>）。松开即停，并在 Send 栏实时翻译电码。</li>
                <li><strong>自动键 (Auto / Iambic A / Iambic B / Bug)：</strong>按 <code>Tab</code> 或点击“手动”按钮切换为 <code>自动(左/右)</code> 或 <code>自动(右/左)</code>，支持 <strong>Iambic B（默认双桨挤压交替）</strong>、<strong>Iambic A</strong>、<strong>Lakey 原版经典</strong>及 <strong>Bug 半自动键</strong>四种算法。可在 <code>CW</code> 键板按住鼠标左/右键挤压拍发，或使用 <strong>VBand (左/右 Ctrl 或 [ / ])、左/右 Shift、Z / X、方向键</strong>等任意自定义键位。</li>
                <li><strong>字符发报：</strong>直接敲击键盘字母/数字/符号键，或点击左下角 42 个电码按键，字符进入发送队列（最长 8192 字）自动拍发。</li>
                <li><strong>文件发报：</strong>点击 <code>打开文件...</code> (<code>F6</code>) 选择文本文件自动发报；按 <code>暂停</code> (<code>F5</code>) 可随时暂停队列。</li>
              </ul>

              <h3>2. 实时示波器、FFT 频谱与瀑布图</h3>
              <ul>
                <li><strong>左上方频谱示波器：</strong>左键点击循环切换波形增益 (<code>W</code> / <code>+6dB~+30dB</code> / 隐藏)；右键点击切换频谱模式 (<code>LOG</code> / <code>LINEAR</code> / <code>~~~</code> 峰值保持)；按键盘 <code>Pause</code> 键可冻结画面。</li>
                <li><strong>右上方瀑布频谱图：</strong>低频在下、高频在上，使用 <strong>频谱增益(dB)</strong> 旋钮调节亮度；右键点击切换 <code>1:1 BIN</code> 局部放大。</li>
                <li><strong>音频来源：</strong>默认开启 <code>内录监听</code>，开机即见发报与干扰波形；点击 <code>Recieve</code> 旁的按钮可切换 <code>麦克风/Line-In</code> 接入真实收信机解码空中 CW！</li>
              </ul>

              <h3>3. 经典旋钮操控</h3>
              <p>既支持原版 Lakey 的 <strong>左键按住减小 / 右键按住增大</strong>（带加速度），也支持现代网页的 <strong>上下拖动、鼠标滚轮微调、双击重置</strong>。</p>

              <h3>4. 训练与音频导出</h3>
              <ul>
                <li><strong>Koch 训练法 (Ctrl+K)：</strong>采用德国心理学家 Ludwig Koch 的全速条件反射训练法。建议速度 ≥15 WPM，从 2 个字符开始，正确率达 90% 后逐步增加字符。</li>
                <li><strong>生成 WAV 音频：</strong>菜单 <code>工具 → 生成CW音频文件 / 生成Koch音频文件</code>，可导出标准 WAV 放到手机随时听抄。</li>
                <li><strong>发送训练：</strong>菜单 <code>工具 → 发送训练</code>，导入报底后手工拍发，结束后自动统计正确率与 PARIS 标准速率并导出 <code>.jrn</code> 记录文件。</li>
              </ul>

              <h3>5. 网络通联 &amp; 外部串口收发 (Web Serial)</h3>
              <ul>
                <li><strong>网络通联：</strong>同浏览器打开两个标签页，在设置中启用相同端口即可即时双向 CW 通联；跨互联网时将对方“本机呼号/ID”添加到主机列表即可通过 WebRTC P2P 低延迟通联。</li>
                <li><strong>I/O 硬件串口收发：</strong>在桌面版 Chrome/Edge 中，<code>设置 → I/O</code> 页既支持通过 USB 转串口 <code>DTR / RTS</code> 引脚<strong>键控真实电台</strong>，也支持直接读取 <code>CTS / DSR</code> 引脚信号接入物理直键或双桨电键（可选极性反相与 DTR/RTS 偏置供电）。</li>
              </ul>
            </>
          ) : (
            <>
              <h3>1. Four Sending Modes &amp; Universal Key / Adapter Support</h3>
              <ul>
                <li><strong>Manual Straight Key:</strong> Hold the big <code>CW</code> pad with mouse/touch or press your straight key / USB HID adapter (defaults to <code>Enter</code>; pick a preset or click <strong>Capture Key</strong> in <code>Settings → Send</code> to bind any physical key/adapter). Real-time Morse decoding appears in the Send strip.</li>
                <li><strong>Auto Paddle Keyer (Classic / Iambic A / Iambic B / Bug):</strong> Press <code>Tab</code> or click <code>Manual</code> to cycle <code>Auto(L/R)</code> / <code>Auto(R/L)</code>. Supports <strong>Iambic B</strong> (default squeeze alternation), <strong>Iambic A</strong>, <strong>Lakey Classic</strong>, and semi-automatic <strong>Bug</strong> keying via mouse L/R squeeze or built-in adapter presets (<strong>VBand L/R Ctrl</strong>, <strong>VBand [ / ]</strong>, <strong>L/R Shift</strong>, <strong>Z / X</strong>, <strong>Arrow keys</strong>, or custom capture).</li>
                <li><strong>Character Queue:</strong> Type letters/numbers on your keyboard or click any of the 42 Morse grid buttons to queue up to 8192 characters.</li>
                <li><strong>File Send:</strong> Click <code>File...</code> (<code>F6</code>) to stream a <code>.txt</code> file; click <code>Pause</code> (<code>F5</code>) to pause/resume the queue.</li>
              </ul>

              <h3>2. Oscilloscope, FFT Spectrum &amp; Waterfall</h3>
              <ul>
                <li><strong>Spectrum/Scope (Top-Left):</strong> Left-click cycles waveform gain (<code>W</code>, <code>+6dB..+30dB</code>, Off); Right-click cycles spectrum scale (<code>LOG</code>, <code>LINEAR</code>, peak hold <code>~~~</code>); press <code>Pause</code> key to freeze.</li>
                <li><strong>Waterfall Spectrogram (Top-Right):</strong> Lower frequencies at bottom, controlled by <strong>Spec Gain(dB)</strong> knob; Right-click toggles <code>1:1 BIN</code> zoom.</li>
                <li><strong>Audio Source:</strong> Defaults to <code>Loopback</code> so you immediately see your own CW &amp; QRM disturb signals; toggle to <code>Mic / Line-In</code> beside <code>Recieve</code> to decode audio from a real receiver.</li>
              </ul>

              <h3>3. Rotary Knobs</h3>
              <p>Supports both classic Lakey <strong>Left-hold decrease / Right-hold increase</strong> AND modern <strong>vertical drag, scroll wheel, and double-click reset</strong>.</p>

              <h3>4. Koch Training, Send Training &amp; WAV Export</h3>
              <ul>
                <li><strong>Koch Method (Ctrl+K):</strong> Build reflex recognition at full speed (≥15 WPM), starting with 2 characters and adding one whenever accuracy reaches 90%.</li>
                <li><strong>WAV Export:</strong> Export custom text or random Koch groups to standard 16-bit PCM <code>.wav</code> files for portable practice.</li>
                <li><strong>Send Training:</strong> Practice hand/paddle keying against a reference script and download the <code>.jrn</code> journal &amp; PARIS WPM report.</li>
              </ul>

              <h3>5. Serverless Network QSO &amp; Web Serial Hardware I/O</h3>
              <ul>
                <li><strong>Network QSO:</strong> Same-browser tabs talk instantly via BroadcastChannel on the same port; across the Internet, add your partner&apos;s Peer ID in Settings → Network for P2P WebRTC CW QSO.</li>
                <li><strong>Web Serial I/O (Output &amp; Key Input):</strong> From desktop Chrome/Edge (<code>Settings → I/O</code>), key a real CW transceiver via USB-to-Serial <code>DTR/RTS</code> pins <em>or</em> connect a physical straight key / dual paddle directly via <code>CTS/DSR</code> input lines (with polarity invert &amp; optional bias power).</li>
              </ul>
            </>
          )}
        </div>
        <div className="win-dialog-footer">
          <button type="button" className="win-btn primary" onClick={onClose}>
            {isZh ? '关闭' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
