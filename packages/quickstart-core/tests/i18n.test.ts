import { SDKError, WebSdkErrorCode } from '@sudtech/op-sdk'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_QUICKSTART_CONFIG,
  formatSDKError,
  getLocale,
  getMissingConfigReason,
  normalizeLocale,
  setLocale,
  subscribeLocale,
  translate,
} from '../src'

describe('i18n', () => {
  afterEach(() => {
    setLocale('zh-CN')
  })

  it('normalizes browser language tags to zh-CN or en-US', () => {
    expect(normalizeLocale('zh-CN')).toBe('zh-CN')
    expect(normalizeLocale('zh-TW')).toBe('zh-CN')
    expect(normalizeLocale('en-US')).toBe('en-US')
    expect(normalizeLocale('ja-JP')).toBe('en-US')
    expect(normalizeLocale(undefined)).toBe('zh-CN')
  })

  it('switches locale, notifies subscribers, and interpolates translation params', () => {
    const seen: string[] = []
    const unsubscribe = subscribeLocale((next) => seen.push(next))
    try {
      setLocale('en-US')
      expect(getLocale()).toBe('en-US')
      expect(seen).toEqual(['en-US'])
      expect(
        translate('en-US', 'gameListMeta', { terminal: 'Mobile (2)', count: 1 }),
      ).toBe('Terminal: Mobile (2) · 1 available')
      expect(
        translate('zh-CN', 'gameListMeta', { terminal: 'Mobile (2)', count: 1 }),
      ).toBe('当前终端：Mobile (2) · 共 1 款')
    } finally {
      unsubscribe()
    }
  })

  it('localizes SDK error hints and missing config reasons in both zh-CN and en-US', () => {
    const sdkErr = new SDKError({
      code: WebSdkErrorCode.TokenRefreshFailed,
      origin: 'web',
      kind: 'TOKEN_REFRESH_FAILED',
      message: 'Token refresh failed',
    })

    expect(formatSDKError(sdkErr, 'zh-CN').hint).toContain('SDK 会话已失效')
    expect(formatSDKError(sdkErr, 'en-US').hint).toContain(
      'SDK session expired',
    )

    expect(getMissingConfigReason(DEFAULT_QUICKSTART_CONFIG, 'zh-CN')).toContain(
      '请先填写',
    )
    expect(getMissingConfigReason(DEFAULT_QUICKSTART_CONFIG, 'en-US')).toContain(
      'Please enter the App ID and App Key',
    )
  })
})
