<script setup>
import { onMounted, ref } from 'vue'
import { Refresh, WarnTriangleFilled } from '@element-plus/icons-vue'

const data = ref(null)
const loading = ref(false)

async function run() {
  loading.value = true
  data.value = await dsh.diagnostics()
  loading.value = false
}

onMounted(run)
</script>

<template>
  <div class="page">
    <div style="display: flex; align-items: center; margin-bottom: 16px">
      <el-text style="font-weight: 700; font-size: 17px">环境自检</el-text>
      <el-button :icon="Refresh" :loading="loading" style="margin-left: auto" @click="run">重新检查</el-button>
    </div>

    <el-alert
      v-if="data && data.engineWarn"
      type="warning"
      :closable="false"
      show-icon
      title="Node 版本低于 DSH 要求"
      :description="data.engineWarn"
      style="margin-bottom: 12px"
    />
    <el-alert
      v-if="data && data.degraded.length"
      type="error"
      :closable="false"
      show-icon
      :title="`有 ${data.degraded.length} 条插件降级记录`"
      style="margin-bottom: 12px"
    >
      <div v-for="(d, i) in data.degraded" :key="i" style="font-size: 12px; line-height: 1.6">{{ d }}</div>
    </el-alert>

    <el-descriptions v-if="data" :column="2" border>
      <el-descriptions-item label="Node">
        <span :class="data.node && data.node >= 'v24' ? 'ok-dot' : 'warn-dot'" />
        {{ data.node || '未知' }} <el-text type="info" size="small">（DSH 要求 ≥24.9.0）</el-text>
      </el-descriptions-item>
      <el-descriptions-item label="pnpm">{{ data.pnpm || '未知' }}</el-descriptions-item>
      <el-descriptions-item label="DSH 版本">{{ data.tag || '未知' }}</el-descriptions-item>
      <el-descriptions-item label="源码目录">
        <span :class="data.repoExists ? 'ok-dot' : 'bad-dot'" />{{ data.repoExists ? '存在' : '缺失' }}
      </el-descriptions-item>
      <el-descriptions-item label="构建产物 lib/">
        <span :class="data.libBuilt ? 'ok-dot' : 'bad-dot'" />{{ data.libBuilt ? '已构建' : '缺失（需 pnpm run build）' }}
      </el-descriptions-item>
      <el-descriptions-item label="web profile">
        <span :class="data.profileExists ? 'ok-dot' : 'bad-dot'" />{{ data.profileExists ? '存在' : '缺失' }}
      </el-descriptions-item>
      <el-descriptions-item label="端口 3080">
        <span :class="data.port3080 ? 'ok-dot' : 'bad-dot'" />{{ data.port3080 ? '监听中' : '未监听' }}
      </el-descriptions-item>
      <el-descriptions-item label="Clash 7897">
        <span :class="data.clash ? 'ok-dot' : 'warn-dot'" />{{ data.clash ? '监听中' : '未开启' }}
      </el-descriptions-item>
    </el-descriptions>

    <el-empty v-if="!data" description="正在检查…" />

    <div v-if="data" style="margin-top: 16px; display: flex; gap: 8px; flex-wrap: wrap">
      <el-button @click="dsh.openPath('repo')">打开源码目录</el-button>
      <el-button @click="dsh.openPath('profile')">打开 profile 目录</el-button>
      <el-button @click="dsh.openPath('dsh')">打开 ~/.dsh</el-button>
    </div>
  </div>
</template>
