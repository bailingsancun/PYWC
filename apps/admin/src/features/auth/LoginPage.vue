<template>
  <div class="login-card">
    <div class="login-head">
      <p class="eyebrow">Cloud Shadow Admin</p>
      <h1>后台登录</h1>
    </div>

    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @keyup.enter="submit">
      <el-form-item label="账号" prop="username">
        <el-input v-model="form.username" :prefix-icon="User" size="large" autocomplete="username" />
      </el-form-item>
      <el-form-item label="密码" prop="password">
        <el-input
          v-model="form.password"
          :prefix-icon="Lock"
          size="large"
          type="password"
          show-password
          autocomplete="current-password"
        />
      </el-form-item>
      <el-button :loading="loading" type="primary" size="large" class="login-button" @click="submit">
        登录
      </el-button>
    </el-form>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Lock, User } from '@element-plus/icons-vue'
import { useAuthStore } from '@/shared/stores/auth.store'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const formRef = ref()
const loading = ref(false)
const form = reactive({
  username: 'admin',
  password: 'admin'
})

const rules = {
  username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

const submit = async () => {
  await formRef.value?.validate()
  loading.value = true
  try {
    await auth.login(form)
    ElMessage.success('登录成功')
    router.replace(route.query.redirect || '/dashboard')
  } catch (error) {
    ElMessage.error(error.message || '登录失败')
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-card {
  padding: 34px;
}

.login-head {
  margin-bottom: 28px;
}

.eyebrow {
  margin: 0 0 8px;
  color: #697586;
  font-size: 13px;
}

h1 {
  margin: 0;
  color: #18212f;
  font-size: 28px;
  letter-spacing: 0;
}

.login-button {
  width: 100%;
  margin-top: 6px;
}
</style>
