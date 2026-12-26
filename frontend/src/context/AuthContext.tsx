import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { LanguageCode } from '../i18n/translations';
import {
  api,
  clearSessionTokens,
  getAccessTokenSync,
  loadSessionTokens,
  resolveApiBaseUrl,
  saveActiveNeighborhoodId,
  saveSessionTokens,
  setOnSessionExpired,
} from '../services/api';
import { MembershipRole, MembershipSummary, User } from '../types';

interface AuthContextValue {
  bootstrapping: boolean;
  user: User | null;
  activeMembership: MembershipSummary | null;
  approvedMemberships: MembershipSummary[];
  isVerifiedResident: boolean;
  role: MembershipRole | null;
  language: LanguageCode;
  unreadNotifications: number;
  refreshUnreadCount: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
  setSessionFromAuth: (accessToken: string, refreshToken: string, user: User) => Promise<void>;
  selectNeighborhood: (neighborhoodId: string) => Promise<void>;
  logout: () => Promise<void>;
  lastWsEventTick: number;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [activeNeighborhoodId, setActiveNeighborhoodId] = useState<string | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [lastWsEventTick, setLastWsEventTick] = useState(0);

  const pickDefaultMembership = useCallback((u: User, preferredId: string | null) => {
    const approved = u.memberships.filter((m) => m.verification_status === 'APPROVED');
    if (preferredId && approved.some((m) => m.neighborhood_id === preferredId)) {
      return preferredId;
    }
    const primary = approved.find((m) => m.is_primary) || approved[0] || u.memberships[0];
    return primary ? primary.neighborhood_id : null;
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    if (!getAccessTokenSync()) return;
    try {
      const res = await api.listNotifications(true);
      setUnreadNotifications(res.unread_count);
    } catch {
      // ignore if unverified or offline
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getAccessTokenSync()) return null;
    try {
      const me = await api.getMe();
      setUser(me);
      const chosenId = pickDefaultMembership(me, activeNeighborhoodId);
      setActiveNeighborhoodId(chosenId);
      await saveActiveNeighborhoodId(chosenId);
      return me;
    } catch {
      return null;
    }
  }, [activeNeighborhoodId, pickDefaultMembership]);

  const setSessionFromAuth = useCallback(
    async (accessToken: string, refreshToken: string, authedUser: User) => {
      await saveSessionTokens(accessToken, refreshToken);
      const chosenId = pickDefaultMembership(authedUser, null);
      setActiveNeighborhoodId(chosenId);
      await saveActiveNeighborhoodId(chosenId);
      setUser(authedUser);
      await refreshUnreadCount();
    },
    [pickDefaultMembership, refreshUnreadCount]
  );

  const selectNeighborhood = useCallback(async (neighborhoodId: string) => {
    setActiveNeighborhoodId(neighborhoodId);
    await saveActiveNeighborhoodId(neighborhoodId);
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getAccessTokenSync()) {
        await api.logout();
      }
    } catch {
      // continue local cleanup even if backend unavailable
    }
    await clearSessionTokens();
    setUser(null);
    setActiveNeighborhoodId(null);
    setUnreadNotifications(0);
  }, []);

  useEffect(() => {
    setOnSessionExpired(() => {
      setUser(null);
      setActiveNeighborhoodId(null);
      setUnreadNotifications(0);
    });

    (async () => {
      const { accessToken, neighborhoodId } = await loadSessionTokens();
      if (accessToken) {
        try {
          const me = await api.getMe();
          setUser(me);
          const chosenId = pickDefaultMembership(me, neighborhoodId);
          setActiveNeighborhoodId(chosenId);
          await saveActiveNeighborhoodId(chosenId);
          const notifRes = await api.listNotifications(true);
          setUnreadNotifications(notifRes.unread_count);
        } catch {
          await clearSessionTokens();
        }
      }
      setBootstrapping(false);
    })();
  }, [pickDefaultMembership]);

  // Real-time WebSocket stream for messages & notifications
  useEffect(() => {
    const token = getAccessTokenSync();
    if (!user || !token) return;
    let ws: WebSocket | null = null;
    let closedByUs = false;
    try {
      const wsBase = resolveApiBaseUrl().replace(/^http/, 'ws');
      ws = new WebSocket(`${wsBase}/ws/v1/stream?token=${encodeURIComponent(token)}`);
      ws.onmessage = () => {
        setLastWsEventTick((n) => n + 1);
        refreshUnreadCount();
      };
    } catch {
      // REST polling fallback continues smoothly
    }
    return () => {
      closedByUs = true;
      if (ws && closedByUs) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };
  }, [user, refreshUnreadCount]);

  const approvedMemberships = useMemo(
    () => (user ? user.memberships.filter((m) => m.verification_status === 'APPROVED') : []),
    [user]
  );

  const activeMembership = useMemo(() => {
    if (!user) return null;
    return (
      approvedMemberships.find((m) => m.neighborhood_id === activeNeighborhoodId) ||
      approvedMemberships[0] ||
      user.memberships[0] ||
      null
    );
  }, [user, approvedMemberships, activeNeighborhoodId]);

  const isVerifiedResident = Boolean(
    activeMembership && activeMembership.verification_status === 'APPROVED'
  );
  const role: MembershipRole | null = isVerifiedResident && activeMembership ? activeMembership.role : null;
  const language: LanguageCode = (user?.preferences?.language || user?.preferred_language || 'en') as LanguageCode;

  return (
    <AuthContext.Provider
      value={{
        bootstrapping,
        user,
        activeMembership,
        approvedMemberships,
        isVerifiedResident,
        role,
        language,
        unreadNotifications,
        refreshUnreadCount,
        refreshUser,
        setSessionFromAuth,
        selectNeighborhood,
        logout,
        lastWsEventTick,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
