<template>
  <view class="ai-mask" @tap="close">
    <scroll-view scroll-y class="ai-panel" @tap.stop>
      <view class="ai-head">
        <text class="ai-title">AI 图片转皮影</text>
        <text class="ai-session">仅本次体验</text>
      </view>

      <template v-if="!record">
        <text class="ai-desc">选择一张能看清头部、躯干和至少两条肢体的人物照片。生成零件将装配到将官骨架；服务不可用时只制作本地配色模板，不生成新人物。</text>
        <view class="ai-drop" :class="{ disabled: busy }" @tap="pickPhoto">
          <image v-if="photo" class="ai-photo" :src="photo.path" mode="aspectFit" />
          <view v-else class="ai-drop-hint">
            <text>{{ picking ? '正在打开相册…' : '从相册选择照片' }}</text>
            <text class="ai-dim">JPG / PNG / WebP · 不超过 12MB · 短边至少 180px</text>
          </view>
        </view>
        <view class="ai-field">
          <text class="ai-label">角色名（可选，最多 16 字）</text>
          <input v-model="title" class="ai-input" :maxlength="16" :disabled="busy" placeholder="例如：红衣将官" placeholder-class="ai-placeholder" />
        </view>
        <view class="ai-modes" :class="{ disabled: busy }">
          <view class="ai-mode" :class="{ on: mode === 'fast' }" @tap="setMode('fast')">
            <text class="ai-mode-title">快速</text><text class="ai-dim">一张零件图</text>
          </view>
          <view class="ai-mode" :class="{ on: mode === 'refined' }" @tap="setMode('refined')">
            <text class="ai-mode-title">精致</text><text class="ai-dim">定妆图 + 零件图</text>
          </view>
        </view>
        <text class="ai-note">{{ mode === 'refined' ? '精致模式需要更多时间；预览仍以实际装配的零件为准。' : '快速模式按整块零件匹配，人物还原度有限。' }}</text>
        <view class="ai-primary" :class="{ disabled: !photo || busy || !generalReady }" @tap="generate">
          <text>{{ working ? '正在生成…' : (generalReady ? '开始生成' : '等待将官模板…') }}</text>
        </view>
      </template>

      <template v-else>
        <view class="ai-result">
          <image class="ai-preview" :src="record.portrait" mode="aspectFit" />
          <view class="ai-result-info">
            <text class="ai-result-title">{{ record.title }}</text>
            <text class="ai-meta">{{ record.meta.message }}</text>
            <text class="ai-dim">{{ record.meta.provider === 'local-template' ? '来源：本地 PNG 配色模板' : '来源：' + record.meta.provider }}</text>
          </view>
        </view>
        <view class="ai-actions">
          <view class="ai-primary ai-action" @tap="adopt"><text>采用这个形象</text></view>
          <view class="ai-ghost ai-action" @tap="reset"><text>重新选择</text></view>
        </view>
      </template>

      <text v-if="progressText" class="ai-progress">{{ progressText }}</text>
      <text v-if="errorText" class="ai-error">{{ errorText }}</text>
      <view v-if="working" class="ai-ghost" @tap="cancel"><text>{{ cancelling ? '正在取消…' : '取消生成' }}</text></view>
      <text class="ai-privacy">点击生成后，照片可能发送至第三方 AI 服务，请勿上传敏感照片。原照片不持久保存，结果仅本次会话使用；未采用时关闭即清理，采用后退出本次体验清理。</text>
      <view class="ai-close" @tap="close"><text>{{ working ? '取消并关闭' : '关闭' }}</text></view>
    </scroll-view>
  </view>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { choosePhoto } from '../../piying/ai/canvas.js';
import { createAiTask } from '../../piying/ai/curtainAi.js';

const props = defineProps({ general: { type: Object, required: true } });
const emit = defineEmits(['created', 'close']);
const photo = shallowRef(null), record = shallowRef(null);
const title = ref(''), mode = ref('fast');
const working = ref(false), picking = ref(false), cancelling = ref(false);
const progressText = ref(''), errorText = ref('');
const busy = computed(() => working.value || picking.value);
const generalReady = computed(() => Boolean(props.general?.manifest && props.general?.baseUrl));
let job = null, version = 0, closed = false;

function setMode(value) { if (!busy.value) mode.value = value; }

async function pickPhoto() {
  if (busy.value || closed) return;
  const current = ++version;
  picking.value = true;
  errorText.value = '';
  try {
    const next = await choosePhoto();
    if (current === version && !closed && next) photo.value = next;
  } catch (error) {
    if (current === version && !closed) errorText.value = error.message;
  } finally { if (current === version) picking.value = false; }
}

async function generate() {
  if (!photo.value || busy.value || !generalReady.value || closed) return;
  const current = ++version;
  working.value = true; cancelling.value = false; errorText.value = '';
  const task = createAiTask({
    file: photo.value, general: props.general, mode: mode.value, title: title.value,
    onProgress: (_stage, text) => { if (current === version && !closed && !cancelling.value) progressText.value = text; },
  });
  job = task;
  try {
    const result = await task.promise;
    if (current !== version || closed || cancelling.value) { await result.dispose?.(); return; }
    record.value = result;
  } catch (error) {
    if (current !== version || closed) return;
    if (error.code === 'PIYING_CANCELLED') errorText.value = '';
    else if (error.code === 'PIYING_REFUSED') errorText.value = `暂时不能生成：${error.message}`;
    else errorText.value = error.message || '生成失败，请稍后重试';
  } finally {
    if (current === version) {
      job = null; working.value = false; cancelling.value = false;
      photo.value = null; progressText.value = '';
    }
  }
}

function cancel() {
  if (!job || cancelling.value) return;
  cancelling.value = true; progressText.value = '正在取消并清理临时图片…';
  job.cancel();
}

function reset() {
  version++;
  job?.cancel(); job = null;
  const owned = record.value;
  record.value = null;
  void owned?.dispose?.();
  photo.value = null; picking.value = false; working.value = false; cancelling.value = false;
  progressText.value = ''; errorText.value = '';
}

function adopt() {
  if (!record.value || busy.value || closed) return;
  const adopted = record.value;
  // 先转移所有权，再 emit；父页面同步卸载组件也不能删掉刚采用的 PNG。
  record.value = null;
  emit('created', adopted);
}

function close() {
  if (closed) return;
  closed = true; reset(); emit('close');
}

onBeforeUnmount(() => { closed = true; reset(); });
</script>

<style scoped>
.ai-mask { position: absolute; inset: 0; z-index: 75; display: flex; align-items: center; justify-content: center; padding: 8px; background: rgba(4, 2, 1, 0.82); }
.ai-panel { width: 640px; max-width: 96%; height: 94%; box-sizing: border-box; padding: 12px; border: 1px solid rgba(212, 175, 55, 0.44); border-radius: 8px; background: linear-gradient(180deg, #2c1a0e, #100904); color: #fff8e1; }
.ai-head { display: flex; justify-content: space-between; align-items: center; padding-bottom: 6px; border-bottom: 1px solid rgba(212, 175, 55, 0.26); }
.ai-title { font-size: 17px; color: #ffe9bd; letter-spacing: 1px; }
.ai-session, .ai-label, .ai-dim { font-size: 10px; color: #c9b592; }
.ai-desc, .ai-note, .ai-privacy { display: block; margin-top: 7px; font-size: 11px; line-height: 1.65; color: #decdb2; }
.ai-note, .ai-privacy { font-size: 10px; color: #c0ab89; }
.ai-drop { margin-top: 8px; min-height: 90px; display: flex; align-items: center; justify-content: center; border: 1px dashed rgba(212, 175, 55, 0.44); border-radius: 6px; background: rgba(255, 236, 196, 0.05); overflow: hidden; }
.ai-photo { width: 100%; height: 110px; }
.ai-drop-hint { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 10px; font-size: 13px; text-align: center; }
.ai-field { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; }
.ai-input { height: 33px; padding: 0 7px; box-sizing: border-box; border: 1px solid rgba(212, 175, 55, 0.4); border-radius: 4px; background: #160d08; color: #fff8e1; font-size: 12px; }
.ai-placeholder { color: #9e896b; }
.ai-modes, .ai-actions { display: flex; gap: 6px; }
.ai-modes { margin-top: 8px; }
.ai-mode { flex: 1; display: flex; flex-direction: column; gap: 3px; padding: 6px; border: 1px solid rgba(212, 175, 55, 0.34); border-radius: 5px; }
.ai-mode.on { border-color: #ffd98a; background: rgba(120, 74, 24, 0.55); }
.ai-mode-title { font-size: 13px; color: #ffe9bd; }
.ai-primary, .ai-ghost, .ai-close { margin-top: 8px; padding: 7px 4px; border-radius: 5px; text-align: center; font-size: 13px; }
.ai-primary { border: 1px solid #dca754; background: linear-gradient(#d59a45, #a5641a); color: #fff8e1; }
.ai-ghost, .ai-close { border: 1px solid rgba(212, 175, 55, 0.44); color: #e0c697; }
.disabled { opacity: 0.48; }
.ai-result { display: flex; gap: 9px; margin-top: 8px; align-items: center; }
.ai-preview { width: 125px; height: 170px; flex-shrink: 0; border: 1px solid rgba(212, 175, 55, 0.3); border-radius: 5px; background: rgba(255, 236, 196, 0.1); }
.ai-result-info { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.ai-result-title { font-size: 15px; color: #ffe9bd; }
.ai-meta { font-size: 11px; line-height: 1.65; overflow-wrap: break-word; }
.ai-action { flex: 1; }
.ai-progress { display: block; margin-top: 6px; color: #ffd98a; font-size: 11px; text-align: center; }
.ai-error { display: block; margin-top: 6px; padding: 6px; border: 1px solid #915541; border-radius: 4px; color: #f0baa2; font-size: 11px; line-height: 1.6; }
.ai-close { font-size: 11px; padding: 5px; }
</style>
