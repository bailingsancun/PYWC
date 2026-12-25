<!--
  实现功能：art-v2 风格顶部导航栏（Web 版）
  职责：标题 + 返回按钮 + 可选分享按钮，背景图随主题切换。
  用法：<ArtTopBar title="工艺流程" theme="dark" back-text="返回" />
-->
<template>
  <view class="art-top-bar" :class="[`theme-${theme}`]" :style="{ backgroundImage: `url(${barBg})` }">
    <view v-if="showBack" class="top-action left-action" tabindex="0" @click="handleBack" @keydown.enter="handleBack">
      <image mode="aspectFill" class="top-icon" :src="artAssets.common.iconBack" alt="" />
      <text v-if="backText" class="action-text">{{ backText }}</text>
    </view>

    <text class="top-title">{{ title }}</text>

    <!-- #ifdef MP-WEIXIN -->
    <button
      v-if="showShare"
      class="top-action right-action share-button"
      open-type="share"
      hover-class="none"
    >
      <image mode="aspectFill" class="top-icon" :src="artAssets.common.iconShare" alt="" />
    </button>
    <!-- #endif -->
    <!-- #ifndef MP-WEIXIN -->
    <view
      v-if="showShare"
      class="top-action right-action"
      tabindex="0"
      @click="$emit('share')"
      @keydown.enter="$emit('share')"
    >
      <image mode="aspectFill" class="top-icon" :src="artAssets.common.iconShare" alt="" />
    </view>
    <!-- #endif -->
  </view>
</template>

<script setup>
import { computed } from 'vue';
import { useRouter } from '@/adapters/router.js';
import { artAssets } from '@/config/artAssets.js';
import { playPageSlide } from '@/utils/pageSlide.js';

const props = defineProps({
  title: { type: String, default: '' },
  theme: { type: String, default: 'dark' },
  showBack: { type: Boolean, default: true },
  showShare: { type: Boolean, default: false },
  backText: { type: String, default: '' },
});

defineEmits(['share']);

const router = useRouter();

const barBg = computed(() => (props.theme === 'paper' ? artAssets.common.topBarPaper : artAssets.common.topBarDark));

/** 等价于小程序：有页面栈就返回，否则回落到着陆页
 *  返回走「影人推移」的反向：旧页向右淡出、上一页从左侧推回 */
const handleBack = () => {
  // 小程序没有 vue-router 的 history.state，用页面栈深度判断：
  // 栈内多于一层才 back，否则回落到着陆页（避免无可返回时卡住）。
  playPageSlide('back', () => {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    if (pages.length > 1) router.back();
    else router.replace('/');
  });
};
</script>

<style scoped>
.art-top-bar {
  position: relative;
  z-index: 80;
  height: 160rpx;
  /*
   * 原样式 padding-top: 54rpx 是照搬小程序给系统状态栏留的位置，
   * 但 Web 端没有状态栏，这段留白会把标题和图标整体压到偏下、且两者基线不齐
   * （标题中心 107rpx vs 图标中心 101rpx）。这里去掉顶部偏移，让内容在整条栏内居中。
   */
  padding: 0 28rpx;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  background-repeat: no-repeat;
  background-size: 100% 100%;
  background-position: center top;
}

.top-title {
  max-width: 430rpx;
  overflow: hidden;
  color: #ffb300;
  font-family: var(--art-font-title);
  font-size: 38rpx;
  font-weight: 700;
  line-height: 1.15;
  text-align: center;
  text-overflow: ellipsis;
  text-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.55);
  white-space: nowrap;
}

.theme-paper .top-title {
  color: #3e2723;
  text-shadow: 0 2rpx 0 rgba(255, 248, 225, 0.5);
}

.top-action {
  position: absolute;
  /* 与标题共用同一条垂直中线（栏高 160rpx 的中心），不再用固定的 top: 62rpx */
  top: 50%;
  transform: translateY(-50%);
  min-width: 78rpx;
  height: 78rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.left-action {
  left: 24rpx;
}

.right-action {
  right: 24rpx;
}

.top-icon {
  width: 58rpx;
  height: 58rpx;
  object-fit: contain;
}

/* 原生 button 需要重置默认样式，才能和 view 版图标完全一致 */
.share-button {
  padding: 0;
  margin: 0;
  border: none;
  background: transparent;
  line-height: 1;
  border-radius: 0;
}

.share-button::after {
  border: none;
}

.action-text {
  margin-left: 2rpx;
  color: #fff8e1;
  font-size: 26rpx;
}
</style>
