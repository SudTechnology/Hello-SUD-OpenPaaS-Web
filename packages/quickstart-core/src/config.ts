import {
  findWebPackage,
  type GameMeta,
  type LocalizedText,
  type WebGameTerminal,
  type WebPackage,
} from '@sudtech/op-sdk'
import { getLocale, type Locale, translate } from './i18n'

export type AuthMode = 'manual' | 'endpoint'

export interface QuickStartConfig {
  /** OpenPaaS platform App ID. */
  appId: string
  /** OpenPaaS platform App Key. */
  appKey: string
  /** How `userSignature` is obtained: direct pasted value or host backend endpoint. */
  authMode: AuthMode
  /** Current host user ID (used when calling your backend signature endpoint). */
  userId: string
  /** Display nickname returned to games via `onGetUserInfo`. */
  nickname: string
  /** Display avatar URL returned to games via `onGetUserInfo`. */
  avatar: string
  /** Optional legacy user identity mapped via `onGetLegacyUserIdentity`. */
  legacyUserIdentity: string
  /**
   * Optional pre-generated userSignature for quick local testing.
   * In production, always fetch fresh userSignature from your host backend.
   */
  userSignature: string
  /** Host backend endpoint that generates a fresh `user_signature`. */
  userSignatureUrl: string
  /** Optional host backend endpoint that decrypts and returns `user_profile_data`. */
  userProfileUrl: string
  /** Target Web package terminal: 1 = Desktop, 2 = Mobile. */
  terminal: WebGameTerminal
  /** Optional service zone ID passed to the game (`sud.getZoneId()`), e.g. `cn` or `sea`. */
  zoneId: string
  /** Optional opaque launch query string passed to the game (not appended to URL). */
  query: string
  /** Optional host application version passed to the game. */
  appVersion: string
  /** Optional loading overlay tip text. */
  loadingTipText: string
  /** Timeout (ms) waiting for the game iframe to send READY. Must be > 0. */
  readyTimeoutMs: number
}

export const DEFAULT_DEMO_USER_SIGNATURE_URL =
  'https://hello-op.sud.ltd/v1/app/generate/user/signature'

export const DEFAULT_DEMO_USER_PROFILE_URL =
  'https://hello-op.sud.ltd/v1/app/get/user/profile'

export const DEFAULT_QUICKSTART_CONFIG: QuickStartConfig = {
  appId: '',
  appKey: '',
  authMode: 'endpoint',
  userId: 'demo-user-001',
  nickname: 'Player',
  avatar: '',
  legacyUserIdentity: '',
  userSignature: '',
  userSignatureUrl: DEFAULT_DEMO_USER_SIGNATURE_URL,
  userProfileUrl: DEFAULT_DEMO_USER_PROFILE_URL,
  terminal: 2,
  zoneId: '',
  query: 'source=lobby',
  appVersion: '1.0.0',
  loadingTipText: '正在进入游戏…',
  readyTimeoutMs: 15_000,
}

const SESSION_CONFIG_KEY = 'hello_sud_op_config_overrides_v1'

const CREDENTIAL_KEYS: ReadonlyArray<keyof QuickStartConfig> = [
  'appId',
  'appKey',
  'userSignature',
  'userSignatureUrl',
  'userProfileUrl',
]

export function readSessionConfigOverrides(): Partial<QuickStartConfig> {
  if (typeof sessionStorage === 'undefined') return {}
  try {
    const raw = sessionStorage.getItem(SESSION_CONFIG_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Partial<QuickStartConfig>
    }
  } catch {
    // Ignore storage access or malformed JSON errors.
  }
  return {}
}

export function writeSessionConfigOverrides(
  patch: Partial<QuickStartConfig>,
): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    const current = readSessionConfigOverrides()
    const next: Record<string, unknown> = { ...current, ...patch }
    for (const key of CREDENTIAL_KEYS) {
      if (typeof next[key] === 'string' && !(next[key] as string).trim()) {
        delete next[key]
      }
    }
    if (Object.keys(next).length === 0) {
      sessionStorage.removeItem(SESSION_CONFIG_KEY)
      return
    }
    sessionStorage.setItem(SESSION_CONFIG_KEY, JSON.stringify(next))
  } catch {
    // Ignore quota or private-mode storage errors.
  }
}

export function saveSessionConfigDiff(
  envBase: QuickStartConfig,
  current: QuickStartConfig,
): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    const diff: Partial<QuickStartConfig> = {}
    const keys = Object.keys(DEFAULT_QUICKSTART_CONFIG) as Array<
      keyof QuickStartConfig
    >
    for (const key of keys) {
      const value = current[key]
      if (value === envBase[key]) continue
      if (
        CREDENTIAL_KEYS.includes(key) &&
        typeof value === 'string' &&
        !value.trim()
      ) {
        continue
      }
      ;(diff as Record<string, unknown>)[key] = value
    }
    if (Object.keys(diff).length === 0) {
      sessionStorage.removeItem(SESSION_CONFIG_KEY)
      return
    }
    sessionStorage.setItem(SESSION_CONFIG_KEY, JSON.stringify(diff))
  } catch {
    // Ignore quota or private-mode storage errors.
  }
}

export function clearSessionConfigOverrides(): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.removeItem(SESSION_CONFIG_KEY)
  } catch {
    // Ignore storage errors.
  }
}

export function hasSessionConfigOverrides(): boolean {
  return Object.keys(readSessionConfigOverrides()).length > 0
}

export function createBaseConfigFromEnv(
  env: Record<string, string | undefined>,
): QuickStartConfig {
  const terminal = env.VITE_SUD_TERMINAL === '1' ? 1 : 2
  const timeout = Number(env.VITE_SUD_READY_TIMEOUT_MS)
  const userSignature = env.VITE_SUD_USER_SIGNATURE ?? ''
  const envSignatureUrl = env.VITE_SUD_USER_SIGNATURE_URL?.trim() ?? ''
  const envProfileUrl = env.VITE_SUD_USER_PROFILE_URL?.trim() ?? ''
  const authMode: AuthMode =
    userSignature.trim() && !envSignatureUrl ? 'manual' : 'endpoint'

  return {
    ...DEFAULT_QUICKSTART_CONFIG,
    appId: env.VITE_SUD_APP_ID ?? '',
    appKey: env.VITE_SUD_APP_KEY ?? '',
    authMode,
    userId: env.VITE_SUD_USER_ID || DEFAULT_QUICKSTART_CONFIG.userId,
    nickname: env.VITE_SUD_NICKNAME || DEFAULT_QUICKSTART_CONFIG.nickname,
    avatar: env.VITE_SUD_AVATAR ?? '',
    legacyUserIdentity: env.VITE_SUD_LEGACY_USER_IDENTITY ?? '',
    userSignature,
    userSignatureUrl: envSignatureUrl || DEFAULT_DEMO_USER_SIGNATURE_URL,
    userProfileUrl: envProfileUrl || DEFAULT_DEMO_USER_PROFILE_URL,
    terminal,
    zoneId: env.VITE_SUD_ZONE_ID ?? '',
    query: env.VITE_SUD_QUERY ?? DEFAULT_QUICKSTART_CONFIG.query,
    appVersion: env.VITE_SUD_APP_VERSION || DEFAULT_QUICKSTART_CONFIG.appVersion,
    loadingTipText:
      env.VITE_SUD_LOADING_TIP || DEFAULT_QUICKSTART_CONFIG.loadingTipText,
    readyTimeoutMs:
      Number.isFinite(timeout) && timeout > 0
        ? timeout
        : DEFAULT_QUICKSTART_CONFIG.readyTimeoutMs,
  }
}

export function createConfigFromEnv(
  env: Record<string, string | undefined>,
): QuickStartConfig {
  const base = createBaseConfigFromEnv(env)
  const overrides = readSessionConfigOverrides()
  const merged: Record<string, unknown> = { ...base }

  for (const [rawKey, value] of Object.entries(overrides)) {
    const key = rawKey as keyof QuickStartConfig
    if (!(key in DEFAULT_QUICKSTART_CONFIG) || value === undefined) continue
    if (typeof value !== typeof base[key]) continue
    if (key === 'terminal' && value !== 1 && value !== 2) continue
    if (key === 'authMode' && value !== 'manual' && value !== 'endpoint') {
      continue
    }
    if (
      key === 'readyTimeoutMs' &&
      (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
    ) {
      continue
    }
    // Never let an empty session override shadow a non-empty .env.local credential.
    if (
      CREDENTIAL_KEYS.includes(key) &&
      typeof value === 'string' &&
      !value.trim() &&
      typeof base[key] === 'string' &&
      (base[key] as string).trim()
    ) {
      continue
    }
    merged[key] = value
  }

  return merged as unknown as QuickStartConfig
}

export interface GamePageUrlParams {
  gameId: string
  terminal?: WebGameTerminal
  query?: string
  zoneId?: string
}

export function buildGamePageUrl(params: GamePageUrlParams): string {
  const search = new URLSearchParams()
  search.set('id', params.gameId.trim())
  if (params.terminal === 1 || params.terminal === 2) {
    search.set('terminal', String(params.terminal))
  }
  if (params.zoneId?.trim()) {
    search.set('zoneId', params.zoneId.trim())
  }
  if (params.query?.trim()) {
    search.set('query', params.query.trim())
  }
  return `./game.html?${search.toString()}`
}

export interface ParsedGamePageParams {
  gameId: string
  terminal?: WebGameTerminal
  query?: string
  zoneId?: string
}

export function parseGamePageParams(search: string): ParsedGamePageParams {
  const params = new URLSearchParams(search)
  const gameId = (params.get('id') ?? params.get('gameId') ?? '').trim()
  const rawTerminal = params.get('terminal')
  const terminal: WebGameTerminal | undefined =
    rawTerminal === '1' ? 1 : rawTerminal === '2' ? 2 : undefined
  const query = params.get('query')?.trim() || undefined
  const zoneId = params.get('zoneId')?.trim() || undefined
  return { gameId, terminal, query, zoneId }
}

export function formatTerminalLabel(terminal: WebGameTerminal): string {
  return terminal === 1 ? 'Desktop (1)' : 'Mobile (2)'
}

export function getMissingConfigReason(
  config: QuickStartConfig,
  locale: Locale = getLocale(),
): string | null {
  if (!config.appId.trim() || !config.appKey.trim()) {
    return translate(locale, 'errMissingAppCredentials')
  }
  if (config.authMode === 'manual' && !config.userSignature.trim()) {
    return translate(locale, 'errMissingManualSignature')
  }
  return null
}

export function resolveLocalizedGameName(
  value: LocalizedText | string | undefined,
  language?: string,
): string {
  const activeLocale = language ? undefined : getLocale()
  const fallbackName = translate(
    activeLocale ?? (/^zh/i.test(language ?? '') ? 'zh-CN' : 'en-US'),
    'unnamedGame',
  )
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (!value || typeof value !== 'object') return fallbackName

  const lang = language ?? activeLocale ?? 'zh-CN'
  const baseLang = lang.split('-')[0]
  const candidates = [
    value[lang],
    value[baseLang],
    value.default,
    value.zh,
    value['zh-CN'],
    value.en,
    ...Object.values(value),
  ]

  for (const item of candidates) {
    if (typeof item === 'string' && item.trim()) return item.trim()
  }
  return fallbackName
}

export function parseGameMeta(gameMetaStr: string): GameMeta | null {
  try {
    const parsed: unknown = JSON.parse(gameMetaStr)
    if (parsed && typeof parsed === 'object') {
      return parsed as GameMeta
    }
  } catch {
    // Ignore malformed JSON and let caller render raw metadata string.
  }
  return null
}

export interface WebPackageAvailability {
  desktop?: WebPackage
  mobile?: WebPackage
  hasDesktop: boolean
  hasMobile: boolean
}

export function inspectWebPackages(
  gameMeta: GameMeta | null,
): WebPackageAvailability {
  const desktop = findWebPackage(gameMeta?.web_packages, 1)
  const mobile = findWebPackage(gameMeta?.web_packages, 2)
  return {
    desktop,
    mobile,
    hasDesktop: Boolean(desktop),
    hasMobile: Boolean(mobile),
  }
}
