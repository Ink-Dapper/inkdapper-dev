// Native (Capacitor) app setup. No-op when running in a normal browser,
// so the website build is unaffected.
import { Capacitor } from '@capacitor/core'

export const isNativeApp = () => Capacitor.isNativePlatform()

export async function initNativeApp() {
  if (!Capacitor.isNativePlatform()) return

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
