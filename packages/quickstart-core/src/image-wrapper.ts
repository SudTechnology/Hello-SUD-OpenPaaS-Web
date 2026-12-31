import type {
  ChooseImageParams,
  ChooseImageResult,
  PreviewImageParams,
  SaveImageTempParams,
  SaveImageToPhotosAlbumParams,
  SUDOPWrappedClient,
} from '@sudtech/op-sdk'
import { getLocale, translate } from './i18n'

export interface ImageWrapperOptions {
  onAction?(method: string, detail: string): void
}

export type ImageWrapperClientSlice = Pick<
  SUDOPWrappedClient,
  | 'saveImageTemp'
  | 'saveImageTempSync'
  | 'saveImageToPhotosAlbum'
  | 'chooseImage'
  | 'previewImage'
>

export interface ManagedImageWrapper {
  client: ImageWrapperClientSlice
  dispose(): void
}

const SAFE_RASTER_DATA_URI =
  /^data:image\/(?:png|jpeg|jpg|webp|gif|bmp|avif);base64,/i

/**
 * Validate image URLs coming from cross-origin game iframe RPCs.
 * Only permits safe raster data URIs, blob URLs, and http/https URLs;
 * rejects `javascript:`, `vbscript:`, `data:text/html`, and `data:image/svg+xml`.
 */
export function assertSafeImageUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    throw new Error('Image URL must be non-empty')
  }
  if (SAFE_RASTER_DATA_URI.test(trimmed)) {
    return trimmed
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error('Invalid image URL')
  }
  if (
    parsed.protocol === 'https:' ||
    parsed.protocol === 'http:' ||
    parsed.protocol === 'blob:'
  ) {
    return parsed.href
  }
  throw new Error(`Unsupported image URL protocol: ${parsed.protocol}`)
}

/**
 * Browser-side reference implementation of the image callbacks on `SUDOPWrappedClient`,
 * paired with a `dispose()` hook that revokes created Blob URLs and closes active
 * preview overlays when leaving a game or disposing the SDK.
 */
export function createManagedImageWrapperClient(
  options: ImageWrapperOptions = {},
): ManagedImageWrapper {
  const trackedObjectUrls = new Set<string>()
  let closeActivePreview: (() => void) | null = null

  const createTrackedObjectUrl = (blob: Blob): string => {
    const url = URL.createObjectURL(blob)
    trackedObjectUrls.add(url)
    return url
  }

  const client: ImageWrapperClientSlice = {
    async saveImageTemp({ payload }) {
      const params = requireImageParams(payload)
      const blob = await toBlob(createCanvas(params), params.fileType)
      const tempFilePath = createTrackedObjectUrl(blob)
      options.onAction?.(
        'saveImageTemp',
        `${params.width}x${params.height} (${params.fileType})`,
      )
      return { tempFilePath }
    },
    saveImageTempSync({ payload }) {
      const params = requireImageParams(payload)
      options.onAction?.(
        'saveImageTempSync',
        `${params.width}x${params.height} (${params.fileType})`,
      )
      return createCanvas(params).toDataURL(toMimeType(params.fileType))
    },
    saveImageToPhotosAlbum({ payload }) {
      const params = requireSaveToAlbumParams(payload)
      const safeUrl = assertSafeImageUrl(params.filePath)
      options.onAction?.('saveImageToPhotosAlbum', safeUrl)
      downloadImage(safeUrl)
    },
    chooseImage({ payload }) {
      const params = requireChooseImageParams(payload)
      options.onAction?.('chooseImage', `count=${params.count}`)
      return chooseImages(params, createTrackedObjectUrl)
    },
    previewImage({ payload }) {
      const params = requirePreviewImageParams(payload)
      const safeUrls = params.urls.map(assertSafeImageUrl)
      const safeCurrent = params.current
        ? assertSafeImageUrl(params.current)
        : undefined
      options.onAction?.('previewImage', `urls=${safeUrls.length}`)
      closeActivePreview?.()
      closeActivePreview = openImagePreview(
        { urls: safeUrls, current: safeCurrent },
        () => {
          closeActivePreview = null
        },
      )
    },
  }

  const dispose = () => {
    closeActivePreview?.()
    closeActivePreview = null
    for (const url of trackedObjectUrls) {
      URL.revokeObjectURL(url)
    }
    trackedObjectUrls.clear()
  }

  return { client, dispose }
}

/**
 * Convenience export when you only need the `SUDOPWrappedClient` slice.
 * Prefer `createManagedImageWrapperClient` in long-lived SPAs so Blob URLs
 * and preview overlays are cleaned up on exit.
 */
export function createImageWrapperClient(
  options: ImageWrapperOptions = {},
): ImageWrapperClientSlice {
  return createManagedImageWrapperClient(options).client
}

function createCanvas(params: SaveImageTempParams): HTMLCanvasElement {
  if (
    !Number.isInteger(params.width) ||
    !Number.isInteger(params.height) ||
    params.width < 1 ||
    params.height < 1 ||
    params.width > 4096 ||
    params.height > 4096 ||
    params.data.length !== params.width * params.height * 4
  ) {
    throw new Error('Invalid RGBA8888 image data')
  }

  const canvas = document.createElement('canvas')
  canvas.width = params.width
  canvas.height = params.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D context is unavailable')

  const data = params.reverse ? reverseRows(params) : params.data
  context.putImageData(
    new ImageData(new Uint8ClampedArray(data), params.width, params.height),
    0,
    0,
  )
  return canvas
}

function reverseRows(params: SaveImageTempParams): Uint8Array {
  const rowSize = params.width * 4
  const output = new Uint8Array(params.data.length)
  for (let row = 0; row < params.height; row += 1) {
    const sourceStart = row * rowSize
    output.set(
      params.data.subarray(sourceStart, sourceStart + rowSize),
      (params.height - row - 1) * rowSize,
    )
  }
  return output
}

function toBlob(
  canvas: HTMLCanvasElement,
  fileType: 'jpg' | 'png',
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Failed to encode image'))
    }, toMimeType(fileType))
  })
}

function toMimeType(fileType: 'jpg' | 'png'): 'image/jpeg' | 'image/png' {
  return fileType === 'jpg' ? 'image/jpeg' : 'image/png'
}

function chooseImages(
  params: ChooseImageParams,
  createObjectUrl: (blob: Blob) => string,
): Promise<ChooseImageResult> {
  if (!Number.isInteger(params.count) || params.count < 1) {
    return Promise.reject(new Error('count must be greater than zero'))
  }

  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.multiple = params.count > 1
  if (params.sourceType.length === 1 && params.sourceType[0] === 'camera') {
    input.capture = 'environment'
  }

  return new Promise((resolve, reject) => {
    let settled = false
    const cleanup = () => {
      input.removeEventListener('change', onChange)
      input.removeEventListener('cancel', onCancel)
    }

    const onChange = () => {
      if (settled) return
      settled = true
      cleanup()
      const files = Array.from(input.files ?? []).slice(0, params.count)
      if (files.length === 0) {
        reject(new Error('No image selected'))
        return
      }
      const tempFiles = files.map((file) => ({
        path: createObjectUrl(file),
        size: file.size,
      }))
      resolve({
        tempFilePaths: tempFiles.map((file) => file.path),
        tempFiles,
      })
    }

    const onCancel = () => {
      if (settled) return
      settled = true
      cleanup()
      reject(new Error('Image selection cancelled'))
    }

    input.addEventListener('change', onChange, { once: true })
    input.addEventListener('cancel', onCancel, { once: true })
    input.click()
  })
}

function isCrossOriginHttpUrl(safeUrl: string): boolean {
  try {
    const parsed = new URL(safeUrl)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false
    }
    return (
      typeof window !== 'undefined' &&
      Boolean(window.location?.origin) &&
      parsed.origin !== window.location.origin
    )
  } catch {
    return false
  }
}

function downloadImage(safeUrl: string): void {
  const link = document.createElement('a')
  link.href = safeUrl
  link.download = 'sud-game-image'
  link.rel = 'noopener noreferrer'
  if (isCrossOriginHttpUrl(safeUrl)) {
    link.target = '_blank'
  }
  link.click()
}

function openImagePreview(
  params: { urls: string[]; current?: string },
  onClosed: () => void,
): () => void {
  if (params.urls.length === 0) throw new Error('urls is required')

  let index = Math.max(
    0,
    params.urls.indexOf(params.current ?? params.urls[0]),
  )
  const previouslyFocused =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null

  const locale = getLocale()
  const overlay = document.createElement('div')
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.setAttribute('aria-label', translate(locale, 'previewAria'))

  const image = document.createElement('img')
  image.alt = translate(locale, 'previewAlt')
  const controls = document.createElement('div')
  const previous = document.createElement('button')
  const next = document.createElement('button')
  const close = document.createElement('button')
  previous.type = 'button'
  next.type = 'button'
  close.type = 'button'

  overlay.style.cssText =
    'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(15,23,42,0.88);padding:24px;'
  image.style.cssText =
    'max-width:min(92vw,960px);max-height:76vh;border-radius:10px;object-fit:contain;background:#0f172a;'
  controls.style.cssText = 'display:flex;gap:10px;'

  const btnStyle =
    'border:1px solid rgba(255,255,255,0.25);border-radius:8px;padding:8px 16px;background:rgba(255,255,255,0.12);color:#fff;cursor:pointer;font:14px/1.2 system-ui,sans-serif;'
  previous.style.cssText = btnStyle
  next.style.cssText = btnStyle
  close.style.cssText = btnStyle
  previous.textContent = translate(locale, 'previewPrev')
  next.textContent = translate(locale, 'previewNext')
  close.textContent = translate(locale, 'close')

  let closed = false
  const closePreview = () => {
    if (closed) return
    closed = true
    window.removeEventListener('keydown', onKeyDown)
    overlay.remove()
    previouslyFocused?.focus()
    onClosed()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      closePreview()
    } else if (event.key === 'ArrowLeft' && index > 0) {
      index -= 1
      render()
    } else if (event.key === 'ArrowRight' && index < params.urls.length - 1) {
      index += 1
      render()
    }
  }

  const render = () => {
    image.src = params.urls[index]
    previous.disabled = index === 0
    next.disabled = index === params.urls.length - 1
    previous.style.opacity = previous.disabled ? '0.45' : '1'
    next.style.opacity = next.disabled ? '0.45' : '1'
  }

  previous.addEventListener('click', () => {
    if (index > 0) {
      index -= 1
      render()
    }
  })
  next.addEventListener('click', () => {
    if (index < params.urls.length - 1) {
      index += 1
      render()
    }
  })
  close.addEventListener('click', closePreview)
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) closePreview()
  })

  window.addEventListener('keydown', onKeyDown)
  controls.append(previous, next, close)
  overlay.append(image, controls)
  document.body.append(overlay)
  render()
  close.focus()

  return closePreview
}

function requireImageParams(value: unknown): SaveImageTempParams {
  if (!isRecord(value) || !(value.data instanceof Uint8Array)) {
    throw new Error('Image data is required')
  }
  if (value.fileType !== 'jpg' && value.fileType !== 'png') {
    throw new Error('fileType must be jpg or png')
  }
  return value as unknown as SaveImageTempParams
}

function requireSaveToAlbumParams(
  value: unknown,
): SaveImageToPhotosAlbumParams {
  if (
    !isRecord(value) ||
    typeof value.filePath !== 'string' ||
    !value.filePath
  ) {
    throw new Error('filePath is required')
  }
  return { filePath: value.filePath }
}

function requireChooseImageParams(value: unknown): ChooseImageParams {
  if (
    !isRecord(value) ||
    !Array.isArray(value.sizeType) ||
    !Array.isArray(value.sourceType) ||
    typeof value.count !== 'number'
  ) {
    throw new Error('Invalid chooseImage parameters')
  }
  return value as unknown as ChooseImageParams
}

function requirePreviewImageParams(value: unknown): PreviewImageParams {
  if (
    !isRecord(value) ||
    !Array.isArray(value.urls) ||
    value.urls.some((item) => typeof item !== 'string')
  ) {
    throw new Error('Invalid previewImage parameters')
  }
  return value as unknown as PreviewImageParams
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}
