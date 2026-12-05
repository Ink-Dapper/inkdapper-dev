import React, { useEffect, useRef, useState } from 'react'
import { Zap, ExternalLink, RefreshCw, AlertTriangle } from 'lucide-react'

/**
 * AI Autopilot — the growth-automation app (automation/ folder) embedded in
 * the admin panel. The admin token is handed over in the URL fragment and
 * exchanged for an Autopilot session (Autopilot verifies it with the backend).
 */
export const autopilotUrl = (
  import.meta.env.VITE_AUTOPILOT_URL ||
  (import.meta.env.DEV ? 'http://localhost:5175' : 'https://autopilot.inkdapper.com')
).replace(/\/+$/, '')

const ssoUrl = (token) => `${autopilotUrl}/sso#token=${encodeURIComponent(token || '')}`

const Autopilot = ({ token }) => {
  const [loaded, setLoaded] = useState(false)
  const [slow, setSlow] = useState(false)
  const [nonce, setNonce] = useState(0)
  const timer = useRef(null)

  useEffect(() => {
    setLoaded(false)
    setSlow(false)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setSlow(true), 10000)
    return () => clearTimeout(timer.current)
  }, [nonce, token])

  const openNewTab = () => window.open(ssoUrl(token), '_blank', 'noopener')

  return (
    <div className="flex flex-col h-[calc(100vh-6rem)] lg:h-[calc(100vh-7rem)] -m-1">
      <div className="flex items-center gap-3 mb-3 shrink-0">
        <div className="w-9 h-9 rounded-xl bg-orange-500 flex items-center justify-center shadow-lg shadow-orange-500/30">
          <Zap className="w-5 h-5 text-white" fill="white" />
        </div>
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-gray-900 leading-tight">AI Autopilot</h1>
          <p className="text-xs text-gray-500 truncate">Automations, campaigns, Instagram & leads that grow your sales</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setNonce((n) => n + 1)}
            className="p-2 rounded-xl text-gray-500 hover:bg-gray-100 hover:text-gray-800 transition-colors"
            title="Reload"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={openNewTab}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            <span className="hidden sm:inline">Open in new tab</span>
          </button>
        </div>
      </div>

      <div className="relative flex-1 rounded-2xl overflow-hidden border border-gray-100 bg-white shadow-sm">
        {!loaded && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white text-center px-6">
            {slow ? (
              <>
                <AlertTriangle className="w-8 h-8 text-amber-500" />
                <p className="font-semibold text-gray-800">Autopilot is taking a while to load</p>
                <p className="text-sm text-gray-500 max-w-md">
                  Make sure the Autopilot app is running at <code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">{autopilotUrl}</code>.
                  In development: <code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">cd automation/server &amp;&amp; npm run dev</code> and{' '}
                  <code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">cd automation/client &amp;&amp; npm run dev</code>.
                </p>
                <button onClick={openNewTab} className="mt-1 text-sm font-semibold text-orange-600 hover:underline">
                  Try opening it in a new tab
                </button>
              </>
            ) : (
              <>
                <div className="w-8 h-8 border-[3px] border-orange-200 border-t-orange-500 rounded-full animate-spin" />
                <p className="text-sm text-gray-500">Opening Autopilot…</p>
              </>
            )}
          </div>
        )}
        <iframe
          key={nonce}
          title="AI Autopilot"
          src={ssoUrl(token)}
          onLoad={() => {
            clearTimeout(timer.current)
            setLoaded(true)
          }}
          className="w-full h-full border-0"
          allow="clipboard-write"
        />
      </div>
    </div>
  )
}

export default Autopilot
