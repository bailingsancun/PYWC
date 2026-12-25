<!--
  实现功能：art-v2 通用按钮（Web 版）
  职责：primary/secondary 两种底图、三档尺寸、图标、按压缩放。
        Web 差异：@tap → @click；同时派发 click 与 tap 两个事件以兼容页面写法。
  Props：text / variant / size / icon / disabled / bg / pressedBg
  Events：click、tap
-->
<template>
  <view
    class="art-button"
    :class="[`size-${size}`, `variant-${variant}`, { disabled, pressed }]"
    :style="{ backgroundImage: `url(${currentBg})` }"
    @click="handleClick"
    @touchstart="pressed = true"
    @touchend="pressed = false"
    @touchcancel="pressed = false"
  >
    <image mode="aspectFill" v-if="icon" class="button-icon" :src="icon" alt="" />
    <text class="button-text">
      <slot>{{ text }}</slot>
    </text>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import { artAssets } from '@/config/artAssets.js';

const props = defineProps({
  text: { type: String, default: '' },
  variant: { type: String, default: 'primary' },
  size: { type: String, default: 'medium' },
  icon: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  bg: { type: String, default: '' },
  pressedBg: { type: String, default: '' },
});

const emit = defineEmits(['click', 'tap']);
const pressed = ref(false);

const normalBg = computed(() => {
  if (props.bg) return props.bg;
  return props.variant === 'secondary' ? artAssets.common.btnSecondary : artAssets.common.btnPrimary;
});

const activeBg = computed(() => {
  if (props.pressedBg) return props.pressedBg;
  return props.variant === 'secondary'
    ? artAssets.common.btnSecondaryPressed
    : artAssets.common.btnPrimaryPressed;
});

const currentBg = computed(() => (pressed.value && !props.disabled ? activeBg.value : normalBg.value));

const handleClick = () => {
  if (props.disabled) return;
  emit('click');
  emit('tap');
};
</script>

<style scoped>
.art-button {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding: 0;
  border: 0;
  appearance: none;
  background-color: transparent;
  background-repeat: no-repeat;
  background-position: center;
  background-size: 100% 100%;
  color: #2b1a16;
  font-family: var(--art-font-title);
  font-weight: 700;
  text-align: center;
  text-shadow: 0 2rpx 0 rgba(255, 248, 225, 0.35);
  cursor: pointer;
  transition: transform 0.16s ease, opacity 0.16s ease;
}

.pressed {
  transform: scale(0.97);
}

.disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.size-large {
  width: 520rpx;
  height: 128rpx;
  font-size: 38rpx;
}

.size-medium {
  width: 420rpx;
  height: 104rpx;
  font-size: 32rpx;
}

.size-small {
  width: 300rpx;
  height: 82rpx;
  font-size: 26rpx;
}

.variant-secondary {
  color: #fff8e1;
  text-shadow: 0 3rpx 8rpx rgba(0, 0, 0, 0.45);
}

.button-icon {
  width: 42rpx;
  height: 42rpx;
  margin-right: 12rpx;
  object-fit: contain;
}

.button-text {
  /* 小程序 text 的 line-height:1 会让文字视觉偏上，1.15 更贴近按钮中线 */
  line-height: 1.15;
  text-align: center;
  white-space: nowrap;
}
</style>
