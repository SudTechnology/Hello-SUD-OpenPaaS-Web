import {
  enableLog,
  type GameHandle,
  type GameListItem,
  type GameMeta,
  type GetGameSignatureResponseData,
  getLogs,
  type SDKLogEntry,
  SUDOP,
  setLog,
  type WebGameTerminal,
} from '@sudtech/op-sdk'
import { resolveUserSignature } from './auth-provider'
import {
  inspectWebPackages,
  parseGameMeta,
  type QuickStartConfig,
  resolveLocalizedGameName,
  type WebPackageAvailability,
} from './config'
import { type FormattedSDKError, formatSDKError } from './error-format'
import { createQuickStartExtendedClient } from './extended-client'
import { getLocale, translate } from './i18n'
import { findDirectGame } from './web-games'
import { createManagedQuickStartWrappedClient } from './wrapped-client'

export type SDKLifecycleStatus =
  | 'idle'
  | 'initializing'
  | 'initialized'
  | 'authenticating'
  | 'authenticated'
  | 'starting'
  | 'running'

export type GameLoadPhase =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'loaded'
  | 'failed'

export interface ControllerEvent {
  id: number
  time: string
  level: 'info' | 'warn' | 'error'
  source: string
  message: string
}

export interface SignatureInspection {
  gameId: string
  raw: GetGameSignatureResponseData
  meta: GameMeta | null
  packages: WebPackageAvailability
}

export interface QuickStartState {
  sdkStatus: SDKLifecycleStatus
  sessionNeedsReset: boolean
  activeGameId: string | null
  activeGameName: string
  activeTerminal: WebGameTerminal | null
  loadPhase: GameLoadPhase
  loadProgress: number
  games: GameListItem[]
  gamesTotal: number
  gamesPageNo: number
  gamesPageSize: number
  loadingGames: boolean
  signatureResult: SignatureInspection | null
  loadingSignature: boolean
  lastError: FormattedSDKError | null
  consoleLogEnabled: boolean
  sdkLogs: string[]
  events: ControllerEvent[]
}

export interface LaunchGameOverrides {
  gameId?: string
  gameName?: string
  gameIconUrl?: string
  terminal?: WebGameTerminal
  zoneId?: string
  query?: string
}

export interface QuickStartControllerOptions {
  framework: 'React' | 'Vue 3' | 'Web'
  initialConfig: QuickStartConfig
  /** Game page target, selected before the first authenticate() initializes the SDK. */
  initialGameId?: string
}

type StateListener = (state: QuickStartState) => void

const MAX_EVENTS = 80

/**
 * Framework-agnostic host integration controller.
 * Web counterpart of Android's `QuickStartGameViewModel` + `SUDOPAuthentication`.
 *
 * The constructor is pure (no global SDK side effects) so it is safe to instantiate
 * lazily in React StrictMode. Call `mount()` in an effect / mounted lifecycle hook
 * and `unmount()` during cleanup to detach the global SDK logger and release resources.
 */
export class QuickStartGameController {
  private readonly framework: 'React' | 'Vue 3' | 'Web'
  private readonly listeners = new Set<StateListener>()
  private config: QuickStartConfig
  private directGame: ReturnType<typeof findDirectGame>
  private currentGame: GameHandle | null = null
  private disposeWrappedClient: (() => void) | null = null
  private pendingInit: Promise<void> | null = null
  private pendingAuth: Promise<void> | null = null
  private sessionGeneration = 0
  private enterSeq = 0
  private gameListSeq = 0
  private signatureSeq = 0
  private eventSeq = 0
  private mounted = false
  private state: QuickStartState

  constructor(options: QuickStartControllerOptions) {
    this.framework = options.framework
    this.config = { ...options.initialConfig }
    this.directGame = findDirectGame(
      options.initialGameId?.trim() ?? '',
      this.config.terminal,
    )
    this.state = {
      sdkStatus: 'idle',
      sessionNeedsReset: false,
      activeGameId: null,
      activeGameName: '',
      activeTerminal: null,
      loadPhase: 'idle',
      loadProgress: 0,
      games: [],
      gamesTotal: 0,
      gamesPageNo: 0,
      gamesPageSize: 12,
      loadingGames: false,
      signatureResult: null,
      loadingSignature: false,
      lastError: null,
      consoleLogEnabled: true,
      sdkLogs: [],
      events: [],
    }
  }

  /** Attach global SDK log bridge. Safe to call repeatedly across StrictMode remounts. */
  mount(): void {
    if (this.mounted) return
    this.mounted = true
    enableLog(this.state.consoleLogEnabled)
    setLog((entry: SDKLogEntry) => {
      if (!this.mounted) return
      if (entry.level === 'error' || entry.level === 'warn') {
        this.pushEvent(entry.level, entry.tag, entry.message)
      }
    })
  }

  /** Detach global SDK log bridge and dispose any active SDK/game session. */
  unmount(): void {
    if (!this.mounted) return
    this.mounted = false
    setLog(null)
    this.disposeSDK({ silentIfIdle: true })
  }

  getState(): QuickStartState {
    return this.state
  }

  getConfig(): QuickStartConfig {
    return this.config
  }

  updateConfig(patch: Partial<QuickStartConfig>): void {
    this.config = { ...this.config, ...patch }
    if (this.state.lastError?.origin === 'host') {
      this.patchState({ lastError: null })
    }
  }

  clearError(): void {
    if (this.state.lastError) {
      this.patchState({ lastError: null })
    }
  }

  /**
   * Always read `currentGame.iframe` dynamically instead of caching the DOM node,
   * because `@sudtech/op-sdk` keeps the same GameHandle across game restarts
   * while replacing the underlying iframe element.
   */
  getCurrentIframe(): HTMLIFrameElement | null {
    return this.currentGame?.iframe ?? null
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  setConsoleLogEnabled(enabled: boolean): void {
    enableLog(enabled)
    this.patchState({ consoleLogEnabled: enabled })
    this.pushEvent('info', 'SDK', `控制台日志输出已${enabled ? '开启' : '关闭'}`)
  }

  async refreshSdkLogs(): Promise<string[]> {
    const logs = await getLogs()
    this.patchState({ sdkLogs: logs })
    return logs
  }

  reportNotice(level: ControllerEvent['level'], source: string, message: string): void {
    this.pushEvent(level, source, message)
  }

  clearEvents(): void {
    this.patchState({ events: [] })
  }

  async initSDK(configOverride?: Partial<QuickStartConfig>): Promise<void> {
    if (configOverride) this.updateConfig(configOverride)
    if (this.pendingInit) {
      return this.pendingInit
    }
    if (this.state.sdkStatus !== 'idle') {
      this.pushEvent('info', 'SDK', 'SDK 已初始化，复用现有实例')
      return
    }

    const appId = this.config.appId.trim()
    const appKey = this.config.appKey.trim()
    if (!appId || !appKey) {
      const formatted = this.recordError(
        new Error(translate(getLocale(), 'errMissingAppCredentials')),
      )
      throw new Error(formatted.message)
    }

    const generation = this.sessionGeneration
    this.patchState({
      sdkStatus: 'initializing',
      lastError: null,
      sessionNeedsReset: false,
    })
    this.pushEvent('info', 'SDK', `initSDK(appId=${appId})`)

    let task!: Promise<void>
    task = (async () => {
      try {
        const game = this.directGame
        await SUDOP.initSDK({
          appId,
          appKey,
          directGame: game && {
            environment: 'pro',
            appId,
            gameId: game.game_id,
            terminal: game.terminal,
            url: game.url,
            tokenHash: game.tokenHash,
          },
        })
        if (generation !== this.sessionGeneration) {
          throw new Error('SDK disposed during initialization')
        }
        this.registerHostCapabilities()
        this.patchState({ sdkStatus: 'initialized' })
        this.pushEvent(
          'info',
          'SDK',
          'initSDK 成功，已注册 WrappedClient 与 ExtendedClient(app)',
        )
      } catch (error) {
        if (generation === this.sessionGeneration) {
          this.patchState({ sdkStatus: 'idle' })
          this.recordError(error)
        }
        throw error
      } finally {
        if (this.pendingInit === task) {
          this.pendingInit = null
        }
      }
    })()

    this.pendingInit = task
    return task
  }

  async authenticate(
    configOverride?: Partial<QuickStartConfig>,
  ): Promise<void> {
    // External authenticate invalidates any in-flight enterGame flow.
    this.enterSeq += 1
    return this.runAuthenticate(configOverride)
  }

  /**
   * Fetch paginated game list. Available immediately after `initSDK`, even before `auth`.
   */
  async fetchGameList(
    pageNo = this.state.gamesPageNo,
    pageSize = this.state.gamesPageSize,
  ): Promise<GameListItem[]> {
    await this.ensureInitialized()

    const generation = this.sessionGeneration
    const seq = ++this.gameListSeq
    this.patchState({ loadingGames: true, lastError: null })
    this.pushEvent(
      'info',
      'GameList',
      `getGameList(page_no=${pageNo}, page_size=${pageSize})`,
    )

    try {
      const page = await SUDOP.getGameList({
        page_no: pageNo,
        page_size: pageSize,
      })
      if (seq !== this.gameListSeq || generation !== this.sessionGeneration) {
        return page.records
      }
      this.patchState({
        games: page.records,
        gamesTotal: page.total,
        gamesPageNo: page.page_no,
        gamesPageSize: page.page_size,
        loadingGames: false,
      })
      this.pushEvent(
        'info',
        'GameList',
        `已获取第 ${page.page_no + 1} 页，共 ${page.records.length} / ${page.total} 款游戏`,
      )
      return page.records
    } catch (error) {
      if (seq === this.gameListSeq && generation === this.sessionGeneration) {
        this.patchState({ loadingGames: false })
        this.recordError(error)
      }
      throw error
    }
  }

  /**
   * Inspect game signature & check whether Desktop (1) / Mobile (2) web packages exist.
   */
  async inspectGameSignature(gameId: string): Promise<SignatureInspection> {
    const trimmedGameId = gameId.trim()
    if (!trimmedGameId) {
      const formatted = this.recordError(
        new Error(translate(getLocale(), 'errEnterSignatureGameId')),
      )
      throw new Error(formatted.message)
    }

    await this.ensureAuthenticated()

    const generation = this.sessionGeneration
    const seq = ++this.signatureSeq
    this.patchState({ loadingSignature: true, lastError: null })
    this.pushEvent(
      'info',
      'Signature',
      `getGameSignature(gameId=${trimmedGameId})`,
    )

    try {
      const raw = await SUDOP.getGameSignature({ gameId: trimmedGameId })
      const meta = parseGameMeta(raw.game_meta_str)
      const packages = inspectWebPackages(meta)
      const result: SignatureInspection = {
        gameId: trimmedGameId,
        raw,
        meta,
        packages,
      }
      if (seq !== this.signatureSeq || generation !== this.sessionGeneration) {
        return result
      }
      this.patchState({ signatureResult: result, loadingSignature: false })
      this.pushEvent(
        'info',
        'Signature',
        `签名获取成功：Desktop=${packages.hasDesktop ? '有' : '无'}，Mobile=${packages.hasMobile ? '有' : '无'}`,
      )
      return result
    } catch (error) {
      if (seq === this.signatureSeq && generation === this.sessionGeneration) {
        this.patchState({ loadingSignature: false })
        this.recordError(error)
      }
      throw error
    }
  }

  /**
   * End-to-end QuickStart entry matching `web-quick-start.html`:
   * initSDK (once) -> auth (once) -> registerWrappedClient -> startGame.
   * A direct release is bound to the SDK session. Changing that binding requires a new session.
   */
  async enterGame(
    container: HTMLElement,
    overrides: LaunchGameOverrides = {},
  ): Promise<GameHandle> {
    const gameId = (overrides.gameId ?? '').trim()
    if (!gameId) {
      const formatted = this.recordError(
        new Error(translate(getLocale(), 'errEnterGameId')),
      )
      throw new Error(formatted.message)
    }

    const terminal = overrides.terminal ?? this.config.terminal
    const directGame = findDirectGame(gameId, terminal)
    if (directGame !== this.directGame) {
      if (this.state.sdkStatus !== 'idle' || this.pendingInit || this.pendingAuth) {
        this.resetSdkSessionWithoutCancellingEnter()
      }
      this.directGame = directGame
    }

    const enterId = ++this.enterSeq
    const isCancelled = () => enterId !== this.enterSeq

    if (this.state.sessionNeedsReset) {
      await this.runRecoverSession()
      if (isCancelled()) {
        throw new Error('Game start cancelled')
      }
    } else {
      await this.ensureInitialized()
      if (isCancelled()) {
        throw new Error('Game start cancelled')
      }
    }

    if (this.currentGame || this.state.sdkStatus === 'running') {
      this.cleanupActiveGame(false)
    }

    await this.ensureAuthenticated()
    if (isCancelled()) {
      throw new Error('Game start cancelled')
    }

    const generation = this.sessionGeneration
    const isStale = () =>
      enterId !== this.enterSeq || generation !== this.sessionGeneration

    let gameName = overrides.gameName?.trim() || directGame?.game_name || ''
    let gameIconUrl = overrides.gameIconUrl?.trim() || directGame?.game_icon || ''

    // Optional pre-fetch for loading overlay metadata; SDK caches signature per user session.
    if (!directGame && (!gameName || !gameIconUrl)) {
      try {
        const raw = await SUDOP.getGameSignature({ gameId })
        if (isStale()) {
          throw new Error('Game start cancelled')
        }
        const meta = parseGameMeta(raw.game_meta_str)
        if (!gameName && meta) {
          gameName = resolveLocalizedGameName(meta.game_name)
        }
        if (!gameIconUrl && typeof meta?.game_icon === 'string') {
          gameIconUrl = meta.game_icon
        }
      } catch (error) {
        if (isStale()) {
          throw error
        }
        // Proceed to startGame so SDK surfaces its canonical error.
      }
    }

    if (isStale()) {
      throw new Error('Game start cancelled')
    }

    this.patchState({
      sdkStatus: 'starting',
      activeGameId: gameId,
      activeGameName: gameName || gameId,
      activeTerminal: terminal,
      loadPhase: 'connecting',
      loadProgress: 0,
      lastError: null,
    })
    this.pushEvent(
      'info',
      'Game',
      `startGame(gameId=${gameId}, terminal=${terminal})`,
    )

    try {
      const handle = await SUDOP.startGame({
        container,
        gameId,
        terminal,
        zoneId: (overrides.zoneId ?? this.config.zoneId).trim() || undefined,
        query: (overrides.query ?? this.config.query).trim() || undefined,
        appVersion: this.config.appVersion.trim() || undefined,
        gameIconUrl: gameIconUrl || undefined,
        gameName: gameName || undefined,
        loadingTipText:
          this.config.loadingTipText === '正在进入游戏…'
            ? translate(getLocale(), 'loadingTipDefault')
            : this.config.loadingTipText.trim() || undefined,
        readyTimeoutMs: this.config.readyTimeoutMs,
        onLoadProgress: (progress) => {
          if (isStale()) return
          const clamped = Math.max(0, Math.min(1, progress))
          const isRestarting =
            clamped < 1 &&
            (this.state.loadPhase === 'loaded' ||
              this.state.loadPhase === 'failed')
          this.patchState({
            loadProgress: clamped,
            ...(isRestarting ? { loadPhase: 'connected' as const } : {}),
          })
        },
        onLoaded: () => {
          if (isStale()) return
          this.patchState({ loadPhase: 'loaded', loadProgress: 1 })
          this.pushEvent('info', 'Game', `onLoaded: 游戏 ${gameId} 加载完成`)
        },
        onLoadFailed: (error) => {
          if (isStale()) return
          this.recordError(error)
          this.patchState({ loadPhase: 'failed' })
        },
      })

      // If leaveGame / disposeSDK / another enterGame happened while startGame was in flight,
      // destroy the orphaned handle immediately and avoid mutating the newer state.
      if (isStale()) {
        handle.destroy()
        throw new Error('Game start cancelled')
      }

      this.currentGame = handle
      this.patchState({
        sdkStatus: 'running',
        loadPhase:
          this.state.loadPhase === 'loaded' || this.state.loadPhase === 'failed'
            ? this.state.loadPhase
            : 'connected',
      })
      this.pushEvent('info', 'Game', '游戏连接建立成功（iframe 已挂载）')
      return handle
    } catch (error) {
      if (isStale()) {
        throw error
      }
      this.currentGame = null
      const formatted = this.recordError(error)
      this.patchState({
        sdkStatus: formatted.needsSessionReset
          ? 'initialized'
          : this.state.sdkStatus === 'starting'
            ? 'authenticated'
            : this.state.sdkStatus,
        activeGameId: null,
        activeGameName: '',
        activeTerminal: null,
        loadPhase: 'failed',
      })
      throw error
    }
  }

  /**
   * Exit the current game (or cancel an in-flight launch) while keeping the SDK session alive.
   */
  leaveGame(): void {
    this.enterSeq += 1
    this.cleanupActiveGame(true)
  }

  /**
   * Recovery flow required by `@sudtech/op-sdk` when `-20006 / TOKEN_REFRESH_FAILED` occurs:
   * disposeSDK() -> initSDK() -> auth() -> re-register WrappedClient & ExtendedClient.
   */
  async recoverSession(
    configOverride?: Partial<QuickStartConfig>,
  ): Promise<void> {
    this.enterSeq += 1
    await this.runRecoverSession(configOverride)
  }

  /**
   * Destroy any active game and release the entire SDK instance.
   */
  disposeSDK(options: { silentIfIdle?: boolean } = {}): void {
    const wasIdle =
      this.state.sdkStatus === 'idle' &&
      !this.currentGame &&
      !this.pendingInit &&
      !this.pendingAuth

    this.sessionGeneration += 1
    this.enterSeq += 1
    this.gameListSeq += 1
    this.signatureSeq += 1
    this.pendingInit = null
    this.pendingAuth = null

    this.disposeWrappedClient?.()
    this.disposeWrappedClient = null

    if (this.currentGame) {
      this.currentGame.destroy()
      this.currentGame = null
    }

    if (wasIdle && options.silentIfIdle) {
      return
    }

    SUDOP.uninitSDK()
    this.patchState({
      sdkStatus: 'idle',
      sessionNeedsReset: false,
      activeGameId: null,
      activeGameName: '',
      activeTerminal: null,
      loadPhase: 'idle',
      loadProgress: 0,
      loadingGames: false,
      loadingSignature: false,
      signatureResult: null,
      lastError: null,
    })
    this.pushEvent('info', 'SDK', '已调用 SUDOP.uninitSDK() 销毁 SDK 实例')
  }

  private async ensureInitialized(): Promise<void> {
    if (this.pendingInit) {
      await this.pendingInit
      return
    }
    if (this.state.sdkStatus === 'idle') {
      await this.initSDK()
    }
  }

  private async ensureAuthenticated(): Promise<void> {
    await this.ensureInitialized()
    if (this.pendingAuth) {
      await this.pendingAuth
      return
    }
    if (
      this.state.sdkStatus !== 'authenticated' &&
      this.state.sdkStatus !== 'running'
    ) {
      await this.runAuthenticate()
    }
  }

  private async runAuthenticate(
    configOverride?: Partial<QuickStartConfig>,
  ): Promise<void> {
    if (configOverride) this.updateConfig(configOverride)
    if (this.pendingAuth) {
      return this.pendingAuth
    }

    const genBeforeInit = this.sessionGeneration
    await this.ensureInitialized()
    if (genBeforeInit !== this.sessionGeneration) {
      throw new Error('SDK disposed before authentication')
    }
    if (this.pendingAuth) {
      return this.pendingAuth
    }

    if (this.currentGame || this.state.sdkStatus === 'running') {
      this.cleanupActiveGame(true)
    }

    const generation = this.sessionGeneration
    const previousStatus = this.state.sdkStatus
    this.patchState({ sdkStatus: 'authenticating', lastError: null })
    this.pushEvent('info', 'Auth', '正在获取 userSignature 并执行 SUDOP.auth()')

    let task!: Promise<void>
    task = (async () => {
      try {
        const userSignature = await resolveUserSignature(this.config)
        if (generation !== this.sessionGeneration) {
          throw new Error('SDK disposed during authentication')
        }
        await SUDOP.auth({ userSignature })
        if (generation !== this.sessionGeneration) {
          throw new Error('SDK disposed during authentication')
        }
        this.patchState({
          sdkStatus: 'authenticated',
          sessionNeedsReset: false,
        })
        this.pushEvent(
          'info',
          'Auth',
          `用户鉴权成功（${this.config.authMode === 'endpoint' ? `userId=${this.config.userId}` : 'manual-signature'}）`,
        )
      } catch (error) {
        if (generation === this.sessionGeneration) {
          const formatted = this.recordError(error)
          this.patchState({
            sdkStatus: formatted.needsSessionReset
              ? 'initialized'
              : previousStatus === 'authenticated'
                ? 'authenticated'
                : 'initialized',
          })
        }
        throw error
      } finally {
        if (this.pendingAuth === task) {
          this.pendingAuth = null
        }
      }
    })()

    this.pendingAuth = task
    return task
  }

  private async runRecoverSession(
    configOverride?: Partial<QuickStartConfig>,
  ): Promise<void> {
    if (configOverride) this.updateConfig(configOverride)
    this.pushEvent(
      'warn',
      'Recovery',
      '检测到会话失效，执行 disposeSDK -> 重新初始化与鉴权',
    )
    this.resetSdkSessionWithoutCancellingEnter()
    const generation = this.sessionGeneration
    await this.initSDK()
    if (generation !== this.sessionGeneration) {
      throw new Error('SDK disposed during session recovery')
    }
    await this.runAuthenticate()
  }

  private resetSdkSessionWithoutCancellingEnter(): void {
    this.sessionGeneration += 1
    this.gameListSeq += 1
    this.signatureSeq += 1
    this.pendingInit = null
    this.pendingAuth = null
    this.disposeWrappedClient?.()
    this.disposeWrappedClient = null
    if (this.currentGame) {
      this.currentGame.destroy()
      this.currentGame = null
    }
    SUDOP.uninitSDK()
    this.patchState({
      sdkStatus: 'idle',
      sessionNeedsReset: false,
      activeGameId: null,
      activeGameName: '',
      activeTerminal: null,
      loadPhase: 'idle',
      loadProgress: 0,
      loadingGames: false,
      loadingSignature: false,
      signatureResult: null,
      lastError: null,
    })
  }

  private cleanupActiveGame(logEvent: boolean): void {
    this.disposeWrappedClient?.()
    if (this.currentGame) {
      this.currentGame.destroy()
      this.currentGame = null
      if (logEvent) {
        this.pushEvent('info', 'Game', '已调用 GameHandle.destroy() 退出当前游戏')
      }
    } else if (logEvent && this.state.sdkStatus === 'starting') {
      this.pushEvent('info', 'Game', '已取消正在进行的游戏启动')
    }
    this.patchState({
      sdkStatus:
        this.state.sdkStatus === 'running' || this.state.sdkStatus === 'starting'
          ? 'authenticated'
          : this.state.sdkStatus,
      activeGameId: null,
      activeGameName: '',
      activeTerminal: null,
      loadPhase: 'idle',
      loadProgress: 0,
    })
  }

  private registerHostCapabilities(): void {
    this.disposeWrappedClient?.()
    const managedWrapped = createManagedQuickStartWrappedClient({
      getConfig: () => this.config,
      onEvent: (source, message) => this.pushEvent('info', source, message),
    })
    this.disposeWrappedClient = managedWrapped.dispose
    SUDOP.registerWrappedClient(managedWrapped.client)
    SUDOP.registerExtendedClient(
      'app',
      createQuickStartExtendedClient({
        framework: this.framework,
        getConfig: () => this.config,
        onEvent: (source, message) => this.pushEvent('info', source, message),
      }),
    )
  }

  private recordError(error: unknown): FormattedSDKError {
    const formatted = formatSDKError(error)
    this.patchState({
      lastError: formatted,
      sessionNeedsReset:
        this.state.sessionNeedsReset || formatted.needsSessionReset,
    })
    this.pushEvent(
      'error',
      formatted.origin,
      `${formatted.code !== undefined ? `[${formatted.code}] ` : ''}${formatted.kind}: ${formatted.message}`,
    )
    return formatted
  }

  private pushEvent(
    level: ControllerEvent['level'],
    source: string,
    message: string,
  ): void {
    const now = new Date()
    const time = now.toTimeString().slice(0, 8)
    const nextEvent: ControllerEvent = {
      id: ++this.eventSeq,
      time,
      level,
      source,
      message,
    }
    const events = [nextEvent, ...this.state.events].slice(0, MAX_EVENTS)
    this.patchState({ events })
  }

  private patchState(patch: Partial<QuickStartState>): void {
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) {
      listener(this.state)
    }
  }
}
