import { useCallback, useMemo } from 'react';
import { z } from 'zod';
import { getDeferredSafeStorage } from '@/stores/utils/safeStorage';

const PROJECT_ACTIVE_SESSION_STORAGE_KEY = 'oc.sessions.activeSessionByProject';
const activeSessionByProjectSchema = z.record(z.string(), z.string().min(1).catch(''));

export function useActiveSessionByProjectStorage() {
  const safeStorage = useMemo(() => getDeferredSafeStorage(), []);
  const initialActiveSessionByProject = useMemo((): Map<string, string> => {
    try {
      const raw = safeStorage.getItem(PROJECT_ACTIVE_SESSION_STORAGE_KEY);
      if (!raw) return new Map();
      const parsed = activeSessionByProjectSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) return new Map();
      return new Map(Object.entries(parsed.data).filter(([, sessionId]) => sessionId));
    } catch {
      return new Map();
    }
  }, [safeStorage]);
  const persistActiveSessionByProject = useCallback((value: Map<string, string>) => {
    try {
      safeStorage.setItem(PROJECT_ACTIVE_SESSION_STORAGE_KEY, JSON.stringify(Object.fromEntries(value.entries())));
    } catch {
      return;
    }
  }, [safeStorage]);

  return { initialActiveSessionByProject, persistActiveSessionByProject };
}
