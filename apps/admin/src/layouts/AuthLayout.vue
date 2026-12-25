<template>
  <main class="auth-layout">
    <section class="auth-panel">
      <router-view />
    </section>
  </main>
</template>

<style scoped>
.auth-layout {
  display: grid;
  min-height: 100vh;
  place-items: center;
  padding: 24px;
  background: linear-gradient(120deg, #1a253a, #374d69);
}

.auth-panel {
  width: min(420px, 100%);
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: #fff;
  box-shadow: 0 24px 70px rgba(12, 20, 32, 0.28);
}
</style>
