import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { api, session } from '../api';
import { Spinner } from '../components/ui';

/**
 * Admin panel → Autopilot single sign-on.
 * The admin opens /sso#token=<admin token>&to=/path. The token travels in the
 * URL fragment (never sent to any server log) and is exchanged for an
 * Autopilot session after the Ink Dapper backend confirms it.
 */
export default function Sso() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  // Read the fragment once (survives StrictMode's double effect run)
  const [params] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = params.get('token');
    const to = params.get('to') || '/';
    window.history.replaceState(null, '', window.location.pathname); // drop the token from the URL

    if (!token) {
      if (session.get()) navigate(to, { replace: true });
      else navigate('/login', { replace: true });
      return;
    }
    api
      .post('/auth/sso', { token })
      .then((r) => {
        session.set(r.session);
        navigate(to.startsWith('/') ? to : '/', { replace: true });
      })
      .catch((err) => setError(err.message));
  }, [navigate, params]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 px-4 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500">
        <Zap className="h-6 w-6 text-white" fill="white" />
      </div>
      {error ? (
        <>
          <p className="max-w-sm text-sm text-red-600">{error}</p>
          <a href="/login" className="text-sm font-semibold text-orange-600 underline">
            Sign in manually
          </a>
        </>
      ) : (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Spinner /> Connecting to Autopilot…
        </div>
      )}
    </div>
  );
}
