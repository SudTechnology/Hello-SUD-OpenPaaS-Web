import { afterEach, describe, expect, it, vi } from 'vitest'

const mockDestroy = vi.fn()
const mockInitSDK = vi.fn()
const mockAuth = vi.fn()
const mockGetGameList = vi.fn()
const mockGetGameSignature = vi.fn()
const mockStartGame = vi.fn()
const mockRegisterWrappedClient = vi.fn()
const mockRegisterExtendedClient = vi.fn()
const mockUninitSDK = vi.fn()
const mockEnableLog = vi.fn()
const mockSetLog = vi.fn()
const mockGetLogs = vi.fn()

vi.mock('@sudtech/op-sdk', () => {
  class MockSDKError extends Error {
    readonly code: number
    readonly origin: 'server' | 'client' | 'web'
    readonly kind: string

    constructor(options: {
      code: number
      origin: 'server' | 'client' | 'web'
      kind: string
      message: string
    }) {
      super(options.message)
      this.code = options.code
      this.origin = options.origin
      this.kind = options.kind
    }
  }

  return {
    ClientErrorCode: {
      NetworkError: -1,
      GameStartCancelled: -10101,
      SdkNotInitialized: -10103,
      InvalidParams: -10104,
      RequestTimeout: -10402,
    },
    WebSdkErrorCode: {
      Unknown: -20000,
      SdkAlreadyInitialized: -20001,
      GameReadyTimeout: -20002,
      InvalidResponse: -20003,
      HttpErrorWithoutRetCode: -20004,
      GameTokenInvalid: -20005,
      TokenRefreshFailed: -20006,
      BridgeProtocolError: -20007,
      SdkActionNotAllowed: -20009,
      WrapperNotRegistered: -20010,
      WrapperCallbackFailed: -20011,
      GameAlreadyRunning: -20012,
      SdkDestroyed: -20013,
      RuntimeEnvironmentUnsupported: -20014,
      ExtendedNamespaceNotRegistered: -20020,
      ExtendedMethodNotRegistered: -20021,
      ExtendedCallbackFailed: -20022,
      ExtendedPayloadSerializationError: -20023,
      ExtendedNamespaceInvalid: -20024,
      ExtendedNamespaceReserved: -20025,
      ExtendedClientInvalid: -20026,
      ExtendedResultSerializationError: -20027,
    },
    SDKError: MockSDKError,
    SUDOP: {
      initSDK: (...args: unknown[]) => mockInitSDK(...args),
      auth: (...args: unknown[]) => mockAuth(...args),
      getGameList: (...args: unknown[]) => mockGetGameList(...args),
      getGameSignature: (...args: unknown[]) => mockGetGameSignature(...args),
      startGame: (...args: unknown[]) => mockStartGame(...args),
      registerWrappedClient: (...args: unknown[]) =>
        mockRegisterWrappedClient(...args),
      registerExtendedClient: (...args: unknown[]) =>
        mockRegisterExtendedClient(...args),
      uninitSDK: (...args: unknown[]) => mockUninitSDK(...args),
    },
    enableLog: (...args: unknown[]) => mockEnableLog(...args),
    setLog: (...args: unknown[]) => mockSetLog(...args),
    getLogs: (...args: unknown[]) => mockGetLogs(...args),
    findWebPackage: (
      packages:
        | Array<{ terminal: number; url: string; token_hash: string }>
        | undefined,
      terminal: number,
    ) => packages?.find((pkg) => pkg.terminal === terminal),
  }
})

import { ClientErrorCode, SDKError, WebSdkErrorCode } from '@sudtech/op-sdk'
import {
  assertSafeImageUrl,
  buildGamePageUrl,
  clearSessionConfigOverrides,
  createBaseConfigFromEnv,
  createConfigFromEnv,
  createManagedImageWrapperClient,
  DEFAULT_DEMO_USER_PROFILE_URL,
  DEFAULT_DEMO_USER_SIGNATURE_URL,
  DEFAULT_QUICKSTART_CONFIG,
  formatSDKError,
  getMissingConfigReason,
  parseGamePageParams,
  QuickStartGameController,
  resolveLocalizedGameName,
  resolveUserSignature,
  saveSessionConfigDiff,
} from '../src'

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('quickstart-core', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('keeps constructor pure and detaches global logger on unmount without spurious events when idle', () => {
    const controller = new QuickStartGameController({
      framework: 'React',
      initialConfig: DEFAULT_QUICKSTART_CONFIG,
    })

    // Pure constructor: no global SDK side effects during React render
    expect(mockEnableLog).not.toHaveBeenCalled()
    expect(mockSetLog).not.toHaveBeenCalled()

    // StrictMode mount -> unmount -> remount cycle while idle
    controller.mount()
    expect(mockEnableLog).toHaveBeenCalledWith(true)
    expect(mockSetLog).toHaveBeenCalledWith(expect.any(Function))

    controller.unmount()
    expect(mockSetLog).toHaveBeenLastCalledWith(null)
    expect(mockUninitSDK).not.toHaveBeenCalled()
    expect(controller.getState().events).toHaveLength(0)

    controller.mount()
    expect(controller.getState().events).toHaveLength(0)
  })

  it('resolves localized game names with sensible fallback order', () => {
    expect(
      resolveLocalizedGameName({ zh: '开心消消乐', default: 'Match' }, 'zh-CN'),
    ).toBe('开心消消乐')
    expect(resolveLocalizedGameName({ default: 'Space Run' }, 'fr-FR')).toBe(
      'Space Run',
    )
    expect(resolveLocalizedGameName(undefined, 'zh-CN')).toBe('未命名游戏')
    expect(resolveLocalizedGameName(undefined, 'en-US')).toBe('Untitled Game')
  })

  it('strictly respects authMode in resolveUserSignature without falling back to hidden endpoint', async () => {
    await expect(
      resolveUserSignature(
        {
          ...DEFAULT_QUICKSTART_CONFIG,
          authMode: 'manual',
          userSignature: '',
          userSignatureUrl: 'https://your-server.example.com/sign',
        },
        'zh-CN',
      ),
    ).rejects.toThrow('手动签名模式')
  })

  it('validates image URLs and rejects dangerous protocols', () => {
    expect(assertSafeImageUrl('https://cdn.example.com/a.png')).toBe(
      'https://cdn.example.com/a.png',
    )
    expect(assertSafeImageUrl('blob:https://play.example.com/123')).toBe(
      'blob:https://play.example.com/123',
    )
    expect(
      assertSafeImageUrl('data:image/png;base64,iVBORw0KGgo='),
    ).toBe('data:image/png;base64,iVBORw0KGgo=')

    expect(() => assertSafeImageUrl('javascript:alert(1)')).toThrow(
      /Unsupported image URL protocol/,
    )
    expect(() => assertSafeImageUrl('data:text/html,<script>1</script>')).toThrow(
      /Unsupported image URL protocol/,
    )
    expect(() =>
      assertSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='),
    ).toThrow(/Unsupported image URL protocol/)
  })

  it('flags -20006 TOKEN_REFRESH_FAILED as requiring full session reset', () => {
    const error = new SDKError({
      code: WebSdkErrorCode.TokenRefreshFailed,
      origin: 'web',
      kind: 'TOKEN_REFRESH_FAILED',
      message: 'Token refresh failed',
    })
    const formatted = formatSDKError(error)
    expect(formatted.needsSessionReset).toBe(true)
    expect(formatted.hint).toContain('uninitSDK()')
  })

  it('awaits in-flight initSDK before running concurrent fetchGameList', async () => {
    const initDeferred = createDeferred<Record<string, never>>()
    const order: string[] = []
    mockInitSDK.mockImplementation(() => {
      order.push('init:start')
      return initDeferred.promise.then((v) => {
        order.push('init:done')
        return v
      })
    })
    mockGetGameList.mockImplementation(async () => {
      order.push('list:call')
      return { page_no: 0, page_size: 12, total: 0, records: [] }
    })

    const controller = new QuickStartGameController({
      framework: 'React',
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'demo-app-id',
        appKey: 'demo-app-key',
      },
    })

    const initPromise = controller.initSDK()
    const listPromise = controller.fetchGameList(0, 12)
    expect(mockGetGameList).not.toHaveBeenCalled()

    initDeferred.resolve({})
    await Promise.all([initPromise, listPromise])

    expect(order).toEqual(['init:start', 'init:done', 'list:call'])
  })

  it('preserves authenticated status when re-authentication fails with a non-reset error', async () => {
    mockInitSDK.mockResolvedValue({})
    mockAuth.mockResolvedValueOnce(undefined).mockRejectedValueOnce(
      new SDKError({
        code: ClientErrorCode.NetworkError,
        origin: 'client',
        kind: 'NETWORK_ERROR',
        message: 'Network down',
      }),
    )

    const controller = new QuickStartGameController({
      framework: 'React',
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'demo-app-id',
        appKey: 'demo-app-key',
        authMode: 'manual',
        userSignature: 'sig-1',
      },
    })

    await controller.authenticate()
    expect(controller.getState().sdkStatus).toBe('authenticated')

    await expect(
      controller.authenticate({ userSignature: 'sig-2' }),
    ).rejects.toThrow('Network down')
    expect(controller.getState().sdkStatus).toBe('authenticated')
  })

  it('ignores stale out-of-order fetchGameList responses', async () => {
    mockInitSDK.mockResolvedValue({})
    const page0 = createDeferred<{
      page_no: number
      page_size: number
      total: number
      records: Array<{
        game_id: string
        game_name: Record<string, string>
        game_icon: string
        version: string
      }>
    }>()
    const page1 = createDeferred<{
      page_no: number
      page_size: number
      total: number
      records: Array<{
        game_id: string
        game_name: Record<string, string>
        game_icon: string
        version: string
      }>
    }>()
    mockGetGameList
      .mockReturnValueOnce(page0.promise)
      .mockReturnValueOnce(page1.promise)

    const controller = new QuickStartGameController({
      framework: 'Vue 3',
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'demo-app-id',
        appKey: 'demo-app-key',
      },
    })

    await controller.initSDK()
    const req0 = controller.fetchGameList(0, 12)
    const req1 = controller.fetchGameList(1, 12)

    page1.resolve({
      page_no: 1,
      page_size: 12,
      total: 20,
      records: [
        {
          game_id: 'game-page-1',
          game_name: { default: 'Page 1 Game' },
          game_icon: '',
          version: '1.0.0',
        },
      ],
    })
    await req1

    page0.resolve({
      page_no: 0,
      page_size: 12,
      total: 20,
      records: [
        {
          game_id: 'game-page-0',
          game_name: { default: 'Page 0 Game' },
          game_icon: '',
          version: '1.0.0',
        },
      ],
    })
    await req0

    expect(controller.getState().gamesPageNo).toBe(1)
    expect(controller.getState().games[0]?.game_id).toBe('game-page-1')
  })

  it('cancels in-flight enterGame on leaveGame and destroys any orphaned handle', async () => {
    mockInitSDK.mockResolvedValue({})
    mockAuth.mockResolvedValue(undefined)
    const startDeferred = createDeferred<{
      iframe: HTMLIFrameElement
      destroy: () => void
    }>()
    mockStartGame.mockReturnValueOnce(startDeferred.promise)

    const controller = new QuickStartGameController({
      framework: 'React',
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'demo-app-id',
        appKey: 'demo-app-key',
        authMode: 'manual',
        userSignature: 'sig',
      },
    })

    const fakeContainer = {} as HTMLElement
    const launchPromise = controller.enterGame(fakeContainer, {
      gameId: 'game-a',
      gameName: 'Game A',
      gameIconUrl: 'https://example.com/a.png',
    })

    // Wait microtasks so startGame is invoked
    await vi.waitFor(() => expect(mockStartGame).toHaveBeenCalledTimes(1))

    controller.leaveGame()
    expect(controller.getState().sdkStatus).toBe('authenticated')

    const orphanDestroy = vi.fn()
    startDeferred.resolve({
      iframe: {} as HTMLIFrameElement,
      destroy: orphanDestroy,
    })

    await expect(launchPromise).rejects.toThrow('Game start cancelled')
    expect(orphanDestroy).toHaveBeenCalledTimes(1)
    expect(controller.getState().sdkStatus).toBe('authenticated')
    expect(controller.getState().activeGameId).toBeNull()
  })

  it('selects the production release before authentication and keeps it on recovery', async () => {
    mockInitSDK.mockResolvedValue({})
    mockAuth.mockResolvedValue(undefined)
    mockStartGame.mockResolvedValue({ destroy: mockDestroy })
    const gameId = '2099807476532957186'
    const controller = new QuickStartGameController({
      framework: 'React',
      initialGameId: gameId,
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'customer-app',
        appKey: 'test-key',
        authMode: 'manual',
        userSignature: 'user-signature',
      },
    })
    await controller.authenticate()
    const release = {
      environment: 'pro',
      appId: 'customer-app',
      gameId,
      terminal: 2,
      url: `https://op-assets.sudden.ltd/package/release/${gameId}/0/op-demo-web/index.html`,
      tokenHash: expect.stringMatching(/^[0-9a-f]{64}$/),
    }
    expect(mockInitSDK).toHaveBeenCalledWith(expect.objectContaining({ directGame: release }))
    const container = {} as HTMLElement
    await controller.enterGame(container, { gameId })
    expect(mockStartGame).toHaveBeenCalledWith(expect.objectContaining({
      gameId, terminal: 2, gameName: 'op-demo-web', gameIconUrl: '/assets/demo.svg',
    }))
    expect(mockAuth).toHaveBeenCalledWith({ userSignature: 'user-signature' })
    expect(mockInitSDK).toHaveBeenCalledTimes(1)
    await controller.recoverSession()
    await controller.enterGame(container, { gameId })
    expect(mockInitSDK).toHaveBeenLastCalledWith(expect.objectContaining({ directGame: release }))
    expect(mockInitSDK).toHaveBeenCalledTimes(2)
    expect(mockAuth).toHaveBeenCalledTimes(2)
    expect(mockGetGameList).not.toHaveBeenCalled()
    expect(mockGetGameSignature).not.toHaveBeenCalled()
  })

  it('reinitializes when switching direct releases, terminals or signature mode', async () => {
    mockInitSDK.mockResolvedValue({})
    mockAuth.mockResolvedValue(undefined)
    mockStartGame.mockResolvedValue({ destroy: mockDestroy })
    mockGetGameSignature.mockResolvedValue({ game_meta_str: '{}' })
    const controller = new QuickStartGameController({
      framework: 'Vue 3',
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'customer-app',
        appKey: 'test-key',
        authMode: 'manual',
        userSignature: 'user-signature',
      },
    })
    const container = {} as HTMLElement
    const gameId = '2099807476532957186'
    await controller.enterGame(container, { gameId })
    await controller.enterGame(container, { gameId })
    expect(mockInitSDK).toHaveBeenCalledTimes(1)
    expect(mockGetGameSignature).not.toHaveBeenCalled()
    await controller.enterGame(container, { gameId, terminal: 1 })
    expect(mockInitSDK.mock.lastCall?.[0].directGame).toBeUndefined()
    expect(mockGetGameSignature).toHaveBeenCalledWith({ gameId })
    await controller.enterGame(container, { gameId })
    expect(mockInitSDK.mock.lastCall?.[0].directGame.gameId).toBe(gameId)
    await controller.enterGame(container, { gameId: 'manual' })
    expect(mockInitSDK.mock.lastCall?.[0].directGame).toBeUndefined()
    expect(mockGetGameSignature).toHaveBeenLastCalledWith({ gameId: 'manual' })
    expect(mockUninitSDK).toHaveBeenCalledTimes(3)
    expect(mockAuth).toHaveBeenCalledTimes(4)
  })

  it('does not fall back to game signatures when direct initialization fails', async () => {
    mockInitSDK.mockRejectedValueOnce(new Error('Invalid direct game'))
    const controller = new QuickStartGameController({
      framework: 'Web',
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'customer-app',
        appKey: 'test-key',
        authMode: 'manual',
        userSignature: 'user-signature',
      },
    })
    await expect(controller.enterGame({} as HTMLElement, {
      gameId: '2099807476532957186',
    })).rejects.toThrow('Invalid direct game')
    expect(mockGetGameSignature).not.toHaveBeenCalled()
    expect(mockStartGame).not.toHaveBeenCalled()
  })

  it('runs init -> auth -> startGame once and destroys previous handle when switching games', async () => {
    mockInitSDK.mockResolvedValue({})
    mockAuth.mockResolvedValue(undefined)
    mockGetGameSignature.mockResolvedValue({
      secret_enc_type: 0,
      game_signature_hash: 'sig-hash',
      game_meta_str: JSON.stringify({
        game_id: 'game-1',
        game_name: { default: 'Demo Game' },
        game_icon: 'https://example.com/icon.png',
        web_packages: [
          { terminal: 2, url: 'https://game.example.com', token_hash: 'abc' },
        ],
      }),
    })
    mockStartGame.mockImplementation(async (params) => {
      params.onLoadProgress?.(0.5)
      params.onLoaded?.()
      return {
        iframe: {} as HTMLIFrameElement,
        destroy: mockDestroy,
      }
    })

    const controller = new QuickStartGameController({
      framework: 'React',
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'demo-app-id',
        appKey: 'demo-app-key',
        authMode: 'manual',
        userSignature: 'demo-signature',
      },
    })

    const fakeContainer = {} as HTMLElement
    await controller.enterGame(fakeContainer, { gameId: 'game-1' })

    expect(mockInitSDK).toHaveBeenCalledTimes(1)
    expect(mockAuth).toHaveBeenCalledTimes(1)
    expect(mockRegisterWrappedClient).toHaveBeenCalledTimes(1)
    expect(mockRegisterExtendedClient).toHaveBeenCalledWith(
      'app',
      expect.any(Object),
    )
    expect(controller.getState().sdkStatus).toBe('running')
    expect(controller.getState().loadPhase).toBe('loaded')

    await controller.enterGame(fakeContainer, {
      gameId: 'game-2',
      gameName: 'Second Game',
      gameIconUrl: 'https://example.com/2.png',
    })

    expect(mockDestroy).toHaveBeenCalledTimes(1)
    expect(mockInitSDK).toHaveBeenCalledTimes(1)
    expect(mockAuth).toHaveBeenCalledTimes(1)
    expect(controller.getState().activeGameId).toBe('game-2')
  })

  it('recovers from -20006 by disposing SDK before re-initializing and re-authenticating', async () => {
    mockInitSDK.mockResolvedValue({})
    mockAuth.mockResolvedValue(undefined)

    const controller = new QuickStartGameController({
      framework: 'Vue 3',
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'demo-app-id',
        appKey: 'demo-app-key',
        authMode: 'manual',
        userSignature: 'fresh-signature',
      },
    })

    await controller.recoverSession()

    expect(mockUninitSDK).toHaveBeenCalledTimes(1)
    expect(mockInitSDK).toHaveBeenCalledTimes(1)
    expect(mockAuth).toHaveBeenCalledWith({ userSignature: 'fresh-signature' })
    expect(controller.getState().sdkStatus).toBe('authenticated')
    expect(controller.getState().sessionNeedsReset).toBe(false)
  })

  it('deduplicates concurrent authenticate calls arriving while initSDK is in flight', async () => {
    const initDeferred = createDeferred<Record<string, never>>()
    const authDeferred = createDeferred<void>()
    mockInitSDK.mockReturnValueOnce(initDeferred.promise)
    mockAuth.mockReturnValueOnce(authDeferred.promise)

    const controller = new QuickStartGameController({
      framework: 'React',
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'demo-app-id',
        appKey: 'demo-app-key',
        authMode: 'manual',
        userSignature: 'sig-concurrent',
      },
    })

    const auth1 = controller.authenticate()
    const auth2 = controller.authenticate()
    initDeferred.resolve({})
    await vi.waitFor(() => expect(mockAuth).toHaveBeenCalledTimes(1))
    authDeferred.resolve(undefined)
    await Promise.all([auth1, auth2])

    expect(mockInitSDK).toHaveBeenCalledTimes(1)
    expect(mockAuth).toHaveBeenCalledTimes(1)
    expect(controller.getState().sdkStatus).toBe('authenticated')
  })

  it('resets loadPhase back to connected when a restarted game reports fresh load progress', async () => {
    mockInitSDK.mockResolvedValue({})
    mockAuth.mockResolvedValue(undefined)
    let onProgress: ((p: number) => void) | undefined
    let onLoaded: (() => void) | undefined
    mockStartGame.mockImplementation(async (params) => {
      onProgress = params.onLoadProgress
      onLoaded = params.onLoaded
      return { iframe: {} as HTMLIFrameElement, destroy: mockDestroy }
    })

    const controller = new QuickStartGameController({
      framework: 'React',
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'demo-app-id',
        appKey: 'demo-app-key',
        authMode: 'manual',
        userSignature: 'sig',
      },
    })

    await controller.enterGame({} as HTMLElement, {
      gameId: 'g-1',
      gameName: 'G1',
      gameIconUrl: 'https://example.com/1.png',
    })
    onLoaded?.()
    expect(controller.getState().loadPhase).toBe('loaded')

    // Simulated in-game self-restart emits fresh progress < 1
    onProgress?.(0.25)
    expect(controller.getState().loadPhase).toBe('connected')
    expect(controller.getState().loadProgress).toBe(0.25)
  })

  it('builds and parses standalone game.html launch URLs cleanly', () => {
    const url = buildGamePageUrl({
      gameId: ' 2130243306922180609 ',
      terminal: 2,
      zoneId: 'cn',
      query: 'source=lobby',
    })
    expect(url).toBe(
      './game.html?id=2130243306922180609&terminal=2&zoneId=cn&query=source%3Dlobby',
    )
    expect(parseGamePageParams(url.split('?')[1])).toEqual({
      gameId: '2130243306922180609',
      terminal: 2,
      zoneId: 'cn',
      query: 'source=lobby',
    })
  })

  it('validates missing credentials cleanly before launching a game', () => {
    expect(getMissingConfigReason(DEFAULT_QUICKSTART_CONFIG)).toContain('App ID')
    expect(
      getMissingConfigReason({
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'app',
        appKey: 'key',
        authMode: 'manual',
        userSignature: '',
      }),
    ).toContain('userSignature')
    expect(
      getMissingConfigReason({
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'app',
        appKey: 'key',
        authMode: 'endpoint',
        userSignatureUrl: '',
      }),
    ).toBeNull()

    const defaultEnvConfig = createConfigFromEnv({
      VITE_SUD_APP_ID: 'app',
      VITE_SUD_APP_KEY: 'key',
    })
    expect(defaultEnvConfig.authMode).toBe('endpoint')
    expect(defaultEnvConfig.userSignatureUrl).toBe(
      DEFAULT_DEMO_USER_SIGNATURE_URL,
    )
    expect(defaultEnvConfig.userProfileUrl).toBe(DEFAULT_DEMO_USER_PROFILE_URL)

    const manualEnvConfig = createConfigFromEnv({
      VITE_SUD_APP_ID: 'app',
      VITE_SUD_APP_KEY: 'key',
      VITE_SUD_USER_SIGNATURE: 'manual-sig',
    })
    expect(manualEnvConfig.authMode).toBe('manual')
    expect(manualEnvConfig.userSignature).toBe('manual-sig')
  })

  it('clears host configuration errors automatically when updateConfig is called', async () => {
    const controller = new QuickStartGameController({
      framework: 'React',
      initialConfig: { ...DEFAULT_QUICKSTART_CONFIG, appId: '', appKey: '' },
    })

    await expect(controller.initSDK()).rejects.toThrow(/App ID/i)
    expect(controller.getState().lastError?.origin).toBe('host')

    controller.updateConfig({ appId: 'my-app', appKey: 'my-key' })
    expect(controller.getState().lastError).toBeNull()
  })

  it('does not let empty sessionStorage overrides shadow non-empty env credentials', () => {
    const store = new Map<string, string>()
    const originalSessionStorage = globalThis.sessionStorage
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value)
        },
        removeItem: (key: string) => {
          store.delete(key)
        },
      },
    })

    try {
      // Simulate stale empty credential stored from an earlier unconfigured session
      store.set(
        'hello_sud_op_config_overrides_v1',
        JSON.stringify({ appId: '', appKey: '', query: 'source=custom' }),
      )

      const merged = createConfigFromEnv({
        VITE_SUD_APP_ID: 'env-app-id',
        VITE_SUD_APP_KEY: 'env-app-key',
      })
      expect(merged.appId).toBe('env-app-id')
      expect(merged.appKey).toBe('env-app-key')
      expect(merged.query).toBe('source=custom')

      const base = createBaseConfigFromEnv({
        VITE_SUD_APP_ID: 'env-app-id',
        VITE_SUD_APP_KEY: 'env-app-key',
      })
      saveSessionConfigDiff(base, { ...base, zoneId: 'sea' })
      expect(
        createConfigFromEnv({
          VITE_SUD_APP_ID: 'env-app-id',
          VITE_SUD_APP_KEY: 'env-app-key',
        }).zoneId,
      ).toBe('sea')

      clearSessionConfigOverrides()
      expect(
        createConfigFromEnv({
          VITE_SUD_APP_ID: 'env-app-id',
          VITE_SUD_APP_KEY: 'env-app-key',
        }).zoneId,
      ).toBe('')
    } finally {
      Object.defineProperty(globalThis, 'sessionStorage', {
        configurable: true,
        value: originalSessionStorage,
      })
    }
  })

  it('applies updated config query/zoneId and supports re-authentication when credentials change', async () => {
    mockInitSDK.mockResolvedValue({})
    mockAuth.mockResolvedValue(undefined)
    mockStartGame.mockResolvedValue({
      iframe: {} as HTMLIFrameElement,
      destroy: mockDestroy,
    })

    const controller = new QuickStartGameController({
      framework: 'React',
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'app-id',
        appKey: 'app-key',
        authMode: 'manual',
        userSignature: 'sig-user-a',
        zoneId: 'cn',
        query: 'source=initial',
      },
    })

    await controller.enterGame({} as HTMLElement, {
      gameId: 'g-1',
      gameName: 'Game 1',
      gameIconUrl: '/assets/demo.svg',
    })
    expect(mockAuth).toHaveBeenCalledWith({ userSignature: 'sig-user-a' })
    expect(mockStartGame).toHaveBeenLastCalledWith(
      expect.objectContaining({ zoneId: 'cn', query: 'source=initial' }),
    )

    controller.updateConfig({
      userSignature: 'sig-user-b',
      zoneId: 'sea',
      query: 'source=updated',
    })
    controller.leaveGame()
    await controller.authenticate()
    await controller.enterGame({} as HTMLElement, {
      gameId: 'g-1',
      gameName: 'Game 1',
      gameIconUrl: '/assets/demo.svg',
    })

    expect(mockAuth).toHaveBeenLastCalledWith({ userSignature: 'sig-user-b' })
    expect(mockStartGame).toHaveBeenLastCalledWith(
      expect.objectContaining({ zoneId: 'sea', query: 'source=updated' }),
    )
  })

  it('rejects in-flight initSDK, authenticate, and recoverSession when disposed without polluting lastError', async () => {
    const initDeferred = createDeferred<Record<string, never>>()
    const authDeferred = createDeferred<void>()
    mockInitSDK.mockReturnValueOnce(initDeferred.promise)

    const controller = new QuickStartGameController({
      framework: 'React',
      initialConfig: {
        ...DEFAULT_QUICKSTART_CONFIG,
        appId: 'demo-app-id',
        appKey: 'demo-app-key',
        authMode: 'manual',
        userSignature: 'sig-1',
      },
    })

    const recoverPromise = controller.recoverSession()
    controller.disposeSDK()
    initDeferred.resolve({})

    await expect(recoverPromise).rejects.toThrow('SDK disposed')
    expect(mockAuth).not.toHaveBeenCalled()
    expect(controller.getState().lastError).toBeNull()
    expect(controller.getState().sdkStatus).toBe('idle')

    mockInitSDK.mockResolvedValueOnce({})
    mockAuth.mockReturnValueOnce(authDeferred.promise)
    const authPromise = controller.authenticate()
    await vi.waitFor(() => expect(mockAuth).toHaveBeenCalledTimes(1))
    controller.disposeSDK()
    authDeferred.resolve(undefined)

    await expect(authPromise).rejects.toThrow('SDK disposed')
    expect(controller.getState().lastError).toBeNull()
    expect(controller.getState().sdkStatus).toBe('idle')
  })

  it('opens cross-origin http(s) downloads in a new tab while downloading blob/data URLs directly', () => {
    const originalWindow = globalThis.window
    const originalDocument = globalThis.document
    const createdLinks: Array<{
      href: string
      download: string
      rel: string
      target: string
      clicked: boolean
    }> = []

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { location: { origin: 'https://host.example.com' } },
    })
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        createElement: () => {
          const link = {
            href: '',
            download: '',
            rel: '',
            target: '',
            clicked: false,
            click() {
              this.clicked = true
            },
          }
          createdLinks.push(link)
          return link
        },
      },
    })

    try {
      const { client } = createManagedImageWrapperClient()
      client.saveImageToPhotosAlbum?.({
        gameId: 'g-1',
        payload: { filePath: 'https://cdn.other.example/img.png' },
      })
      client.saveImageToPhotosAlbum?.({
        gameId: 'g-1',
        payload: { filePath: 'https://host.example.com/local.png' },
      })
      client.saveImageToPhotosAlbum?.({
        gameId: 'g-1',
        payload: { filePath: 'blob:https://host.example.com/1234' },
      })

      expect(createdLinks).toHaveLength(3)
      expect(createdLinks[0]).toMatchObject({
        target: '_blank',
        rel: 'noopener noreferrer',
        clicked: true,
      })
      expect(createdLinks[1].target).toBe('')
      expect(createdLinks[2].target).toBe('')
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      })
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originalDocument,
      })
    }
  })
})
