export type Locale = 'zh-CN' | 'en-US'

export const SUPPORTED_LOCALES: readonly Locale[] = ['zh-CN', 'en-US']

const LOCALE_STORAGE_KEY = 'hello_sud_op_locale_v1'

export interface MessageCatalog {
  // Document titles
  homeTitle: string
  gamePageTitle: string
  // Header & navigation
  settings: string
  backToList: string
  backToListAria: string
  backToHome: string
  languageAria: string
  // Home quick-launch bar & catalog
  gameIdPlaceholder: string
  gameIdAria: string
  terminalAria: string
  enterGame: string
  gameListTitle: string
  gameListMeta: string
  emptyGamesTitle: string
  emptyGamesHint: string
  modeDirect: string
  modeSignature: string
  unnamedGame: string
  // Settings modal
  settingsModalAria: string
  settingsTitle: string
  packageNameLabel: string
  settingsIntro: string
  appIdLabel: string
  appKeyLabel: string
  authSourceLabel: string
  authModeEndpoint: string
  authModeManual: string
  userSignatureLabel: string
  userSignaturePlaceholder: string
  signatureUrlLabel: string
  profileUrlLabel: string
  userIdLabel: string
  queryLabel: string
  zoneIdLabel: string
  resetSdk: string
  restoreDefaults: string
  close: string
  save: string
  // Game page status & overlays
  gameStageAria: string
  unspecifiedGame: string
  missingGameIdTitle: string
  missingGameIdHint: string
  missingConfigTitle: string
  configureAppAndSign: string
  loadingInitSdk: string
  loadingAuth: string
  loadingStartGame: string
  loadingTipDefault: string
  rebuildSession: string
  retry: string
  checkSettings: string
  gameIdleTitle: string
  gameIdleHint: string
  startGame: string
  // Confirm exit modal
  confirmExitAria: string
  confirmExitTitle: string
  confirmExitHint: string
  cancel: string
  confirmExit: string
  // Validation & host errors
  errMissingAppCredentials: string
  errMissingManualSignature: string
  errEnterGameId: string
  errEnterSignatureGameId: string
  errInvalidUrl: string
  errUnsupportedProtocol: string
  errMissingEndpoint: string
  errFetchSignatureHttp: string
  errInvalidSignatureField: string
  errFetchProfileHttp: string
  errInvalidProfileField: string
  // Image preview overlay
  previewAria: string
  previewAlt: string
  previewPrev: string
  previewNext: string
}

const MESSAGES: Record<Locale, MessageCatalog> = {
  'zh-CN': {
    homeTitle: 'Hello SUD OpenPaaS · {framework} Demo',
    gamePageTitle: '{gameName} | OpenPaaS QuickStart',
    settings: '配置',
    backToList: '← 返回列表',
    backToListAria: '返回游戏列表',
    backToHome: '返回首页',
    languageAria: '切换语言',
    gameIdPlaceholder: '输入 Game ID 在新页面进入游戏',
    gameIdAria: 'Game ID',
    terminalAria: '目标终端',
    enterGame: '进入游戏',
    gameListTitle: '游戏列表',
    gameListMeta: '当前终端：{terminal} · 共 {count} 款',
    emptyGamesTitle: '暂无已配置的 Web 游戏',
    emptyGamesHint:
      '可在 packages/quickstart-core/src/data/web-games.json 中添加游戏，或在上方直接输入 Game ID 启动。',
    modeDirect: '直接加载',
    modeSignature: '通过游戏签名加载',
    unnamedGame: '未命名游戏',
    settingsModalAria: 'SDK 接入配置',
    settingsTitle: '接入配置',
    packageNameLabel: '包名: {hostname}',
    settingsIntro:
      '可在 .env.local 预设参数，或在此临时填写联调。Web 包名需在控制台配置为当前域名。',
    appIdLabel: 'App ID',
    appKeyLabel: 'App Key',
    authSourceLabel: '用户签名来源 (userSignature)',
    authModeEndpoint: '宿主后端接口',
    authModeManual: '手动粘贴',
    userSignatureLabel: 'userSignature',
    userSignaturePlaceholder: '粘贴宿主服务端签发的 userSignature',
    signatureUrlLabel: '签名接口 URL（留空默认官方演示后端）',
    profileUrlLabel: '敏感资料接口 URL（留空默认官方演示后端）',
    userIdLabel: 'User ID',
    queryLabel: '业务参数 query（可选）',
    zoneIdLabel: '服务区域 zoneId（可选）',
    resetSdk: '重置 SDK',
    restoreDefaults: '恢复默认',
    close: '关闭',
    save: '保存',
    gameStageAria: '游戏画面',
    unspecifiedGame: '未指定游戏',
    missingGameIdTitle: '未指定游戏 ID',
    missingGameIdHint: '请从首页选择游戏进入，或在 URL 中传入 ?id=GAME_ID。',
    missingConfigTitle: '缺少 SDK 接入配置',
    configureAppAndSign: '配置 App ID 与签名',
    loadingInitSdk: '正在初始化 SDK…',
    loadingAuth: '正在验证用户身份…',
    loadingStartGame: '正在启动游戏…',
    loadingTipDefault: '正在进入游戏…',
    rebuildSession: '重建会话',
    retry: '重试',
    checkSettings: '检查配置',
    gameIdleTitle: '游戏未启动',
    gameIdleHint: 'SDK 当前处于未初始化状态，可重新启动游戏或修改接入配置。',
    startGame: '启动游戏',
    confirmExitAria: '确认退出游戏',
    confirmExitTitle: '确定要退出游戏吗？',
    confirmExitHint: '退出后将销毁当前游戏并关闭或返回列表页。',
    cancel: '取消',
    confirmExit: '确认退出',
    errMissingAppCredentials: '请先填写 OpenPaaS 平台分配的 App ID 和 App Key。',
    errMissingManualSignature:
      '当前为手动签名模式，请先填写 userSignature，或切换为「宿主后端接口」。',
    errEnterGameId: '请输入或选择要启动的 gameId。',
    errEnterSignatureGameId: '请输入要查询签名的 gameId。',
    errInvalidUrl: '{field} 不是合法的 URL。',
    errUnsupportedProtocol: '{field} 仅支持 http 或 https 协议。',
    errMissingEndpoint: '请先配置 {field}。',
    errFetchSignatureHttp: '获取 userSignature 失败（HTTP {status}）',
    errInvalidSignatureField: '后端接口未返回有效的 user_signature 字段',
    errFetchProfileHttp: '获取用户敏感信息失败（HTTP {status}）',
    errInvalidProfileField: '后端接口未返回有效的 user_profile_data',
    previewAria: '图片预览',
    previewAlt: '游戏图片预览',
    previewPrev: '上一张',
    previewNext: '下一张',
  },
  'en-US': {
    homeTitle: 'Hello SUD OpenPaaS · {framework} Demo',
    gamePageTitle: '{gameName} | OpenPaaS QuickStart',
    settings: 'Settings',
    backToList: '← Games',
    backToListAria: 'Back to game list',
    backToHome: 'Back to Home',
    languageAria: 'Switch language',
    gameIdPlaceholder: 'Enter Game ID to launch in a new tab',
    gameIdAria: 'Game ID',
    terminalAria: 'Target terminal',
    enterGame: 'Launch',
    gameListTitle: 'Games',
    gameListMeta: 'Terminal: {terminal} · {count} available',
    emptyGamesTitle: 'No Web games configured',
    emptyGamesHint:
      'Add entries in packages/quickstart-core/src/data/web-games.json or enter a Game ID above to launch.',
    modeDirect: 'Direct launch',
    modeSignature: 'Signature launch',
    unnamedGame: 'Untitled Game',
    settingsModalAria: 'SDK Integration Settings',
    settingsTitle: 'Settings',
    packageNameLabel: 'Package: {hostname}',
    settingsIntro:
      'Preset values in .env.local or configure here temporarily. Configure the Web Package Name in the console to match this hostname.',
    appIdLabel: 'App ID',
    appKeyLabel: 'App Key',
    authSourceLabel: 'User Signature Source (userSignature)',
    authModeEndpoint: 'Host Backend',
    authModeManual: 'Manual Paste',
    userSignatureLabel: 'userSignature',
    userSignaturePlaceholder: 'Paste userSignature issued by your backend',
    signatureUrlLabel: 'Signature API URL (blank = official demo backend)',
    profileUrlLabel: 'User Profile API URL (blank = official demo backend)',
    userIdLabel: 'User ID',
    queryLabel: 'Launch query (optional)',
    zoneIdLabel: 'Service zoneId (optional)',
    resetSdk: 'Reset SDK',
    restoreDefaults: 'Restore Defaults',
    close: 'Close',
    save: 'Save',
    gameStageAria: 'Game viewport',
    unspecifiedGame: 'No Game Specified',
    missingGameIdTitle: 'Missing Game ID',
    missingGameIdHint:
      'Select a game from the home page or pass ?id=GAME_ID in the URL.',
    missingConfigTitle: 'Missing SDK Configuration',
    configureAppAndSign: 'Configure App ID & Auth',
    loadingInitSdk: 'Initializing SDK…',
    loadingAuth: 'Authenticating user…',
    loadingStartGame: 'Starting game…',
    loadingTipDefault: 'Loading game…',
    rebuildSession: 'Rebuild Session',
    retry: 'Retry',
    checkSettings: 'Check Settings',
    gameIdleTitle: 'Game Not Started',
    gameIdleHint:
      'SDK is currently uninitialized. Start the game again or update your configuration.',
    startGame: 'Start Game',
    confirmExitAria: 'Confirm exit game',
    confirmExitTitle: 'Exit this game?',
    confirmExitHint:
      'Exiting destroys the active game handle and closes or returns to the game list.',
    cancel: 'Cancel',
    confirmExit: 'Exit',
    errMissingAppCredentials:
      'Please enter the App ID and App Key assigned by the OpenPaaS Console.',
    errMissingManualSignature:
      'Manual mode requires a userSignature, or switch to "Host Backend".',
    errEnterGameId: 'Please enter or select a gameId to launch.',
    errEnterSignatureGameId: 'Please enter a gameId to inspect its signature.',
    errInvalidUrl: '{field} is not a valid URL.',
    errUnsupportedProtocol: '{field} only supports http or https protocols.',
    errMissingEndpoint: 'Please configure {field}.',
    errFetchSignatureHttp: 'Failed to fetch userSignature (HTTP {status})',
    errInvalidSignatureField:
      'Backend response did not include a valid user_signature field',
    errFetchProfileHttp: 'Failed to fetch user profile (HTTP {status})',
    errInvalidProfileField:
      'Backend response did not include a valid user_profile_data field',
    previewAria: 'Image Preview',
    previewAlt: 'Game image preview',
    previewPrev: 'Previous',
    previewNext: 'Next',
  },
}

export type MessageKey = keyof MessageCatalog

type LocaleListener = (locale: Locale) => void

const localeListeners = new Set<LocaleListener>()
let currentLocale: Locale | null = null
let storageListenerAttached = false

function handleStorageEvent(event: StorageEvent): void {
  if (event.key !== LOCALE_STORAGE_KEY) return
  if (event.newValue !== 'zh-CN' && event.newValue !== 'en-US') return
  if (event.newValue === currentLocale) return
  currentLocale = event.newValue
  applyDocumentLang(currentLocale)
  for (const listener of localeListeners) {
    listener(currentLocale)
  }
}

export function normalizeLocale(raw: string | null | undefined): Locale {
  if (!raw) return 'zh-CN'
  return /^zh/i.test(raw.trim()) ? 'zh-CN' : 'en-US'
}

export function detectLocale(): Locale {
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(LOCALE_STORAGE_KEY)
      if (saved === 'zh-CN' || saved === 'en-US') {
        return saved
      }
    } catch {
      // Ignore storage access errors in private mode.
    }
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return normalizeLocale(navigator.language)
  }
  return 'zh-CN'
}

function applyDocumentLang(locale: Locale): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = locale
  }
}

export function getLocale(): Locale {
  if (!currentLocale) {
    currentLocale = detectLocale()
    applyDocumentLang(currentLocale)
  }
  return currentLocale
}

export function setLocale(next: Locale): void {
  const normalized = normalizeLocale(next)
  currentLocale = normalized
  applyDocumentLang(normalized)
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, normalized)
    } catch {
      // Ignore storage errors.
    }
  }
  for (const listener of localeListeners) {
    listener(normalized)
  }
}

export function subscribeLocale(listener: LocaleListener): () => void {
  localeListeners.add(listener)

  if (typeof window !== 'undefined' && !storageListenerAttached) {
    window.addEventListener('storage', handleStorageEvent)
    storageListenerAttached = true
  }

  return () => {
    localeListeners.delete(listener)
    if (
      typeof window !== 'undefined' &&
      storageListenerAttached &&
      localeListeners.size === 0
    ) {
      window.removeEventListener('storage', handleStorageEvent)
      storageListenerAttached = false
    }
  }
}

export function translate(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const template = MESSAGES[locale][key]
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (_, token: string) =>
    token in params ? String(params[token]) : `{${token}}`,
  )
}

export type Translator = (
  key: MessageKey,
  params?: Record<string, string | number>,
) => string

export function createTranslator(locale: Locale): Translator {
  return (key, params) => translate(locale, key, params)
}
