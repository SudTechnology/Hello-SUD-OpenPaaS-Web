[中文文档](./zh_README.md)

# Hello-SUD-OpenPaaS-Web

Official-style host web integration demo for **SUD OpenPaaS Web SDK (`@sudtech/op-sdk@0.0.8`)**, providing both **React 19** and **Vue 3** example apps built on top of a shared, copy-paste-ready TypeScript integration module (`packages/quickstart-core`).

## Repository Structure

```text
Hello-SUD-OpenPaaS-Web/
├── packages/
│   └── quickstart-core/      # Framework-agnostic SDK integration layer (copy directly into your app)
│       └── src/
│           ├── game-controller.ts  # Lifecycle orchestration, game switching & -20006 session recovery
│           ├── wrapped-client.ts   # SUDOPWrappedClient (user identity, profile, image callbacks)
│           ├── image-wrapper.ts    # Browser image helpers (Canvas / File Picker / Preview modal)
│           ├── extended-client.ts  # Example custom Extended API (`window.app`)
│           ├── auth-provider.ts    # Replaceable host backend adapter for userSignature & userProfile
│           ├── config.ts           # Launch config, localized game name & Web package inspection
│           ├── i18n.ts             # Lightweight zh-CN / en-US UI localization (shared across React & Vue)
│           ├── web-games.ts        # Static Web game catalog loader (backed by data/web-games.json)
│           ├── data/web-games.json # Default Web game list rendered on the Home page
│           └── error-format.ts     # Troubleshooting hints for SDKError codes
├── apps/
│   ├── react-demo/           # Vite + React 19 + TS multi-page demo (index.html + game.html, port 5173)
│   └── vue-demo/             # Vite + Vue 3 + TS multi-page demo (index.html + game.html, port 5174)
```

## Requirements

- Node.js >= 20
- pnpm >= 9
- Target SDK version: `@sudtech/op-sdk@^0.0.8` (published on npm; no Axios peer dependency required)

## Before You Start

1. Obtain `appId` and `appKey` from the OpenPaaS Console and bind your games.
2. Configure the **Web Package Name** in the console to match your host page's `location.hostname` (without protocol, port, or path — e.g. `https://play.example.com:8443/games` → `play.example.com`; for local testing, `localhost` or `127.0.0.1`).
3. **User signature & profile endpoints**: Aligned with `Hello-SUD-OpenPaaS-Android` and `Hello-SUD-OpenPaaS-iOS`, the demo defaults to the official demo backend (`https://hello-op.sud.ltd/v1/app/generate/user/signature` and `/v1/app/get/user/profile`), so official demo credentials only require filling in `App ID` and `App Key`. When integrating your own production app, replace these URLs with your **host backend** (never embed your signing private key in browser code).
4. Ensure target games are built via Cocos and published to OpenPaaS with a valid Web package for the desired `terminal` (`1` = Desktop, `2` = Mobile). Production hosts and remote game origins must use HTTPS and permit iframe embedding (`CSP frame-ancestors` / `X-Frame-Options`).

## Quick Run

### 1. Install & Configure Environment

```bash
pnpm install
```

Optionally copy `.env.example` to `.env.local` in `apps/react-demo/` and/or `apps/vue-demo/`, or fill in the configuration directly in the web UI:

```bash
cp apps/react-demo/.env.example apps/react-demo/.env.local
cp apps/vue-demo/.env.example apps/vue-demo/.env.local
```

### 2. Run React or Vue 3 Demo

```bash
# Run React 19 demo (http://localhost:5173)
pnpm dev:react

# Run Vue 3 demo (http://localhost:5174)
pnpm dev:vue

# Typecheck, test, and build both apps
pnpm typecheck
pnpm test
pnpm build
```

### 3. Choose a Game and Launch Mode

React and Vue share [web-games.json](packages/quickstart-core/src/data/web-games.json). Both apps bundle the catalog at build time. The home page makes no game list or JSON requests. Select Mobile and click `op-demo-web` to launch production game `2099807476532957186` with your own application credentials and user signature.

- **Direct launch**. When the game ID and terminal match a configured release, the controller passes `directGame` to `SUDOP.initSDK`. It skips `/v1/game/signature` and retains user authentication and game build verification. A failed direct launch surfaces the error without switching modes.
- **Game signature**. For an unlisted ID, a different terminal, or a metadata-only entry, the SDK uses the game signature endpoint to select a package. This requires the service to support game signatures.

Add a catalog entry with a unique string `game_id`, a `game_name`, and a `game_icon`. For direct launch, include `terminal`, `url`, and `tokenHash` together. Use a static HTTPS URL and the 64-character lowercase hexadecimal `token_hash` from the same production release. Never include the raw build token. Update the URL and hash together when replacing a build, then rebuild and deploy the apps.

## Three-Minute Integration Guide

To integrate `@sudtech/op-sdk` into your own React, Vue, or vanilla TypeScript project:

1. **Install the SDK**:
   ```bash
   pnpm add @sudtech/op-sdk
   ```
2. **Copy `packages/quickstart-core/src/`** into your app, and replace `resolveUserSignature` / `fetchUserProfile` in `auth-provider.ts` with calls to your own backend.
3. **Prepare a visible game container** with explicit dimensions before calling `startGame`:
   ```html
   <div id="game-container" style="width: 100%; height: 80vh;"></div>
   ```
4. **Initialize, authenticate, register callbacks, and launch**:
   ```ts
   import { SDKError, SUDOP, type GameHandle } from '@sudtech/op-sdk'

   import { findDirectGame } from './web-games'

   let currentGame: GameHandle | undefined

   export async function enterGame(userSignature: string, gameId: string) {
     const container = document.querySelector<HTMLElement>('#game-container')
     if (!container) throw new Error('Game container not found')

     try {
       const appId = 'YOUR_APP_ID'
       const game = findDirectGame(gameId, 2)
       await SUDOP.initSDK({
         appId,
         appKey: 'YOUR_APP_KEY',
         directGame: game && {
           environment: 'pro',
           appId,
           gameId,
           terminal: game.terminal,
           url: game.url,
           tokenHash: game.tokenHash,
         },
       })
       await SUDOP.auth({ userSignature })

       SUDOP.registerWrappedClient({
         onGetLegacyUserIdentity: () => ({}),
         onGetUserInfo: () => ({
           nickname: 'Player',
           avatar: 'https://example.com/avatar.png',
         }),
       })

       currentGame = await SUDOP.startGame({
         container,
         gameId,
         terminal: 2, // 1 = Desktop, 2 = Mobile
         query: 'source=lobby',
         appVersion: '1.0.0',
         loadingTipText: 'Loading game…',
         onLoadProgress(progress) {
           console.info('Load progress', progress)
         },
         onLoaded() {
           console.info('Game loaded')
         },
         onLoadFailed(error) {
           console.error('Game load failed', error.code, error.kind)
         },
       })
     } catch (error) {
       if (error instanceof SDKError) {
         console.error('enterGame failed', error.code, error.kind, error.message)
       }
       SUDOP.uninitSDK()
       throw error
     }
   }
   ```

## Key Integration Notes (`@sudtech/op-sdk@0.0.8`)

- **Switching games**: Destroy the current handle. The controller reinitializes the SDK and authenticates again when changing direct releases or switching between direct and signature modes. Games using signatures can share a valid session.
- **Switching accounts**: Exit any running game first (`currentGame.destroy()`), then call `SUDOP.auth({ userSignature })` with the new user's signature.
- **Handling `-20006 / TOKEN_REFRESH_FAILED`**: Call `SUDOP.uninitSDK()`, then re-run `initSDK`, `auth`, and `registerWrappedClient` / `registerExtendedClient`. Calling `auth` alone cannot recover a cleared session.
- **Game self-restart**: The SDK reuses the same `GameHandle` when a game restarts internally, while replacing the underlying iframe node. Always read `handle.iframe` dynamically instead of caching the old DOM node.
- **Scope of `0.0.8`**: This release covers initialization, authentication, game list, game signature, iframe launch/restart, user & image Wrapper callbacks, Extended API, and logging (`enableLog`, `setLog`, `getLogs`). Payment and ad APIs are not part of `0.0.8`.

## License

[MIT](./LICENSE)
