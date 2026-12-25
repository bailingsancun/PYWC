<!--
  实现功能：地区导航弹窗（Web 版）
  职责：地图页选中省份后弹出，提供「皮影展示 / 工艺流程 / 光影互动」三个入口。
  Props：region
-->
<template>
  <view class="region-popup" :style="{ backgroundImage: `url(${artAssets.map.popup})` }">
    <text class="popup-title">{{ region }}</text>
    <view class="popup-divider"></view>

    <view
      v-for="item in menuOptions"
      :key="item.id"
      class="menu-item"
      :style="{ backgroundImage: `url(${artAssets.map.menuItem})` }"
      tabindex="0"
      @click="handleNavigate(item)"
      @keydown.enter="handleNavigate(item)"
    >
      <text class="menu-text">{{ item.id === 'display' ? `${region}皮影` : item.label }}</text>
      <text class="menu-arrow">›</text>
    </view>
  </view>
</template>

<script setup>
import { useRouter } from '@/adapters/router.js';
import { artAssets } from '@/config/artAssets.js';
import { saveRegion } from '@/utils/navigation.js';
import { showToast } from '@/utils/toast.js';

const props = defineProps({
  region: { type: String, default: '陕西' },
});

const router = useRouter();

const menuOptions = [
  { id: 'display', label: '皮影展示', path: '/display' },
  { id: 'process', label: '工艺流程', path: '/process' },
  { id: 'interactive', label: '光影互动', path: '/interactive' },
];

const handleNavigate = (option) => {
  if (!props.region) {
    showToast('请先选择地区');
    return;
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(10);
  }
  const currentRegion = saveRegion(props.region);
  router.replace({ path: option.path, query: { region: currentRegion } });
};
</script>

<style scoped>
.region-popup {
  width: 360rpx;
  min-height: 300rpx;
  padding: 30rpx 30rpx 26rpx;
  box-sizing: border-box;
  background-repeat: no-repeat;
  background-position: center;
  background-size: 100% 100%;
  filter: drop-shadow(0 18rpx 24rpx rgba(0, 0, 0, 0.45));
}

.popup-title {
  display: block;
  color: #ffb300;
  font-family: var(--art-font-title);
  font-size: 34rpx;
  font-weight: 700;
  line-height: 1.15;
  text-align: center;
  text-shadow: 0 4rpx 10rpx rgba(0, 0, 0, 0.75);
}

.popup-divider {
  width: 96rpx;
  height: 3rpx;
  margin: 12rpx auto 16rpx;
  border-radius: 999rpx;
  background: linear-gradient(90deg, transparent, #d4af37, transparent);
}

.menu-item {
  width: 300rpx;
  height: 72rpx;
  margin: 10rpx auto 0;
  padding: 0 24rpx;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-repeat: no-repeat;
  background-size: 100% 100%;
  color: #fff8e1;
  cursor: pointer;
}

.menu-item:active {
  transform: scale(0.97);
}

.menu-text {
  max-width: 220rpx;
  overflow: hidden;
  font-family: var(--art-font-body);
  font-size: 26rpx;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.menu-arrow {
  color: #ffb300;
  font-size: 34rpx;
  line-height: 1;
}
</style>
