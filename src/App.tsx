import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  DEFAULT_INSTRUCTIONS,
  DEFAULT_REQUIREMENTS,
  type StaffRoleId,
} from './shared/roles.ts';
import type { PortalConfig } from './shared/types.ts';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { ApplicationWizard } from './components/ApplicationWizard.tsx';
import { LegalPages } from './components/LegalPages.tsx';
import { PortalFooter } from './components/PortalFooter.tsx';
import { PortalHeader, type AppView } from './components/PortalHeader.tsx';
import { PortalLanding } from './components/PortalLanding.tsx';
import { ToastProvider } from './components/Toast.tsx';

const FALLBACK_PORTAL_CONFIG: PortalConfig = {
  isRecruitmentOpen: true,
  rolesEnabled: {
    VC_MODERATOR: true,
    TICKET_SUPPORT: true,
    CHAT_MODERATOR: true,
  },
  requirements: DEFAULT_REQUIREMENTS,
  instructions: DEFAULT_INSTRUCTIONS,
  updatedAt: new Date().toISOString(),
};

function PortalShell() {
  const [view, setView] = useState<AppView>('portal');
  const [portalConfig, setPortalConfig] = useState<PortalConfig>(FALLBACK_PORTAL_CONFIG);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [preselectedRole, setPreselectedRole] = useState<StaffRoleId | undefined>(undefined);
  const [termsAgreed, setTermsAgreed] = useState(false);

  const loadPortalConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/portal');
      if (res.ok) {
        const data = (await res.json()) as PortalConfig;
        setPortalConfig(data);
      }
    } catch {
      // Keep fallback defaults on transient load error
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  useEffect(() => {
    void loadPortalConfig();
  }, [loadPortalConfig]);

  const handleNavigate = (nextView: AppView, sectionId?: string) => {
    setView(nextView);
    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleStartApplication = (role?: StaffRoleId) => {
    setPreselectedRole(role);
    setView('apply');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#1e1f22] text-white">
      <PortalHeader
        currentView={view}
        isRecruitmentOpen={portalConfig.isRecruitmentOpen}
        onNavigate={handleNavigate}
      />

      <main className="flex-1">
        {loadingConfig && view === 'portal' ? (
          <div className="mx-auto max-w-6xl px-4 py-24 text-center">
            <Loader2 className="w-7 h-7 animate-spin text-[#5865f2] mx-auto" />
          </div>
        ) : view === 'portal' ? (
          <PortalLanding
            portalConfig={portalConfig}
            termsAgreed={termsAgreed}
            onTermsAgreedChange={setTermsAgreed}
            onStartApplication={handleStartApplication}
            onNavigate={handleNavigate}
          />
        ) : view === 'apply' ? (
          <ApplicationWizard
            portalConfig={portalConfig}
            initialRole={preselectedRole}
            termsAgreedFromLanding={termsAgreed}
            onSyncTermsAgreed={setTermsAgreed}
            onExitToPortal={() => handleNavigate('portal')}
          />
        ) : view === 'admin' ? (
          <AdminDashboard
            onPortalConfigChanged={() => void loadPortalConfig()}
            onExitToPortal={() => handleNavigate('portal')}
          />
        ) : (
          <LegalPages page={view} onNavigate={handleNavigate} />
        )}
      </main>

      <PortalFooter onNavigate={handleNavigate} />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <PortalShell />
    </ToastProvider>
  );
}
