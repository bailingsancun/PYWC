<template>
  <section>
    <h1 class="page-title">媒体库</h1>
    <p class="page-subtitle">/admin/media</p>

    <div class="toolbar">
      <div class="toolbar-left">
        <el-input v-model="query.keyword" :prefix-icon="Search" clearable placeholder="关键词" style="width: 230px" @keyup.enter="load" />
        <el-select v-model="query.mediaType" clearable placeholder="媒体类型" style="width: 140px">
          <el-option v-for="type in mediaTypesOptions" :key="type.value" :label="type.label" :value="type.value" />
        </el-select>
        <el-input v-model="query.pageSource" clearable placeholder="模块来源" style="width: 140px" @keyup.enter="load" />
        <el-select v-model="query.status" clearable placeholder="状态" style="width: 120px">
          <el-option label="启用" value="1" />
          <el-option label="禁用" value="0" />
        </el-select>
        <el-button :icon="Search" type="primary" @click="load">查询</el-button>
        <el-button :icon="Refresh" @click="reset">重置</el-button>
      </div>
      <div class="toolbar-right">
        <el-button :icon="Upload" type="primary" @click="openUpload">上传</el-button>
        <el-button :icon="Plus" @click="openCreate">登记资源</el-button>
      </div>
    </div>

    <div class="data-panel">
      <el-table v-loading="loading" :data="items" stripe>
        <el-table-column label="预览" width="86">
          <template #default="{ row }">
            <img v-if="row.mediaType === 'image'" class="table-thumb" :src="resolveAssetUrl(row.fullUrl || row.url)" alt="" />
            <el-icon v-else class="file-icon"><Document /></el-icon>
          </template>
        </el-table-column>
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="title" label="标题" min-width="160" show-overflow-tooltip />
        <el-table-column prop="url" label="地址" min-width="260" show-overflow-tooltip />
        <el-table-column prop="mediaType" label="类型" width="100" />
        <el-table-column prop="pageSource" label="模块" width="120" />
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="Number(row.status) === 1 ? 'success' : 'info'" effect="plain">
              {{ Number(row.status) === 1 ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" fixed="right" width="156">
          <template #default="{ row }">
            <el-button :icon="Edit" text type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button :icon="Delete" text type="danger" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-row">
        <el-pagination
          v-model:current-page="query.page"
          v-model:page-size="query.pageSize"
          background
          layout="total, sizes, prev, pager, next, jumper"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          @change="load"
        />
      </div>
    </div>

    <el-drawer v-model="drawerVisible" :title="form.id ? '编辑媒体' : '登记资源'" size="640px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
        <div class="form-grid">
          <el-form-item label="资源地址" prop="url" class="span-2">
            <el-input v-model="form.url" />
          </el-form-item>
          <el-form-item label="标题">
            <el-input v-model="form.title" />
          </el-form-item>
          <el-form-item label="稳定标识">
            <el-input v-model="form.mediaKey" />
          </el-form-item>
          <el-form-item label="媒体类型">
            <el-select v-model="form.mediaType" style="width: 100%">
              <el-option v-for="type in mediaTypesOptions" :key="type.value" :label="type.label" :value="type.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="存储类型">
            <el-select v-model="form.storageType" style="width: 100%">
              <el-option label="本地" value="local" />
              <el-option label="远程" value="remote" />
            </el-select>
          </el-form-item>
          <el-form-item label="模块来源">
            <el-input v-model="form.pageSource" />
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="form.status" style="width: 100%">
              <el-option label="启用" :value="1" />
              <el-option label="禁用" :value="0" />
            </el-select>
          </el-form-item>
          <el-form-item label="替代文本" class="span-2">
            <el-input v-model="form.altText" />
          </el-form-item>
          <el-form-item label="描述" class="span-2">
            <el-input v-model="form.description" type="textarea" :rows="4" />
          </el-form-item>
          <el-form-item label="来源">
            <el-input v-model="form.source" />
          </el-form-item>
          <el-form-item label="版权说明">
            <el-input v-model="form.copyrightInfo" />
          </el-form-item>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="drawerVisible = false">取消</el-button>
        <el-button :loading="saving" type="primary" @click="save">保存</el-button>
      </template>
    </el-drawer>

    <el-dialog v-model="uploadVisible" title="上传媒体" width="520px">
      <el-form :model="uploadForm" label-position="top">
        <el-form-item label="文件">
          <el-upload
            drag
            :auto-upload="false"
            :limit="1"
            :on-change="onFileChange"
            :on-remove="onFileRemove"
          >
            <el-icon class="upload-icon"><UploadFilled /></el-icon>
            <div class="el-upload__text">拖入或点击选择文件</div>
          </el-upload>
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="uploadForm.title" />
        </el-form-item>
        <el-form-item label="模块">
          <el-input v-model="uploadForm.module" />
        </el-form-item>
        <el-form-item label="媒体类型">
          <el-select v-model="uploadForm.mediaType" clearable style="width: 100%">
            <el-option v-for="type in mediaTypesOptions" :key="type.value" :label="type.label" :value="type.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="页面来源">
          <el-input v-model="uploadForm.pageSource" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="uploadVisible = false">取消</el-button>
        <el-button :loading="uploading" type="primary" @click="submitUpload">上传</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete, Document, Edit, Plus, Refresh, Search, Upload, UploadFilled } from '@element-plus/icons-vue'
import request, { resolveAssetUrl } from '@/shared/api/request'
import { mediaTypesOptions } from '@/app/config/modules'

const loading = ref(false)
const saving = ref(false)
const uploading = ref(false)
const drawerVisible = ref(false)
const uploadVisible = ref(false)
const formRef = ref()
const items = ref([])
const total = ref(0)
const selectedFile = ref(null)

const query = reactive({
  page: 1,
  pageSize: 20,
  keyword: '',
  mediaType: '',
  pageSource: '',
  status: ''
})

const form = reactive({})
const uploadForm = reactive({
  title: '',
  module: 'admin',
  mediaType: '',
  pageSource: ''
})

const rules = {
  url: [{ required: true, message: '请填写资源地址', trigger: 'blur' }]
}

const resetForm = () => {
  Object.keys(form).forEach(key => delete form[key])
  Object.assign(form, {
    mediaType: 'image',
    storageType: 'local',
    status: 1
  })
}

const load = async () => {
  loading.value = true
  try {
    const result = await request.get('/admin/media', query)
    items.value = result.items || []
    total.value = result.total || 0
  } catch (error) {
    ElMessage.error(error.message || '媒体列表加载失败')
  } finally {
    loading.value = false
  }
}

const reset = () => {
  Object.assign(query, { page: 1, keyword: '', mediaType: '', pageSource: '', status: '' })
  load()
}

const openCreate = () => {
  resetForm()
  drawerVisible.value = true
}

const openEdit = async row => {
  resetForm()
  drawerVisible.value = true
  saving.value = true
  try {
    Object.assign(form, await request.get(`/admin/media/${row.id}`))
  } catch (error) {
    ElMessage.error(error.message || '媒体详情加载失败')
  } finally {
    saving.value = false
  }
}

const save = async () => {
  await formRef.value?.validate()
  saving.value = true
  try {
    if (form.id) {
      await request.put(`/admin/media/${form.id}`, form)
    } else {
      await request.post('/admin/media', form)
    }
    ElMessage.success('保存成功')
    drawerVisible.value = false
    load()
  } catch (error) {
    ElMessage.error(error.message || '保存失败')
  } finally {
    saving.value = false
  }
}

const remove = async row => {
  await ElMessageBox.confirm(`确认删除「${row.title || row.url}」？`, '删除确认', { type: 'warning' })
  try {
    await request.delete(`/admin/media/${row.id}`)
    ElMessage.success('已删除')
    load()
  } catch (error) {
    ElMessage.error(error.message || '删除失败')
  }
}

const openUpload = () => {
  selectedFile.value = null
  uploadVisible.value = true
}

const onFileChange = file => {
  selectedFile.value = file.raw
}

const onFileRemove = () => {
  selectedFile.value = null
}

const submitUpload = async () => {
  if (!selectedFile.value) {
    ElMessage.warning('请选择文件')
    return
  }
  uploading.value = true
  try {
    const data = new FormData()
    data.append('file', selectedFile.value)
    Object.entries(uploadForm).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') data.append(key, value)
    })
    await request.post('/admin/media/upload', data)
    ElMessage.success('上传成功')
    uploadVisible.value = false
    load()
  } catch (error) {
    ElMessage.error(error.message || '上传失败')
  } finally {
    uploading.value = false
  }
}

onMounted(() => {
  resetForm()
  load()
})
</script>

<style scoped>
.pagination-row {
  display: flex;
  justify-content: flex-end;
  padding: 16px;
}

.file-icon {
  width: 52px;
  height: 52px;
  border-radius: 6px;
  border: 1px solid #e3e8f0;
  background: #f7f8fa;
  color: #697586;
  font-size: 24px;
}

.upload-icon {
  color: #315aaf;
  font-size: 34px;
}
</style>
