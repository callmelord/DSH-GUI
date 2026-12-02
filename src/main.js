import { createApp } from 'vue'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import App from './App.vue'
import './style.css'

const app = createApp(App)
app.use(ElementPlus, { locale: zhCn })
// 让模板里可以直接写 dsh.xxx()（Vue 模板拿不到 window）
app.config.globalProperties.dsh = window.dsh
app.mount('#app')
