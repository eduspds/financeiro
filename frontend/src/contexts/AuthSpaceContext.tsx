'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  authApi,
  canEditSpaceRole,
  getStoredDevUser,
  setStoredDevUser,
  spacesApi,
} from '@/lib/api';
import {
  getLocalTodayIso,
  parseIsoDate,
  shiftIsoDate,
  type CalendarViewMode,
} from '@/lib/calendar';
import {
  getFirebaseAuth,
  signInWithGooglePopup,
  signOutFirebase,
} from '@/lib/firebase';
import type { AuthMeResponse, SpaceRole, SpaceSummary } from '@/types/finance';

const ACTIVE_SPACE_STORAGE_KEY = 'financeiro_active_space_id';
const SIMPLE_VIEW_PREFS_KEY = 'financeiro_simple_view_prefs';

function readSimpleViewPrefs(): Record<string, boolean> {
  if (typeof window === 'undefined') {
    return {};
  }
  const raw = window.localStorage.getItem(SIMPLE_VIEW_PREFS_KEY);
  if (!raw) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed === 'object' && parsed !== null) {
      return parsed as Record<string, boolean>;
    }
    return {};
  } catch {
    return {};
  }
}

function writeSimpleViewPrefs(prefs: Record<string, boolean>): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem(SIMPLE_VIEW_PREFS_KEY, JSON.stringify(prefs));
}

interface AuthSpaceContextValue {
  user: AuthMeResponse | null;
  isHydrated: boolean;
  isLoadingAuth: boolean;
  authError: string | null;
  spaces: SpaceSummary[];
  activeSpace: SpaceSummary | null;
  activeSpaceId: string | null;
  myRole: SpaceRole | null;
  canEdit: boolean;
  simpleView: boolean;
  toggleSimpleView: () => void;
  selectedDate: string;
  selectedYear: number;
  selectedMonth: number;
  selectDate: (isoDate: string) => void;
  goToToday: () => void;
  shiftCalendarPeriod: (mode: CalendarViewMode, delta: -1 | 1) => void;
  goToPreviousMonth: () => void;
  goToNextMonth: () => void;
  selectSpace: (spaceId: string) => void;
  refreshSession: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithDevUser: (email: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthSpaceContext = createContext<AuthSpaceContextValue | undefined>(
  undefined,
);

export function AuthSpaceProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthMeResponse | null>(null);
  const [spaces, setSpaces] = useState<SpaceSummary[]>([]);
  const [activeSpaceIdState, setActiveSpaceIdState] = useState<string | null>(
    null,
  );
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [simpleViewPrefs, setSimpleViewPrefs] = useState<
    Record<string, boolean>
  >({});

  const [selectedDate, setSelectedDate] = useState<string>('2026-01-01');
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(1);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) {
        return;
      }
      const todayIso = getLocalTodayIso();
      const parsed = parseIsoDate(todayIso);
      setSelectedDate(todayIso);
      setSelectedYear(parsed.year);
      setSelectedMonth(parsed.month);
      setIsHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const loadAuthenticatedState = useCallback(async () => {
    const [me, userSpaces] = await Promise.all([
      authApi.getMe(),
      spacesApi.list(),
    ]);

    setSimpleViewPrefs(readSimpleViewPrefs());
    setUser(me);
    setSpaces(userSpaces);
    setAuthError(null);

    const savedSpaceId =
      typeof window !== 'undefined'
        ? window.localStorage.getItem(ACTIVE_SPACE_STORAGE_KEY)
        : null;

    const matchedSpace =
      userSpaces.find((space) => space.id === savedSpaceId) ??
      userSpaces[0] ??
      null;

    const nextSpaceId = matchedSpace ? matchedSpace.id : null;
    setActiveSpaceIdState(nextSpaceId);

    if (typeof window !== 'undefined') {
      if (nextSpaceId) {
        window.localStorage.setItem(ACTIVE_SPACE_STORAGE_KEY, nextSpaceId);
      } else {
        window.localStorage.removeItem(ACTIVE_SPACE_STORAGE_KEY);
      }
    }
  }, []);

  const clearSessionState = useCallback(() => {
    setUser(null);
    setSpaces([]);
    setActiveSpaceIdState(null);
  }, []);

  useEffect(() => {
    let active = true;
    const auth = getFirebaseAuth();

    async function bootstrap() {
      const hasFirebaseUser = Boolean(auth?.currentUser);
      const hasDevUser = Boolean(getStoredDevUser());

      if (!hasFirebaseUser && !hasDevUser) {
        if (active) {
          clearSessionState();
          setIsLoadingAuth(false);
        }
        return;
      }

      try {
        await loadAuthenticatedState();
      } catch (err) {
        if (active) {
          setStoredDevUser(null);
          clearSessionState();
          setAuthError(
            err instanceof Error
              ? err.message
              : 'Não foi possível validar sua sessão.',
          );
        }
      } finally {
        if (active) {
          setIsLoadingAuth(false);
        }
      }
    }

    if (!auth) {
      void bootstrap();
      return () => {
        active = false;
      };
    }

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (!active) {
        return;
      }
      if (firebaseUser || getStoredDevUser()) {
        setIsLoadingAuth(true);
        void loadAuthenticatedState()
          .catch((err) => {
            if (!active) {
              return;
            }
            setStoredDevUser(null);
            clearSessionState();
            setAuthError(
              err instanceof Error
                ? err.message
                : 'Não foi possível validar sua sessão.',
            );
          })
          .finally(() => {
            if (active) {
              setIsLoadingAuth(false);
            }
          });
      } else {
        clearSessionState();
        setIsLoadingAuth(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [clearSessionState, loadAuthenticatedState]);

  const selectSpace = useCallback((spaceId: string) => {
    setActiveSpaceIdState(spaceId);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ACTIVE_SPACE_STORAGE_KEY, spaceId);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    await loadAuthenticatedState();
  }, [loadAuthenticatedState]);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    setStoredDevUser(null);
    await signInWithGooglePopup();
    await loadAuthenticatedState();
  }, [loadAuthenticatedState]);

  const loginWithDevUser = useCallback(
    async (email: string, name?: string) => {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail) {
        throw new Error('Informe um e-mail válido para continuar.');
      }

      setAuthError(null);
      await signOutFirebase();
      setStoredDevUser({ email: normalizedEmail, name });

      try {
        await loadAuthenticatedState();
      } catch (err) {
        setStoredDevUser(null);
        clearSessionState();
        throw err;
      }
    },
    [clearSessionState, loadAuthenticatedState],
  );

  const logout = useCallback(async () => {
    setStoredDevUser(null);
    await signOutFirebase();
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(ACTIVE_SPACE_STORAGE_KEY);
    }
    clearSessionState();
    setAuthError(null);
  }, [clearSessionState]);

  const activeSpace = useMemo(() => {
    if (!activeSpaceIdState) {
      return spaces[0] ?? null;
    }
    return (
      spaces.find((space) => space.id === activeSpaceIdState) ??
      spaces[0] ??
      null
    );
  }, [activeSpaceIdState, spaces]);

  const activeSpaceId = activeSpace?.id ?? null;
  const myRole: SpaceRole | null = activeSpace?.myRole ?? null;
  const canEdit = canEditSpaceRole(myRole);

  const simpleView = useMemo(() => {
    if (!activeSpace) {
      return false;
    }
    if (activeSpace.id in simpleViewPrefs) {
      return simpleViewPrefs[activeSpace.id];
    }
    return activeSpace.myRole === 'VIEWER';
  }, [activeSpace, simpleViewPrefs]);

  const toggleSimpleView = useCallback(() => {
    if (!activeSpace) {
      return;
    }
    setSimpleViewPrefs((prev) => {
      const current =
        activeSpace.id in prev
          ? prev[activeSpace.id]
          : activeSpace.myRole === 'VIEWER';
      const next = { ...prev, [activeSpace.id]: !current };
      writeSimpleViewPrefs(next);
      return next;
    });
  }, [activeSpace]);

  const selectDate = useCallback((isoDate: string) => {
    const parsed = parseIsoDate(isoDate);
    setSelectedDate(isoDate);
    setSelectedYear(parsed.year);
    setSelectedMonth(parsed.month);
  }, []);

  const goToToday = useCallback(() => {
    selectDate(getLocalTodayIso());
  }, [selectDate]);

  const shiftCalendarPeriod = useCallback(
    (mode: CalendarViewMode, delta: -1 | 1) => {
      const nextIso = shiftIsoDate(selectedDate, mode, delta);
      selectDate(nextIso);
    },
    [selectDate, selectedDate],
  );

  const goToPreviousMonth = useCallback(() => {
    shiftCalendarPeriod('MONTH', -1);
  }, [shiftCalendarPeriod]);

  const goToNextMonth = useCallback(() => {
    shiftCalendarPeriod('MONTH', 1);
  }, [shiftCalendarPeriod]);

  const value = useMemo<AuthSpaceContextValue>(
    () => ({
      user,
      isHydrated,
      isLoadingAuth,
      authError,
      spaces,
      activeSpace,
      activeSpaceId,
      myRole,
      canEdit,
      simpleView,
      toggleSimpleView,
      selectedDate,
      selectedYear,
      selectedMonth,
      selectDate,
      goToToday,
      shiftCalendarPeriod,
      goToPreviousMonth,
      goToNextMonth,
      selectSpace,
      refreshSession,
      loginWithGoogle,
      loginWithDevUser,
      logout,
    }),
    [
      user,
      isHydrated,
      isLoadingAuth,
      authError,
      spaces,
      activeSpace,
      activeSpaceId,
      myRole,
      canEdit,
      simpleView,
      toggleSimpleView,
      selectedDate,
      selectedYear,
      selectedMonth,
      selectDate,
      goToToday,
      shiftCalendarPeriod,
      goToPreviousMonth,
      goToNextMonth,
      selectSpace,
      refreshSession,
      loginWithGoogle,
      loginWithDevUser,
      logout,
    ],
  );

  return (
    <AuthSpaceContext.Provider value={value}>
      {children}
    </AuthSpaceContext.Provider>
  );
}

export function useAuthSpace(): AuthSpaceContextValue {
  const context = useContext(AuthSpaceContext);
  if (!context) {
    throw new Error(
      'useAuthSpace precisa ser usado dentro de AuthSpaceProvider.',
    );
  }
  return context;
}
