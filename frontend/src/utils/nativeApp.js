// Native (Capacitor) app setup. Everything here is a no-op in a normal
// browser, so the website build behaves exactly as before.
import { Capacitor } from '@capacitor/core'

export const isNativeApp = () => Capacitor.isNativePlatform()

// ── Image optimisation (app only) ────────────────────────────────────────
// Product/banner images are Cloudinary originals (often 1.5–2.5 MB each).
// In the app, ask Cloudinary for a device-sized, auto-format, auto-quality
// copy instead (typically 10–15x smaller). Rewriting happens before the URL
// reaches the <img>, so nothing is downloaded twice.
const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/
const APP_IMAGE_TRANSFORM = 'f_auto,q_auto,w_1080,c_limit'
// The AI Designer / Custom studio keep full-resolution images, unchanged.
const FULL_RES_ROUTES = ['/ai-designer', '/custom']

export function optimizeImageUrl(url) {
  if (typeof url !== 'string') return url
  const m = url.match(CLOUDINARY_UPLOAD)
  if (!m) return url
  const rest = m[2]
  // Leave URLs that already carry a transformation (first segment is not a
  // version like "v1747252853" and contains Cloudinary params like "w_").
  const first = rest.split('/')[0]
  if (!/^v\d+$/.test(first) && /(^|,)[a-z]{1,3}_/.test(first)) return url
  if (FULL_RES_ROUTES.some((r) => window.location.pathname.startsWith(r))) return url
  return m[1] + APP_IMAGE_TRANSFORM + '/' + rest
}

function installImageOptimizer() {
  const proto = window.HTMLImageElement && window.HTMLImageElement.prototype
  if (!proto || proto.__inkOptimized) return
  proto.__inkOptimized = true

  // img.src = url  (also covers `new Image().src = url` preloads)
  const srcDesc = Object.getOwnPropertyDescriptor(proto, 'src')
  if (srcDesc && srcDesc.set) {
    Object.defineProperty(proto, 'src', {
      ...srcDesc,
      set(value) { srcDesc.set.call(this, optimizeImageUrl(value)) },
    })
  }

  // img.setAttribute('src', url)  (React sets src this way)
  const setAttr = Element.prototype.setAttribute
  Element.prototype.setAttribute = function (name, value) {
    if (this instanceof window.HTMLImageElement && (name === 'src' || name === 'SRC')) {
      value = optimizeImageUrl(value)
    }
    return setAttr.call(this, name, value)
  }
}

export async function initNativeApp() {
  if (!Capacitor.isNativePlatform()) return

  // Must run synchronously, before React renders its first <img>.
  installImageOptimizer()

  const [{ App }, { StatusBar, Style }] = await Promise.all([
    import('@capacitor/app'),
    import('@capacitor/status-bar'),
  ])

  // Android hardware back button: go back in history, exit on the first page.
  // The WebView's own `canGoBack` stays false for React Router's pushState
  // navigation, so use the router's history index (`history.state.idx`, set
  // by BrowserRouter) instead.
  App.addListener('backButton', () => {
    const idx = window.history.state?.idx ?? 0
    if (idx > 0) {
      window.history.back()
    } else {
      App.exitApp()
    }
  })

  try {
    // Site is dark-themed: black bar, light icons.
    await StatusBar.setStyle({ style: Style.Dark })
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: '#000000' })
    }
  } catch {
    // Status bar plugin is optional; ignore failures.
  }
}

// ── Offline-first cache (app only) ───────────────────────────────────────
// Lets the app paint the last-known catalogue instantly on launch, then
// refresh it from the API in the background.
export function readAppCache(key, fallback) {
  if (!Capacitor.isNativePlatform()) return fallback
  try {
    const raw = localStorage.getItem('app_cache_' + key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export function writeAppCache(key, value) {
  if (!Capacitor.isNativePlatform()) return
  try {
    localStorage.setItem('app_cache_' + key, JSON.stringify(value))
  } catch {
    // Storage full or unavailable: the app still works, just without cache.
  }
}
