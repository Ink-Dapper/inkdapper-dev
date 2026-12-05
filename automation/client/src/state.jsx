import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';

/** Small global app state: dry-run flag (shown in the banner everywhere). */
const Ctx = createContext({ dryRun: true, refresh: () => {} });
export const useAppState = () => useContext(Ctx);

export const AppStateProvider = ({ children }) => {
  const [dryRun, setDryRun] = useState(true);
  const refresh = useCallback(async () => {
    try {
      const r = await api.get('/app/settings');
      setDryRun(Boolean(r.settings.general.dryRun));
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  return <Ctx.Provider value={{ dryRun, setDryRun, refresh }}>{children}</Ctx.Provider>;
};
