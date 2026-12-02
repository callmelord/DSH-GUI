#!/bin/bash
#====================================================
#     Desc: 启动 DSH 图形控制面板（Electron，只做启停与查看）
#     Author: EPenguin
#====================================================
IFS=$'\n'

# 自身可能是软链，解析到真实路径
SELF="$(readlink -f "$0" 2>/dev/null || echo "$0")"
APP_DIR="$(dirname "$SELF")"

# nvm 用户：把最新的 node 补进 PATH（GUI 会话里没有）
if [ -d "$HOME/.nvm/versions/node" ]; then
	latest="$(ls -1 "$HOME/.nvm/versions/node" 2>/dev/null | sort -V | tail -1)"
	[ -n "$latest" ] && export PATH="$HOME/.nvm/versions/node/$latest/bin:$PATH"
fi

function color() {
	case "$1" in
	red) c="\033[1;31m" ;;
	green) c="\033[1;32m" ;;
	yellow) c="\033[1;33m" ;;
	*) c="\033[0m" ;;
	esac
	echo -e "${c}$2\033[0m"
}

function print_kv() {
	local label="$1"
	local value="$2"
	local color_type="${3:-green}"
	case "$color_type" in
	red) c="\033[1;31m" ;;
	green) c="\033[1;32m" ;;
	yellow) c="\033[1;33m" ;;
	*) c="\033[0m" ;;
	esac
	echo -e "\033[1;33m${label}\033[0m ${c}${value}\033[0m"
}

function fail() {
	print_kv "$1" "$2" red
	if command -v zenity >/dev/null 2>&1 && [ -n "${DISPLAY:-}" ]; then
		zenity --error --title="DSH 控制面板" --width=420 --text="$1\n\n$2" 2>/dev/null
	fi
	exit 1
}

function start_panel() {
	print_kv "启动面板" "start" yellow
	if [ ! -x "$APP_DIR/node_modules/electron/dist/electron" ]; then
		fail "依赖缺失" "找不到 $APP_DIR/node_modules/electron/dist/electron\n请先在本目录执行：npm install"
	fi
	if [ ! -f "$APP_DIR/dist/index.html" ]; then
		print_kv "构建界面" "npm run build" yellow
		(cd "$APP_DIR" && npm run build) || fail "构建失败" "npm run build 出错了"
	fi
	cd "$APP_DIR" || fail "切换目录失败" "$APP_DIR"
	# --no-sandbox：chrome-sandbox 需要 root 4755，本面板只加载本地文件
	setsid ./node_modules/.bin/electron . --no-sandbox >/tmp/dsh-panel.log 2>&1 &
	print_kv "已启动" "窗口应该已经出现"
}

function usage() {
	cat <<UEOF
用法: $0

无参数        启动 DSH 控制面板

说明:
  - 面板只负责启动/停止/查看 DSH，不修改任何 DSH 配置
  - DSH 源码目录默认 ~/deepseek-harness，可用 DSH_REPO 环境变量指定
  - 界面改动后需重新构建：npm run build
  - 日志: /tmp/dsh-panel.log
UEOF
}

while [[ $# -gt 0 ]]; do
	case "$1" in
	-h | --help)
		usage
		exit 0
		;;
	*)
		echo "错误：未知参数 '$1'"
		exit 1
		;;
	esac
done

start_panel
