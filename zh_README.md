[English](./README.md)

# Hello-SUD-OpenPaaS-Web

SUD OpenPaaS Web SDK（`@sudtech/op-sdk@0.0.8`）宿主网页接入示例仓库，参考 `Hello-SUD-OpenPaaS-Android` 的分层结构设计，同时提供 **React 19** 与 **Vue 3** 两套完整可运行示例，并抽离跨框架可复用的 `packages/quickstart-core` 核心接入层。

## 项目结构

```text
Hello-SUD-OpenPaaS-Web/
├── packages/
│   └── quickstart-core/      # 对标 Android SUDGIWrapper + QuickStart，可直接复制到你的项目
│       └── src/
│           ├── game-controller.ts  # SDK 生命周期编排、切游戏/切账号与 -20006 会话恢复
│           ├── wrapped-client.ts   # SUDOPWrappedClient（用户身份、敏感信息、图片回调）
│           ├── image-wrapper.ts    # 浏览器图片能力实现（Canvas / 文件选择 / 预览浮层）
│           ├── extended-client.ts  # 自定义 Extended API 示例（window.app）
│           ├── auth-provider.ts    # 宿主后端对接入口（替换为你自己的签名/资料接口）
│           ├── config.ts           # 配置模型、多语言游戏名解析与 Web 包终端检查
│           ├── web-games.ts        # Web 游戏列表配置入口（读取 data/web-games.json）
│           ├── data/web-games.json # 首页展示的 Web 游戏静态清单
│           └── error-format.ts     # 全量错误码中文排查指引
├── apps/
│   ├── react-demo/           # Vite + React 19 + TS 多页示例（index.html 列表 + game.html 独立游戏页，端口 5173）
│   └── vue-demo/             # Vite + Vue 3 + TS 多页示例（index.html 列表 + game.html 独立游戏页，端口 5174）
```

## 环境要求

- Node.js >= 20
- pnpm >= 9
- 适用 SDK 版本：`@sudtech/op-sdk@^0.0.8`（已发布至公共 npm，无需单独安装 Axios）

## 接入前准备

1. 在 OpenPaaS 平台取得应用的 `appId`、`appKey`，并配置可访问的游戏。
2. 将平台中的 **Web 包名**配置为宿主页面的 `location.hostname`（不包含协议、端口或路径；例如 `https://play.example.com:8443/games` 对应 `play.example.com`，本地调试对应 `localhost` 或 `127.0.0.1`）。
3. 由**宿主服务端**生成当前用户的 `userSignature` 下发给前端页面，切勿在网页前端保存签名私钥。
4. 游戏需通过 Cocos 构建并上传至 OpenPaaS，发布对应终端（`1` 为桌面端，`2` 为移动端）的有效 Web 包。生产环境宿主与远程游戏入口均需使用 HTTPS，且游戏侧不得通过 `CSP frame-ancestors` 或 `X-Frame-Options` 拒绝 iframe 嵌入。

## 快速运行

### 1. 安装依赖并配置参数

```bash
pnpm install
```

可直接启动后点击右上角「配置」按钮填写参数，或先复制环境变量模板到本地 `.env.local`（已被 `.gitignore` 忽略）：

```bash
cp apps/react-demo/.env.example apps/react-demo/.env.local
cp apps/vue-demo/.env.example apps/vue-demo/.env.local
```

### 2. 启动 React 或 Vue 3 示例

```bash
# 启动 React 19 示例（http://localhost:5173）
pnpm dev:react

# 启动 Vue 3 示例（http://localhost:5174）
pnpm dev:vue

# 执行类型检查、核心单测与双端构建
pnpm typecheck
pnpm test
pnpm build
```

## 三分钟快速接入指南

如果你希望将接入代码快速集成到自己的 React / Vue / 原生 H5 项目中：

1. **安装 SDK**：
   ```bash
   pnpm add @sudtech/op-sdk
   ```
2. **复制 `packages/quickstart-core/src/`** 到你的工程目录，将 `auth-provider.ts` 中的 `resolveUserSignature` / `fetchUserProfile` 替换为你自己的后端请求。
3. **准备具备可见宽高的游戏容器**：
   ```html
   <div id="game-container" style="width: 100%; height: 80vh;"></div>
   ```
4. **按生命周期调用 SDK**：
   - 首次进入：`initSDK` → `auth` → `registerWrappedClient` / `registerExtendedClient` → `startGame`。
   - 获取游戏列表：初始化成功后即可调用 `SUDOP.getGameList({ page_no: 0, page_size: 20 })`，不要求先完成用户鉴权。
   - 检查终端包支持：用户鉴权后调用 `SUDOP.getGameSignature({ gameId })`，配合 `findWebPackage(meta.web_packages, terminal)` 检查 `1`（桌面端）/ `2`（移动端）发布情况。
   - 切换游戏：先调用 `currentGame.destroy()` 退出当前游戏，再直接调用 `SUDOP.startGame(...)`，会话仍有效时无需重新初始化或鉴权。
   - 退出宿主 SDK：销毁当前游戏并调用 `SUDOP.uninitSDK()`。

## 关键接入注意事项（`@sudtech/op-sdk@0.0.8`）

- **首页游戏列表来源（`web-games.json`）**：当前 `SUDOP.getGameList` 暂未支持只返回含 Web 游戏包的列表，因此 Demo 首页默认读取 `packages/quickstart-core/src/data/web-games.json` 展示 Web 游戏卡片（封面位于各应用 `public/assets/` 下）。接入你自己的应用时，请将清单中的示例 `game_id` 替换为你在 OpenPaaS 控制台绑定的正式 Web 游戏 ID；`QuickStartGameController.fetchGameList()` 仍保留供后续接口支持筛选后直接接入。
- **加载结果判断**：`startGame` Promise 完成仅表示 SDK 与游戏建立连接；游戏业务加载结果以 `onLoaded`、`onLoadFailed` 为准，两者均需处理。
- **`terminal` 参数**：`1` 为桌面端、`2` 为移动端，SDK 不自动跨终端回退。
- **游戏自行重启**：SDK 自动处理游戏重启并保持同一 `GameHandle` 有效，但 `handle.iframe` 可能更新，需要访问 iframe 时请动态读取，不要缓存旧节点。
- **`-20006 / TOKEN_REFRESH_FAILED` 会话恢复**：必须先调用 `SUDOP.uninitSDK()` 销毁 SDK，再重新执行初始化、鉴权与宿主回调注册（Demo 顶部异常条已提供一键恢复示例）。
- **版本能力边界**：`@sudtech/op-sdk@0.0.8` 聚焦初始化、鉴权、游戏列表、游戏签名、iframe 启动与重启、用户/图片 Wrapper、Extended API 与日志（`enableLog` / `setLog` / `getLogs`），不包含支付或广告接口。

## 开源许可

[MIT](./LICENSE)
