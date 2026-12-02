# DSH GUI

**DeepSeek Harness 图形控制面板** —— 给本地跑的 DSH（源码版）套一个能点的小窗口：
启动 / 停止 / 重启、看运行时长、看启动日志、做环境自检。

技术栈：**Electron + Vue 3 + Element Plus**（键盘控可忽略：也可以用 CLI）。

## 它解决什么问题

DSH 源码版平时靠一个终端窗口跑 `pnpm dsh web`，窗口一关服务就没了；
启动失败时错误又刷在终端里看不着。这个小面板把这些收进一个窗口：

- 一眼看到**在不在跑、跑了多久、端口通不通**
- 一键**启动 / 停止 / 重启**（停止带二次确认）
- **实时看启动日志**，排查启动失败
- **环境自检**：Node 版本、pnpm、lib 是否构建、profile 是否存在、3080 端口、Clash 代理
- 可以直接**复制带 token 的访问链接**

**只做启停与查看，不改任何 DSH 配置，不动 DSH 源码。**

## 界面

| 页面 | 内容 |
|---|---|
| 启动 | 状态、运行时长、PID、端口；启动 / 停止 / 重启 / 打开面板 / 复制链接 |
| 日志 | 实时 tail 启动日志，可暂停、切行数 |
| 环境自检 | Node/pnpm 版本、DSH 版本、lib 构建产物、profile、端口、插件降级记录 |
| 关于 | 版本、路径、检查上游有没有新 tag（只提示，不自动升级） |

左下角可切 自动 / 浅色 / 深色。

## 依赖

- Node.js ≥ 22（DSH 0.2.2 本身要求 ≥ 24.9，面板只要求 ≥ 22）
- 一个本地 DSH 源码目录（默认 `~/deepseek-harness`）
- Linux 桌面（路径逻辑按 Linux 写的；macOS / Windows 需要改 `electron/main.js`

里的 `/proc` 相关探测）

## 安装

```bash
git clone git@github.com:callmelord/DSH-GUI.git
cd DSH-GUI
npm install
npm run build
```

## 运行

```bash
./start.sh
```
或
```bash
npm run start
```

想从应用菜单启动，可以自己放一个 desktop 文件（把路径换成你的）：

```ini
[Desktop Entry]
Type=Application
Name=DSH 控制面板
Exec=/你的路径/DSH-GUI/start.sh
Icon=/你的路径/DSH-GUI/build/icon.png
Terminal=false
Categories=Development;
# 关键：让 GNOME 把运行中的窗口和这个 desktop 文件对上，Dock 才会显示正确图标
# 取值必须等于窗口的 WM_CLASS（可用 `xprop WM_CLASS` 查看），Electron 默认等于 package.json 的 name
StartupWMClass=dsh-gui
```

> 如果 Dock 里显示的是通用图标，几乎都是 `StartupWMClass` 没对上：
> `xprop WM_CLASS` 看窗口实际类名，抄进这一行，再 `update-desktop-database ~/.local/share/applications`。


## 自定义头图（可选）

启动页那个圆形图标默认是个 🚀 表情。想换成自己的图：

```bash
# 正方形 PNG，建议 512x512
cp 你的图.png public/hero.png
npm run build
```

`public/hero.png` 已在 `.gitignore` 里 —— 放自己的图不会被推到公开仓库；
没有这个文件时界面会自动退回 🚀，不影响别人 clone 下来使用。

## 配置

| 项 | 默认 | 说明 |
|---|---|---|
| DSH 源码目录 | `~/deepseek-harness` | 用环境变量 `DSH_REPO` 覆盖 |
| 启动日志 | `~/.dsh/logs/panel-dsh.log` | 面板启动 DSH 时把 stdout/stderr 写这里 |

## 安全设计

- **不改 DSH 配置**：面板只做进程启停，不写 `~/.dsh` 里任何文件。
- **独立进程**：DSH 挂了面板还在；面板挂了 DSH 不受影响。
- **停止有二次确认**：会明确提示「停止后当前对话会立刻中断」。
- **渲染进程无 Node**：`contextIsolation: true`、`nodeIntegration: false`，preload 只暴露白名单方法。
- **`--no-sandbox` 的原因**：Electron 的 `chrome-sandbox` 需要 `root:root 4755`，那要改系统权限；
  本面板只加载本地打包文件，所以用 `--no-sandbox` 运行。介意的话可以自行 `sudo chown root` +
  `chmod 4755 node_modules/electron/dist/chrome-sandbox` 后去掉该参数。

## 结构

```
electron/main.js      主进程：进程探测、启停、日志、自检
electron/preload.js   IPC 白名单
src/App.vue           侧边栏 + 主题
src/pages/*.vue       四个页面
start.sh              启动脚本（已处理软链路径、自动找 nvm 里的 node）
```

## 已知限制

- 只针对 **Linux**（依赖 `/proc`、`ss` 语义）。
- 只管理**源码版** DSH（`pnpm dsh web`），不管 npx 版。
- 启动 DSH 用的是 `pnpm dsh web`，所以 pnpm 必须在 PATH 里
  （`start.sh` 会尝试从 `~/.nvm` 里补最新版本）。

## License

MIT
