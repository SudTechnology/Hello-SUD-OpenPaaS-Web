import type { SUDOPExtendedClient } from '@sudtech/op-sdk'
import type { QuickStartConfig } from './config'

export interface QuickStartExtendedClientOptions {
  framework: 'React' | 'Vue 3' | 'Web'
  getConfig: () => QuickStartConfig
  onEvent?: (source: string, message: string) => void
}

/**
 * Example custom host capability registered via `SUDOP.registerExtendedClient('app', ...)`.
 * Games can invoke `await window.app.getTheme()`, `await window.app.getHostInfo()`,
 * or `await window.app.share({ title, text, url })`.
 *
 * Security reminder: Never return SDK tokens, appKey, or userSignature to the game.
 */
export function createQuickStartExtendedClient(
  options: QuickStartExtendedClientOptions,
): SUDOPExtendedClient {
  const { framework, getConfig, onEvent } = options

  return {
    getTheme() {
      const dark =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
      const result = { mode: dark ? 'dark' : 'light' }
      onEvent?.('Extended:app', `getTheme() -> ${result.mode}`)
      return result
    },

    getHostInfo() {
      const result = {
        framework,
        appVersion: getConfig().appVersion || '1.0.0',
        hostName:
          typeof window !== 'undefined' ? window.location.hostname : 'unknown',
      }
      onEvent?.(
        'Extended:app',
        `getHostInfo() -> ${result.framework} / ${result.appVersion}`,
      )
      return result
    },

    async share(payload) {
      const data =
        payload && typeof payload === 'object'
          ? (payload as Record<string, unknown>)
          : {}
      const title = typeof data.title === 'string' ? data.title : 'SUD OpenPaaS Game'
      const text = typeof data.text === 'string' ? data.text : ''
      const url =
        typeof data.url === 'string'
          ? data.url
          : typeof window !== 'undefined'
            ? window.location.href
            : ''

      onEvent?.('Extended:app', `share(title=${title})`)

      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({ title, text, url })
          return { shared: true, channel: 'web-share' }
        } catch {
          return { shared: false, channel: 'web-share-cancelled' }
        }
      }

      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        try {
          await navigator.clipboard.writeText([title, text, url].filter(Boolean).join(' '))
          return { shared: true, channel: 'clipboard' }
        } catch {
          // Clipboard permission may be unavailable in non-secure contexts.
        }
      }

      return { shared: true, channel: 'demo-fallback' }
    },
  }
}
