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
              <h3>1. 四种发报方式</h3>
              <ul>
                <li><strong>手动键 (Manual)：</strong>鼠标按住右下角 <code>CW</code> 大按钮，或按键盘 <code>Enter</code>（可在设置中修改 VK Code）。松开即停，并在 Send 栏实时翻译电码。</li>
                <li><strong>自动键 (Auto)：</strong>按 <code>Tab</code> 或点击“手动”按钮切换为 <code>自动(左/右)</code> 或 <code>自动(右/左)</code>，在 <code>CW</code> 按钮上按住鼠标左键/右键连续拍发嘀/嗒。</li>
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

              <h3>5. 网络通联 &amp; 外部串口键控</h3>
              <ul>
                <li><strong>网络通联：</strong>同浏览器打开两个标签页，在设置中启用相同端口即可即时双向 CW 通联；跨互联网时将对方“本机呼号/ID”添加到主机列表即可通过 WebRTC P2P 低延迟通联。</li>
                <li><strong>I/O 硬件键控：</strong>在桌面版 Chrome/Edge 中，设置 → I/O 页支持通过 <code>Web Serial API</code> 直接控制 USB 转串口的 <code>DTR / RTS</code> 引脚键控真实电台。</li>
              </ul>
            </>
          ) : (
            <>
              <h3>1. Four Sending Modes</h3>
              <ul>
                <li><strong>Manual Key:</strong> Hold the big <code>CW</code> button with mouse/touch or press <code>Enter</code> (configurable VK code in Settings). Real-time Morse decoding appears in the Send strip.</li>
                <li><strong>Auto Keyer (Paddle):</strong> Press <code>Tab</code> or click <code>Manual</code> to cycle <code>Auto(L/R)</code> / <code>Auto(R/L)</code>, then hold Left/Right mouse buttons on the <code>CW</code> pad for continuous di/dah.</li>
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

              <h3>5. Serverless Network QSO &amp; Web Serial Keying</h3>
              <ul>
                <li><strong>Network QSO:</strong> Same-browser tabs talk instantly via BroadcastChannel on the same port; across the Internet, add your partner&apos;s Peer ID in Settings → Network for P2P WebRTC CW QSO.</li>
                <li><strong>Web Serial I/O:</strong> Key a real CW transceiver via USB-to-Serial <code>DTR/RTS</code> pins right from Chrome/Edge (Settings → I/O).</li>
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
