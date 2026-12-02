<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Download, FolderOpened } from '@element-plus/icons-vue'

const status = ref({})
const update = ref(null)
const checking = ref(false)

onMounted(async () => {
  status.value = await dsh.status()
})

async function checkUpdate() {
  checking.value = true
  update.value = await dsh.checkUpdate()
  checking.value = false
  if (!update.value.ok) ElMessage.error(update.value.message)
  else ElMessage.success('远端最新：' + (update.value.latest || '无'))
}
</script>

<template>
  <div class="page">
    <div class="hero" style="text-align: left">
      <div style="display: flex; align-items: center; gap: 14px">
        <span class="brand-badge" style="width: 46px; height: 46px; font-size: 18px; border-radius: 12px">DS</span>
        <div>
          <div style="font-size: 19px; font-weight: 700">DeepSeek Harness 控制面板</div>
          <div style="font-size: 13px; color: var(--el-text-color-secondary); margin-top: 4px">
            Electron + Vue 3 + Element Plus · 只做启停与查看，不改任何配置
          </div>
        </div>
      </div>

      <el-descriptions :column="1" border style="margin-top: 22px">
        <el-descriptions-item label="DSH 版本">{{ status.version || '未知' }}</el-descriptions-item>
        <el-descriptions-item label="源码目录">{{ status.repo }}</el-descriptions-item>
        <el-descriptions-item label="面板数据目录">~/Applications/dsh-panel</el-descriptions-item>
        <el-descriptions-item label="日志文件">{{ status.logFile }}</el-descriptions-item>
      </el-descriptions>

      <div style="margin-top: 18px; display: flex; gap: 8px; flex-wrap: wrap">
        <el-button :icon="FolderOpened" @click="dsh.openPath('repo')">源码目录</el-button>
        <el-button :icon="FolderOpened" @click="dsh.openPath('dsh')">~/.dsh</el-button>
        <el-button :icon="Download" :loading="checking" @click="checkUpdate">检查 DSH 新版本</el-button>
      </div>

      <el-alert
        v-if="update && update.ok"
        style="margin-top: 14px"
        :type="update.latest && update.latest !== status.version ? 'warning' : 'success'"
        :closable="false"
        show-icon
        :title="
          update.latest && update.latest !== status.version
            ? `有新版本：${update.latest}（当前 ${status.version}）—— 面板不会自动升级`
            : `已是最新（${status.version}）`
        "
      >
        <div v-if="update.all" style="font-size: 12px">最近标签：{{ update.all.join(' / ') }}</div>
      </el-alert>
      <el-alert
        v-if="update && !update.ok"
        style="margin-top: 14px"
        type="error"
        :closable="false"
        show-icon
        :title="update.message"
      />
    </div>
  </div>
</template>
