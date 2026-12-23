// Android app (APK) download helpers for the website footer.
// Self-contained on purpose (no @capacitor import) so it works in any build.

export const APK_URL = '/downloads/inkdapper.apk'

// True inside the installed Capacitor app: never advertise the app there.
export const isInsideApp = () =>
  typeof window !== 'undefined' && !!window.Capacitor?.isNativePlatform?.()
