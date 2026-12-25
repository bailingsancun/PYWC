/**
 * 实现功能：语音能力适配（语音转文字 ASR + 文本朗读 TTS），跨 H5 / 小程序
 * 职责：把平台差异收在这一层，AiGuide 只调用统一接口：
 *   - speechCaps()：{ asr, tts } 当前平台是否具备识别 / 朗读能力
 *   - createRecognizer({onResult,onEnd,onError})：{start,stop} | null
 *   - createSpeaker()：{speak(text,{onEnd,onError}), stop()}
 * 平台策略：
 *   H5：浏览器原生 Web Speech（SpeechRecognition + speechSynthesis），无依赖。
 *   小程序：优先「微信同声传译」插件 WechatSI（需真实 appid 并在后台添加插件，
 *           开发者工具 tourist 模式不可用，运行期 requirePlugin 失败即降级）；
 *           朗读降级为 innerAudioContext 播放公共 TTS 音频（按句分段队列播放）。
 *           识别在插件缺失时不可用（返回 null），界面隐藏「语」按钮并提示改用键盘。
 * 说明：所有平台能力都运行期探测 + try/catch 兜底，绝不因缺能力而抛错阻断讲解。
 */

import { API_ORIGIN } from '@/adapters/config.js';

const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
let pluginCache;
const loadPlugin = () => {
  if (pluginCache !== undefined) return pluginCache;
  pluginCache = null;
  if (isBrowser) return pluginCache;
  try {
    if (typeof requirePlugin === 'function') {
      pluginCache = requirePlugin('WechatSI') || null;
    }
  } catch (error) {
    pluginCache = null;
  }
  return pluginCache;
};

const browserRec = () => (isBrowser ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null);
const browserTts = () => (isBrowser && 'speechSynthesis' in window ? window.speechSynthesis : null);

/** 当前平台语音能力 */
export const speechCaps = () => {
  if (isBrowser) {
    return { asr: Boolean(browserRec()), tts: Boolean(browserTts()) };
  }
  const plugin = loadPlugin();
  const asr = Boolean(plugin && typeof plugin.getRecordRecognitionManager === 'function');
  // 朗读：插件 textToSpeech 或 innerAudioContext 降级，二者至少其一可用即视为具备
  const tts = Boolean(
    (plugin && typeof plugin.textToSpeech === 'function')
    || (typeof uni !== 'undefined' && typeof uni.createInnerAudioContext === 'function'),
  );
  return { asr, tts };
};

/** 语音识别：返回 {start,stop}；平台不支持返回 null */
export const createRecognizer = ({ onResult = () => {}, onEnd = () => {}, onError = () => {} } = {}) => {
  if (isBrowser) {
    const Rec = browserRec();
    if (!Rec) return null;
    let rec = null;
    return {
      start() {
        rec = new Rec();
        rec.lang = 'zh-CN';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.onresult = (event) => {
          const text = event.results?.[0]?.[0]?.transcript || '';
          if (text) onResult(text);
        };
        rec.onend = () => onEnd();
        rec.onerror = () => onError('语音识别不可用，请改用键盘输入');
        try {
          rec.start();
        } catch (error) {
          onError('语音识别启动失败');
        }
      },
      stop() {
        try { rec?.stop(); } catch (error) { /* 忽略 */ }
      },
    };
  }

  const plugin = loadPlugin();
  if (!plugin || typeof plugin.getRecordRecognitionManager !== 'function') return null;
  const manager = plugin.getRecordRecognitionManager();
  manager.onRecognize = (res) => { if (res?.result) onResult(res.result); };
  manager.onStop = (res) => { if (res?.result) onResult(res.result); onEnd(); };
  manager.onError = () => onError('语音识别不可用，请改用键盘输入');
  return {
    start() {
      try {
        manager.start({ lang: 'zh_CN', duration: 30000 });
      } catch (error) {
        onError('语音识别启动失败');
      }
    },
    stop() {
      try { manager.stop(); } catch (error) { /* 忽略 */ }
    },
  };
};

/** 把长文本按句读切成 ≤limit 字的段，供降级 TTS 队列播放 */
const chunkText = (text, limit = 100) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const parts = clean.match(/[^。！？；!?;\n]+[。！？；!?;\n]?/g) || [clean];
  const chunks = [];
  let buf = '';
  for (const part of parts) {
    if ((buf + part).length > limit && buf) { chunks.push(buf); buf = ''; }
    if (part.length > limit) {
      for (let i = 0; i < part.length; i += limit) chunks.push(part.slice(i, i + limit));
    } else {
      buf += part;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
};

// 公共 TTS 降级源：优先走本服务同源代理 /api/ai/tts（服务端抓音频后返回，本地/线上一致）；
// 失败再回退公网源（百度翻译实测返回 audio/mpeg；有道备用）。旧 tts.baidu.com 已失效不可用。
const TTS_PROVIDERS = [
  (text) => `${API_ORIGIN}/api/ai/tts?text=${encodeURIComponent(text)}`,
  (text) => `https://fanyi.baidu.com/gettts?lan=zh&text=${encodeURIComponent(text)}&spd=5&source=web`,
  (text) => `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(text)}&le=zh`,
];

/** 文本朗读：返回 {speak(text,{onEnd,onError}), stop()} */
export const createSpeaker = () => {
  if (isBrowser) {
    const synth = browserTts();
    return {
      speak(text, { onEnd = () => {}, onError = () => {} } = {}) {
        if (!synth) { onError('当前浏览器不支持朗读'); return; }
        synth.cancel();
        const utter = new window.SpeechSynthesisUtterance(String(text || ''));
        utter.lang = 'zh-CN';
        utter.rate = 1;
        utter.onend = () => onEnd();
        utter.onerror = () => onError('朗读失败');
        synth.speak(utter);
      },
      stop() {
        try { synth?.cancel(); } catch (error) { /* 忽略 */ }
      },
    };
  }

  const plugin = loadPlugin();
  let audio = null;
  let queue = [];
  let provider = 0;
  let endCb = () => {};
  let errCb = () => {};

  const destroyAudio = () => {
    if (audio) {
      try { audio.stop(); } catch (error) { /* 忽略 */ }
      try { audio.destroy(); } catch (error) { /* 忽略 */ }
      audio = null;
    }
  };

  const playNext = () => {
    if (!queue.length) {
      destroyAudio();
      endCb();
      return;
    }
    const item = queue[0];
    const src = item.src || TTS_PROVIDERS[provider](item.text);
    destroyAudio();
    audio = uni.createInnerAudioContext();
    audio.obeyMuteSwitch = false;
    audio.src = src;
    audio.onEnded(() => { queue.shift(); provider = 0; playNext(); });
    audio.onError(() => {
      // 文本段在主源失败时切备用源重试同一段；插件本地音频或备用源仍失败才报错
      if (item.text && provider < TTS_PROVIDERS.length - 1) { provider += 1; playNext(); return; }
      queue = [];
      destroyAudio();
      errCb('朗读失败，请稍后再试');
    });
    try { audio.play(); } catch (error) {
      queue = [];
      destroyAudio();
      errCb('朗读失败，请稍后再试');
    }
  };

  const startQueue = (items) => {
    queue = items;
    provider = 0;
    playNext();
  };

  const textItems = (content) => chunkText(content).map((text) => ({ text }));

  return {
    speak(text, { onEnd = () => {}, onError = () => {} } = {}) {
      endCb = onEnd;
      errCb = onError;
      const content = String(text || '').trim();
      if (!content) { onEnd(); return; }
      // 优先插件：整段合成一个本地音频，一次播完
      if (plugin && typeof plugin.textToSpeech === 'function') {
        try {
          plugin.textToSpeech({
            lang: 'zh_CN',
            tts: true,
            content,
            success: (res) => {
              if (res?.filename) startQueue([{ src: res.filename }]);
              else startQueue(textItems(content));
            },
            fail: () => startQueue(textItems(content)),
          });
          return;
        } catch (error) {
          // 落到降级
        }
      }
      if (typeof uni === 'undefined' || typeof uni.createInnerAudioContext !== 'function') {
        onError('当前环境不支持朗读');
        return;
      }
      startQueue(textItems(content));
    },
    stop() {
      queue = [];
      destroyAudio();
    },
  };
};

export default { speechCaps, createRecognizer, createSpeaker };