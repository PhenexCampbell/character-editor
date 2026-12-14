# 角色生成器（Character Editor）

本地 Web 小工具：用表单拼角色参数（年龄/脸型/发型/瞳色/服装/袜鞋/场景/画面构图/画风…），生成结构化提示词并出图；带画廊、模板收藏与预览图。

## 运行

需要 Node.js 18+（用到全局 fetch 与 ESM）。

```bash
npm start            # 或 node server.mjs
# 打开 http://127.0.0.1:3211/
```

Windows 也可双击 `启动人物编辑器.cmd` 或执行 `start.ps1`。

## 出图通道

页面底部可切换三种通道：

| channel | 说明 | 依赖 |
|---|---|---|
| `doubao` | 豆包网页登录态（0 积分）。经 `dsh-doubao-browser` 插件的 HTTP 路由出图 | DSH 正在运行且装了 `dsh-doubao-browser` 插件（`DOUBAO_BASE_PATH=/plugins/dsh-doubao-browser/api`） |
| `gateway` | 调本地 WorkBuddy 网关（OpenAI 兼容，`POST /v1/images/generations`） | `WB_GATEWAY`、`WB_GATEWAY_KEY` |
| `workbuddy` | 直接用 WorkBuddy 客户端模块 + 本机账号（只扣当前连接账号，不轮询） | `WORKBUDDY_CLIENT_LIB`、`WORKBUDDY_VAULT` |

更细的三种通道调用方式、鉴权与计费说明见 `出图渠道说明.md`。

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `PORT` | `3211` | 监听端口 |
| `HOST` | `127.0.0.1` | 绑定地址；设 `0.0.0.0` 可局域网/手机访问（无鉴权，注意暴露风险） |
| `PYTHON` | `python` | 用于去水印/身高归一化的 Python |
| `DSH_PORT` | `0` | 豆包通道探测 DSH 端口的起点（0=自动探测） |
| `WB_GATEWAY` | `http://127.0.0.1:8787` | 网关地址 |
| `WB_GATEWAY_KEY` | 空 | 网关 Key（Bearer），**必须自己设** |
| `WORKBUDDY_CLIENT_LIB` | 本机插件路径 | `dsh-connect-workbuddy` 的 host 模块 |
| `WORKBUDDY_VAULT` | `C:/Users/Phenex/.dsh/workbuddy-vault/cn` | WorkBuddy 账号凭证目录（workbuddy 通道用当前连接账号） |

## 目录

```
server.mjs            本地 HTTP 服务 + 三个出图通道
app.js / index.html   前端（表单、提示词、画廊、模板）
style.css
hair-svg.mjs          发型线稿预览
doubao-cdp.mjs        豆包出图前的页面归位（确保停在「图片生成」模式）
character-model.json  角色模型：选项、约束、提示词模板
_palettes.json        配色板
出图渠道说明.md        三种出图通道的调用/鉴权/计费说明
lib/build-character.mjs  参数 → 提示词 / 校验 / 随机角色
lib/_norm.py            立绘身高归一化
lib/_wm_wb.py           去水印
out/                  生成结果（运行时创建，已忽略）
previews/             预览缓存（运行时创建，已忽略）
```

## 说明

- 仓库不含任何账号、Key、Cookie 或生成产物；凭证一律走环境变量或本机目录。
- `_templates.json` 是模板收藏的落盘文件，首次启动自动创建为空数组。
- `out/`、`previews/` 由程序运行时创建并被 `.gitignore` 忽略。
