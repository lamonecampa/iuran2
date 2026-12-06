import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { LandingView } from './components/LandingView';
import { PortalAuthView } from './components/PortalAuthView';
import { ResidentDashboard } from './components/ResidentDashboard';
import { clearAuthToken, smrApi } from './lib/api';
import type { AuthUser, SyncStatusResponse, UserRole } from './types/smr';

type AppView = 'landing' | 'auth' | 'dashboard';

export default function App() {
  const [view, setView] = useState<AppView>('landing');
  const [roleHint, setRoleHint] = useState<UserRole | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatusResponse | null>(null);
  const [liveSyncTick, setLiveSyncTick] = useState(0);

  const refreshSyncStatus = useCallback(async () => {
    try {
      const status = await smrApi.getSyncStatus();
      setSyncStatus(status);
    } catch {
      // ignore transient status poll error
    }
  }, []);

  useEffect(() => {
    void refreshSyncStatus();
  }, [refreshSyncStatus]);

  useEffect(() => {
    const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\\/$/, '');
    const es = new EventSource(`${apiBaseUrl}/api/events`);
    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'sync') {
          setLiveSyncTick((t) => t + 1);
          void refreshSyncStatus();
        }
      } catch {
        // ignore malformed event payload
      }
    };
    return () => {
      es.close();
    };
  }, [refreshSyncStatus]);

  async function handleSignOut() {
    try {
      await smrApi.logout();
    } catch {
      // ignore
    }
    clearAuthToken();
    setUser(null);
    setView('auth');
  }

  function handleAuthenticated(authenticatedUser: AuthUser) {
    setUser(authenticatedUser);
    setView('dashboard');
  }

  function handleOpenPortal(nextRoleHint?: UserRole) {
    setRoleHint(nextRoleHint ?? null);
    setView('auth');
  }

  if (view === 'dashboard' && user) {
    if (user.role === 'SUPER_ADMIN') {
      return (
        <AdminDashboard
          syncStatus={syncStatus}
          liveSyncTick={liveSyncTick}
          onRefreshStatus={refreshSyncStatus}
          onSignOut={() => void handleSignOut()}
        />
      );
    }
    return (
      <ResidentDashboard
        syncStatus={syncStatus}
        liveSyncTick={liveSyncTick}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  if (view === 'auth') {
    return (
      <PortalAuthView
        syncStatus={syncStatus}
        roleHint={roleHint}
        onBackHome={() => setView('landing')}
        onRefreshStatus={refreshSyncStatus}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return <LandingView syncStatus={syncStatus} onOpenPortal={handleOpenPortal} />;
}
