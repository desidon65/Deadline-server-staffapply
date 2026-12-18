import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import {
  APPLICATION_STATUSES,
  getRecommendationTier,
  STAFF_ROLES,
  STAFF_ROLE_LIST,
  type ApplicationStatus,
  type StaffRoleId,
} from '../shared/roles.ts';
import type {
  AdminApplicationDetail,
  AdminApplicationRow,
  AdminOverviewSummary,
  AdminProfile,
  AdminSettingsPayload,
  AdminUserRecord,
} from '../shared/types.ts';
import { useToast } from './Toast.tsx';

interface AdminDashboardProps {
  onPortalConfigChanged: () => void;
  onExitToPortal: () => void;
}

type AdminTab = 'applications' | 'controls';

const STATUS_STYLE: Record<ApplicationStatus, string> = {
  Pending: 'text-[#f0b232]',
  'Under Review': 'text-[#949cf7]',
  Shortlisted: 'text-[#00a8fc]',
  Accepted: 'text-[#23a559]',
  Declined: 'text-[#f23f42]',
};

export function AdminDashboard({
  onPortalConfigChanged,
  onExitToPortal,
}: AdminDashboardProps) {
  const { notify } = useToast();

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('applications');

  // Overview & Applications State
  const [summary, setSummary] = useState<AdminOverviewSummary | null>(null);
  const [applications, setApplications] = useState<AdminApplicationRow[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');

  // Selected Application Detail
  const [selectedAppId, setSelectedAppId] = useState<number | null>(null);
  const [detail, setDetail] = useState<AdminApplicationDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Evaluation Form State
  const [writtenEdits, setWrittenEdits] = useState<
    Record<number, { marksAwarded: number; adminComment: string }>
  >({});
  const [privateNotes, setPrivateNotes] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [savingEval, setSavingEval] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Recruitment Settings & Admins State
  const [settings, setSettings] = useState<AdminSettingsPayload | null>(null);
  const [adminList, setAdminList] = useState<AdminUserRecord[]>([]);
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [requirementsText, setRequirementsText] = useState('');
  const [instructionsText, setInstructionsText] = useState('');
  const [webhookInput, setWebhookInput] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [addingAdmin, setAddingAdmin] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setAdminProfile(null);
        setAuthError('');
      }
    });
    return unsub;
  }, []);

  const verifyAdminSession = useCallback(async () => {
    if (!firebaseUser) return;
    setAuthError('');
    try {
      const res = await authFetch('/api/admin/me');
      const data = await res.json();
      if (!res.ok) {
        setAdminProfile(null);
        setAuthError(data.error || 'Access denied.');
        return;
      }
      setAdminProfile(data.admin);
    } catch (err) {
      setAdminProfile(null);
      setAuthError(
        err instanceof Error ? err.message : 'Unable to verify administrator session.',
      );
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (authReady && firebaseUser) {
      void verifyAdminSession();
    }
  }, [authReady, firebaseUser, verifyAdminSession]);

  const loadDashboardData = useCallback(async () => {
    if (!adminProfile) return;
    setLoadingList(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (roleFilter) params.set('role', roleFilter);
      if (statusFilter) params.set('status', statusFilter);

      const [overviewRes, appsRes] = await Promise.all([
        authFetch('/api/admin/overview'),
        authFetch(`/api/admin/applications?${params.toString()}`),
      ]);

      const overviewData = await overviewRes.json();
      const appsData = await appsRes.json();

      if (overviewRes.ok) {
        setSummary(overviewData.summary);
      }
      if (appsRes.ok) {
        setApplications(appsData.applications || []);
      }
    } catch {
      notify('Failed to refresh applications list.', 'error');
    } finally {
      setLoadingList(false);
    }
  }, [adminProfile, searchQuery, roleFilter, statusFilter, notify]);

  useEffect(() => {
    if (adminProfile) {
      void loadDashboardData();
    }
  }, [adminProfile, loadDashboardData]);

  const loadSettingsData = useCallback(async () => {
    if (!adminProfile) return;
    setLoadingSettings(true);
    try {
      const res = await authFetch('/api/admin/settings');
      const data = await res.json();
      if (res.ok && data.settings) {
        setSettings(data.settings);
        setRequirementsText((data.settings.requirements || []).join('\n'));
        setInstructionsText(data.settings.instructions || '');
        setAdminList(data.admins || []);
      }
    } catch {
      notify('Failed to load recruitment settings.', 'error');
    } finally {
      setLoadingSettings(false);
    }
  }, [adminProfile, notify]);

  useEffect(() => {
    if (adminProfile && activeTab === 'controls') {
      void loadSettingsData();
    }
  }, [adminProfile, activeTab, loadSettingsData]);

  const openApplicationDetail = async (id: number) => {
    setSelectedAppId(id);
    setLoadingDetail(true);
    setDetail(null);
    setStatusNote('');
    try {
      const res = await authFetch(`/api/admin/applications/${id}`);
      const data = (await res.json()) as AdminApplicationDetail & { error?: string };
      if (!res.ok) {
        notify(data.error || 'Unable to load application details.', 'error');
        setSelectedAppId(null);
        return;
      }
      setDetail(data);
      const map: Record<number, { marksAwarded: number; adminComment: string }> = {};
      for (const w of data.writtenResponses) {
        map[w.responseId] = {
          marksAwarded: w.marksAwarded,
          adminComment: w.adminComment || '',
        };
      }
      setWrittenEdits(map);
      setPrivateNotes(data.evaluation?.privateNotes || '');
    } catch {
      notify('Network error loading application detail.', 'error');
      setSelectedAppId(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveEvaluation = async () => {
    if (!detail) return;
    setSavingEval(true);
    try {
      const writtenGrades = Object.entries(writtenEdits).map(([responseId, val]) => ({
        responseId: Number(responseId),
        marksAwarded: val.marksAwarded,
        adminComment: val.adminComment,
      }));
      const res = await authFetch(
        `/api/admin/applications/${detail.application.id}/evaluate`,
        {
          method: 'PATCH',
          body: JSON.stringify({ writtenGrades, privateNotes }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Failed to save grades.', 'error');
        return;
      }
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              application: data.application,
              evaluation: data.evaluation,
            }
          : prev,
      );
      notify('Written grades and staff evaluation saved.', 'success');
      void loadDashboardData();
    } catch {
      notify('Network error while saving evaluation.', 'error');
    } finally {
      setSavingEval(false);
    }
  };

  const handleUpdateStatus = async (newStatus: ApplicationStatus) => {
    if (!detail) return;
    setUpdatingStatus(true);
    try {
      const res = await authFetch(
        `/api/admin/applications/${detail.application.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: newStatus,
            note: statusNote.trim(),
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Failed to update status.', 'error');
        return;
      }
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              application: data.application,
              statusHistory: data.statusHistory,
            }
          : prev,
      );
      setStatusNote('');
      notify(`Application marked as ${newStatus}.`, 'success');
      void loadDashboardData();
    } catch {
      notify('Network error updating status.', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const params = new URLSearchParams();
      if (roleFilter) params.set('role', roleFilter);
      if (statusFilter) params.set('status', statusFilter);

      const res = await authFetch(
        `/api/admin/applications/export/csv?${params.toString()}`,
      );
      if (!res.ok) {
        notify('Failed to export CSV.', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `deadline-indian-applications-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      notify('Applications CSV downloaded.', 'success');
    } catch {
      notify('Unable to export applications CSV.', 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleSaveSettings = async (overridePatch?: Partial<AdminSettingsPayload>) => {
    if (!settings) return;
    setSavingSettings(true);
    try {
      const reqLines = requirementsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const payload: Record<string, unknown> = {
        isRecruitmentOpen:
          overridePatch?.isRecruitmentOpen ?? settings.isRecruitmentOpen,
        vcModEnabled: overridePatch?.vcModEnabled ?? settings.vcModEnabled,
        ticketSupportEnabled:
          overridePatch?.ticketSupportEnabled ?? settings.ticketSupportEnabled,
        chatModEnabled: overridePatch?.chatModEnabled ?? settings.chatModEnabled,
        requirements: reqLines,
        instructions: instructionsText.trim(),
      };

      if (webhookInput.trim()) {
        payload['discordWebhookUrl'] = webhookInput.trim();
      }

      const res = await authFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Failed to save recruitment settings.', 'error');
        return;
      }
      setSettings(data.settings);
      setWebhookInput('');
      onPortalConfigChanged();
      notify('Recruitment controls updated.', 'success');
    } catch {
      notify('Network error saving settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleClearWebhook = async () => {
    setSavingSettings(true);
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ discordWebhookUrl: '' }),
      });
      const data = await res.json();
      if (res.ok) {
        setSettings(data.settings);
        setWebhookInput('');
        notify('Discord Webhook URL cleared.', 'info');
      }
    } catch {
      notify('Failed to clear webhook URL.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestWebhook = async () => {
    setTestingWebhook(true);
    try {
      const res = await authFetch('/api/admin/settings/test-webhook', {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Webhook test failed.', 'error');
        return;
      }
      notify('Test notification sent to Discord!', 'success');
    } catch {
      notify('Unable to reach Discord webhook endpoint.', 'error');
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminEmail.trim()) return;
    setAddingAdmin(true);
    try {
      const res = await authFetch('/api/admin/admins', {
        method: 'POST',
        body: JSON.stringify({
          email: newAdminEmail.trim(),
          displayName: newAdminName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Unable to add admin.', 'error');
        return;
      }
      setNewAdminEmail('');
      setNewAdminName('');
      notify(`Authorized admin ${data.admin.email}.`, 'success');
      void loadSettingsData();
    } catch {
      notify('Failed to add administrator.', 'error');
    } finally {
      setAddingAdmin(false);
    }
  };

  const handleToggleAdminActive = async (admin: AdminUserRecord) => {
    try {
      const res = await authFetch(`/api/admin/admins/${admin.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !admin.isActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Unable to update admin.', 'error');
        return;
      }
      setAdminList((prev) =>
        prev.map((a) => (a.id === admin.id ? data.admin : a)),
      );
      notify(
        `${admin.email} ${data.admin.isActive ? 'activated' : 'deactivated'}.`,
        'info',
      );
    } catch {
      notify('Failed to update administrator status.', 'error');
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  // =========================================================================
  // AUTH GATE SCREENS
  // =========================================================================

  if (!authReady) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center space-y-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#5865f2] mx-auto" />
        <p className="text-sm text-[#b5bac1]">Checking staff authentication...</p>
      </div>
    );
  }

  if (!firebaseUser || !adminProfile) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 sm:px-6">
        <button
          type="button"
          onClick={onExitToPortal}
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-[#b5bac1] hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Public Portal
        </button>

        <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#313338] border border-white/8 text-[#5865f2]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-white">
                Staff Admin Dashboard
              </h1>
              <p className="text-xs text-[#b5bac1]">
                Deadline | Indian · Authorized Administrators Only
              </p>
            </div>
          </div>

          <p className="text-sm text-[#b5bac1] leading-relaxed">
            Sign in with your authorized Google account to review applications, inspect answer keys, grade written responses, manage recruitment status, and configure Discord webhooks.
          </p>

          {authError && (
            <div className="rounded-lg border border-[#f23f42]/40 bg-[#2c1d20] p-3.5 text-sm text-white flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-[#f23f42] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>{authError}</p>
                {firebaseUser && (
                  <p className="text-xs text-[#b5bac1]">
                    Signed in as: <span className="font-mono">{firebaseUser.email}</span>
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3">
            {!firebaseUser ? (
              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleSignIn}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#5865f2] px-5 py-3 text-sm font-semibold text-white hover:bg-[#4752c4] disabled:opacity-50 transition-colors"
              >
                {signingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    Sign in with Google
                  </>
                )}
              </button>
            ) : (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => void verifyAdminSession()}
                  className="flex-1 rounded-lg bg-[#5865f2] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4752c4] transition-colors"
                >
                  Retry Access Check
                </button>
                <button
                  type="button"
                  onClick={() => void logOut()}
                  className="rounded-lg border border-white/10 bg-[#313338] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#3a3c42] transition-colors"
                >
                  Switch Account
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Live written score sum in detail modal
  const liveWrittenSum = detail
    ? Object.values(writtenEdits).reduce((sum, item) => sum + (item.marksAwarded || 0), 0)
    : 0;
  const liveTotalScore = detail ? detail.application.mcqScore + liveWrittenSum : 0;
  const liveRecommendationTier = getRecommendationTier(liveTotalScore);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-8">
      {/* Top Admin Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-white/8 pb-5">
        <div>
          <p className="text-xs font-medium text-[#b5bac1]">
            Deadline | Indian · {adminProfile.role === 'super_admin' ? 'Lead Admin' : 'Staff Admin'} ·{' '}
            <span className="font-mono">{adminProfile.email}</span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            Staff Recruitment Admin Console
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#2b2d31] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('applications')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'applications'
                  ? 'bg-[#5865f2] text-white'
                  : 'text-[#b5bac1] hover:text-white'
              }`}
            >
              Applications
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('controls')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'controls'
                  ? 'bg-[#5865f2] text-white'
                  : 'text-[#b5bac1] hover:text-white'
              }`}
            >
              Recruitment Controls
            </button>
          </div>

          <button
            type="button"
            onClick={() => void logOut()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#2b2d31] px-3.5 py-2 text-xs font-semibold text-[#b5bac1] hover:text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* =================================================================
          TAB 1: APPLICATIONS OVERVIEW & MANAGEMENT
      ================================================================= */}
      {activeTab === 'applications' && (
        <div className="space-y-6">
          {/* KPI Summary Strip */}
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { label: 'Total', value: summary.total, tone: 'text-white' },
                { label: 'VC Mod', value: summary.vcModerator, tone: 'text-[#dee0fc]' },
                { label: 'Ticket Support', value: summary.ticketSupport, tone: 'text-[#dee0fc]' },
                { label: 'Chat Mod', value: summary.chatModerator, tone: 'text-[#dee0fc]' },
                { label: 'Pending', value: summary.pending, tone: 'text-[#f0b232]' },
                { label: 'Accepted', value: summary.accepted, tone: 'text-[#23a559]' },
                { label: 'Declined', value: summary.declined, tone: 'text-[#f23f42]' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-white/8 bg-[#2b2d31] px-4 py-3.5"
                >
                  <p className="text-xs text-[#b5bac1] truncate">{stat.label}</p>
                  <p
                    className={`font-mono tabular-nums text-2xl font-bold mt-1 ${stat.tone}`}
                  >
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Filter & Action Toolbar */}
          <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-[#80848e] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search username, Discord ID, or Reference ID..."
                  className="w-full rounded-lg border border-white/10 bg-[#1e1f22] pl-9 pr-3 py-2 text-sm text-white placeholder:text-[#6d6f78] focus:border-[#5865f2] focus:outline-none"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                aria-label="Filter by staff position"
                className="rounded-lg border border-white/10 bg-[#1e1f22] px-3 py-2 text-sm text-white focus:border-[#5865f2] focus:outline-none"
              >
                <option value="">All Positions</option>
                {STAFF_ROLE_LIST.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="rounded-lg border border-white/10 bg-[#1e1f22] px-3 py-2 text-sm text-white focus:border-[#5865f2] focus:outline-none"
              >
                <option value="">All Statuses</option>
                {APPLICATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void loadDashboardData()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#313338] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3a3c42] transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>

              <button
                type="button"
                disabled={exportingCsv}
                onClick={() => void handleExportCsv()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#5865f2] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4752c4] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {exportingCsv ? 'Exporting...' : 'Export CSV'}
              </button>
            </div>
          </div>

          {/* Applications Data Table */}
          <div className="rounded-xl border border-white/8 bg-[#2b2d31] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/8 bg-[#313338]/70 text-xs font-semibold text-[#b5bac1]">
                    <th className="px-4 py-3">Reference ID</th>
                    <th className="px-4 py-3">Applicant</th>
                    <th className="px-4 py-3">Position</th>
                    <th className="px-4 py-3 text-right">MCQ</th>
                    <th className="px-4 py-3 text-right">Written</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Submitted</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6 text-sm">
                  {loadingList ? (
                    Array.from({ length: 4 }).map((_, idx) => (
                      <tr key={idx}>
                        <td colSpan={9} className="px-4 py-4">
                          <div className="h-5 w-full animate-pulse rounded bg-[#313338]" />
                        </td>
                      </tr>
                    ))
                  ) : applications.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-6 py-12 text-center text-sm text-[#b5bac1]">
                        No staff applications match the current filters yet.
                      </td>
                    </tr>
                  ) : (
                    applications.map((row) => (
                      <tr
                        key={row.id}
                        className="hover:bg-[#313338]/60 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-white whitespace-nowrap">
                          {row.referenceId}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-white">{row.discordUsername}</p>
                          <p className="font-mono text-xs text-[#80848e]">
                            {row.discordUserId}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-[#dbdee1] whitespace-nowrap">
                          {STAFF_ROLES[row.role]?.title || row.role}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-white whitespace-nowrap">
                          {row.mcqScore}/25
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#b5bac1] whitespace-nowrap">
                          {row.writtenScore}/25
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <span className="font-mono tabular-nums font-semibold text-white">
                            {row.totalScore}/50
                          </span>
                          <p className="text-[11px] text-[#80848e]">
                            {row.recommendationTier || getRecommendationTier(row.totalScore)}
                          </p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`text-xs font-semibold ${
                              STATUS_STYLE[row.status] || 'text-white'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-xs text-[#b5bac1] whitespace-nowrap">
                          {new Date(row.submittedAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void openApplicationDetail(row.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#313338] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5865f2] hover:border-[#5865f2] transition-colors"
                          >
                            Review
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          TAB 2: RECRUITMENT CONTROLS & ADMIN ACCESS
      ================================================================= */}
      {activeTab === 'controls' && (
        <div className="space-y-6">
          {loadingSettings || !settings ? (
            <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-12 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#5865f2] mx-auto" />
            </div>
          ) : (
            <>
              {/* Master Recruitment Switch + Per-Role Toggles */}
              <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 space-y-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-white/8 pb-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      Recruitment Availability
                    </h2>
                    <p className="text-xs text-[#b5bac1]">
                      Open or close recruitment globally, or toggle individual staff positions.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() =>
                      void handleSaveSettings({
                        isRecruitmentOpen: !settings.isRecruitmentOpen,
                      })
                    }
                    className={`rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                      settings.isRecruitmentOpen
                        ? 'bg-[#23a559] hover:bg-[#1e8e4c]'
                        : 'bg-[#f23f42] hover:bg-[#d83538]'
                    }`}
                  >
                    {settings.isRecruitmentOpen
                      ? 'Recruitment: OPEN (Click to Close)'
                      : 'Recruitment: CLOSED (Click to Open)'}
                  </button>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  {(
                    [
                      {
                        key: 'vcModEnabled',
                        role: 'VC_MODERATOR',
                        enabled: settings.vcModEnabled,
                      },
                      {
                        key: 'ticketSupportEnabled',
                        role: 'TICKET_SUPPORT',
                        enabled: settings.ticketSupportEnabled,
                      },
                      {
                        key: 'chatModEnabled',
                        role: 'CHAT_MODERATOR',
                        enabled: settings.chatModEnabled,
                      },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.key}
                      className="rounded-xl border border-white/8 bg-[#313338] p-4 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {STAFF_ROLES[item.role as StaffRoleId].title}
                        </p>
                        <p
                          className={`text-xs mt-0.5 ${
                            item.enabled ? 'text-[#23a559]' : 'text-[#f23f42]'
                          }`}
                        >
                          {item.enabled ? 'Enabled' : 'Disabled'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={savingSettings}
                        onClick={() =>
                          void handleSaveSettings({ [item.key]: !item.enabled })
                        }
                        className="rounded-lg border border-white/10 bg-[#1e1f22] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2b2d31] transition-colors"
                      >
                        {item.enabled ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Requirements, Instructions & Discord Webhook */}
              <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 space-y-6">
                <h2 className="font-display text-lg font-bold text-white border-b border-white/8 pb-3">
                  Requirements, Instructions &amp; Discord Webhook
                </h2>

                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="space-y-2">
                    <label
                      htmlFor="admin-requirements"
                      className="block text-xs font-semibold text-[#b5bac1]"
                    >
                      Staff Requirements (One per line)
                    </label>
                    <textarea
                      id="admin-requirements"
                      rows={8}
                      value={requirementsText}
                      onChange={(e) => setRequirementsText(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#1e1f22] p-3.5 text-sm text-white focus:border-[#5865f2] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-5">
                    <div className="space-y-2">
                      <label
                        htmlFor="admin-instructions"
                        className="block text-xs font-semibold text-[#b5bac1]"
                      >
                        Application Instructions
                      </label>
                      <textarea
                        id="admin-instructions"
                        rows={3}
                        value={instructionsText}
                        onChange={(e) => setInstructionsText(e.target.value)}
                        className="w-full rounded-lg border border-white/10 bg-[#1e1f22] p-3.5 text-sm text-white focus:border-[#5865f2] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="admin-webhook"
                        className="block text-xs font-semibold text-[#b5bac1]"
                      >
                        Discord Webhook URL (Stored Securely on Server)
                      </label>
                      <input
                        id="admin-webhook"
                        type="url"
                        value={webhookInput}
                        onChange={(e) => setWebhookInput(e.target.value)}
                        placeholder={
                          settings.hasWebhookConfigured
                            ? `Configured: ${settings.webhookPreview}`
                            : 'https://discord.com/api/webhooks/...'
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-[#6d6f78] focus:border-[#5865f2] focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={testingWebhook || !settings.hasWebhookConfigured}
                          onClick={() => void handleTestWebhook()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#313338] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3a3c42] disabled:opacity-40 transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {testingWebhook ? 'Sending Test...' : 'Send Test Notification'}
                        </button>
                        {settings.hasWebhookConfigured && (
                          <button
                            type="button"
                            disabled={savingSettings}
                            onClick={() => void handleClearWebhook()}
                            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#f23f42] hover:bg-[#2c1d20] transition-colors"
                          >
                            Clear Saved Webhook
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end border-t border-white/8 pt-4">
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() => void handleSaveSettings()}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#5865f2] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4752c4] disabled:opacity-50 transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    {savingSettings ? 'Saving Settings...' : 'Save Settings'}
                  </button>
                </div>
              </div>

              {/* Authorized Admins Management */}
              <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 space-y-5">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    Authorized Staff Administrators
                  </h2>
                  <p className="text-xs text-[#b5bac1]">
                    Only verified Google accounts listed below can access the Admin Dashboard and answer keys.
                  </p>
                </div>

                {adminProfile.role === 'super_admin' && (
                  <form
                    onSubmit={handleAddAdmin}
                    className="grid gap-3 sm:grid-cols-12 sm:items-end border-b border-white/8 pb-5"
                  >
                    <div className="sm:col-span-5 space-y-1">
                      <label className="block text-xs text-[#b5bac1]">Google Email</label>
                      <input
                        type="email"
                        required
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        placeholder="staff@gmail.com"
                        className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3 py-2 text-sm text-white focus:border-[#5865f2] focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-4 space-y-1">
                      <label className="block text-xs text-[#b5bac1]">Display Name</label>
                      <input
                        type="text"
                        value={newAdminName}
                        onChange={(e) => setNewAdminName(e.target.value)}
                        placeholder="Senior Mod"
                        className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3 py-2 text-sm text-white focus:border-[#5865f2] focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="submit"
                        disabled={addingAdmin}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#5865f2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#4752c4] disabled:opacity-50"
                      >
                        <UserPlus className="w-4 h-4" />
                        {addingAdmin ? 'Adding...' : 'Add Admin'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="divide-y divide-white/6">
                  {adminList.map((admin) => (
                    <div
                      key={admin.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {admin.displayName || admin.email}
                        </p>
                        <p className="font-mono text-xs text-[#b5bac1]">
                          {admin.email} · {admin.role}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`text-xs font-semibold ${
                            admin.isActive ? 'text-[#23a559]' : 'text-[#f23f42]'
                          }`}
                        >
                          {admin.isActive ? 'Active' : 'Disabled'}
                        </span>
                        {adminProfile.role === 'super_admin' &&
                          admin.id !== adminProfile.id && (
                            <button
                              type="button"
                              onClick={() => void handleToggleAdminActive(admin)}
                              className="rounded border border-white/10 bg-[#313338] px-3 py-1 text-xs font-semibold text-white hover:bg-[#3a3c42]"
                            >
                              {admin.isActive ? 'Revoke' : 'Restore'}
                            </button>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================
          APPLICATION REVIEW & GRADING DRAWER / MODAL
      ================================================================= */}
      {selectedAppId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-end bg-black/70 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Application Review"
        >
          <div className="min-h-screen w-full max-w-4xl border-l border-white/10 bg-[#1e1f22] p-6 sm:p-8 space-y-8">
            <div className="flex items-start justify-between gap-4 border-b border-white/8 pb-4">
              <div>
                <p className="font-mono text-xs text-[#5865f2]">
                  {detail ? detail.application.referenceId : 'Loading application...'}
                </p>
                <h2 className="font-display text-2xl font-bold text-white mt-0.5">
                  {detail
                    ? `${detail.applicant.discordUsername} — ${STAFF_ROLES[detail.application.role]?.title}`
                    : 'Applicant Review'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedAppId(null);
                  setDetail(null);
                }}
                className="rounded-lg border border-white/10 bg-[#2b2d31] p-2 text-[#b5bac1] hover:text-white"
                aria-label="Close review drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingDetail || !detail ? (
              <div className="py-20 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#5865f2] mx-auto" />
              </div>
            ) : (
              <>
                {/* Score & Status Actions */}
                <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-5 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-4 text-sm">
                    <div>
                      <p className="text-xs text-[#b5bac1]">MCQ Score (Auto)</p>
                      <p className="font-mono tabular-nums text-xl font-bold text-white mt-0.5">
                        {detail.application.mcqScore} / 25
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#b5bac1]">Written Score (Manual)</p>
                      <p className="font-mono tabular-nums text-xl font-bold text-white mt-0.5">
                        {liveWrittenSum} / 25
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#b5bac1]">Total Score</p>
                      <p className="font-mono tabular-nums text-xl font-bold text-[#dee0fc] mt-0.5">
                        {liveTotalScore} / 50
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#b5bac1]">Guidance Tier</p>
                      <p className="font-semibold text-white mt-0.5">
                        {liveRecommendationTier}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-[#b5bac1] border-t border-white/8 pt-3">
                    Evaluation Note: Scores are recommendations only (40–50 Strong · 30–39 Potential · 20–29 Needs Review · 0–19 Weak). Final decisions must always consider behavior, experience, and interview performance.
                  </p>
                </div>

                {/* Personal Info */}
                <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-5 space-y-3">
                  <h3 className="font-display text-base font-bold text-white">
                    Personal Information
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-4 text-sm">
                    <div>
                      <p className="text-xs text-[#b5bac1]">Discord Username</p>
                      <p className="font-semibold text-white">
                        {detail.applicant.discordUsername}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#b5bac1]">Discord User ID</p>
                      <p className="font-mono text-white">
                        {detail.applicant.discordUserId}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#b5bac1]">Age</p>
                      <p className="font-mono tabular-nums text-white">
                        {detail.applicant.age}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#b5bac1]">Preferred Language</p>
                      <p className="text-white">{detail.applicant.preferredLanguage}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#b5bac1]">Daily Active Hours</p>
                      <p className="text-white">{detail.applicant.dailyActiveHours}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#b5bac1]">Timezone</p>
                      <p className="text-white">{detail.applicant.timezone}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#b5bac1]">Voice Interview</p>
                      <p className="text-white">
                        {detail.applicant.voiceInterviewAvailable}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#b5bac1]">Previous Experience</p>
                      <p className="text-white">{detail.applicant.previousExperience}</p>
                    </div>
                  </div>
                </div>

                {/* MCQ Responses + Confidential Answer Keys */}
                <div className="space-y-3">
                  <h3 className="font-display text-base font-bold text-white">
                    MCQ Responses &amp; Confidential Answer Keys
                  </h3>
                  <div className="space-y-3">
                    {detail.mcqResponses.map((item) => {
                      const selectedOpt = item.options?.find(
                        (o) => o.key === item.selectedOption,
                      );
                      const correctOpt = item.options?.find(
                        (o) => o.key === item.correctOption,
                      );
                      return (
                        <div
                          key={item.responseId}
                          className="rounded-xl border border-white/8 bg-[#2b2d31] p-4 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <p className="text-sm font-semibold text-white">
                              <span className="font-mono text-[#5865f2] mr-2">
                                Q{item.sortOrder}.
                              </span>
                              {item.prompt}
                            </p>
                            <span
                              className={`font-mono tabular-nums text-xs font-bold shrink-0 ${
                                item.isCorrect ? 'text-[#23a559]' : 'text-[#f23f42]'
                              }`}
                            >
                              {item.isCorrect ? '+5 Marks' : '0 Marks'}
                            </span>
                          </div>

                          <div className="grid gap-2 sm:grid-cols-2 text-xs pt-1">
                            <div className="rounded-lg border border-white/8 bg-[#1e1f22] px-3 py-2">
                              <p className="text-[#80848e]">Applicant Answer</p>
                              <p
                                className={`font-medium mt-0.5 ${
                                  item.isCorrect ? 'text-[#23a559]' : 'text-[#f23f42]'
                                }`}
                              >
                                {item.selectedOption}. {selectedOpt?.text || ''}
                              </p>
                            </div>
                            <div className="rounded-lg border border-white/8 bg-[#1e1f22] px-3 py-2">
                              <p className="text-[#80848e]">Answer Key (Admin Only)</p>
                              <p className="font-medium text-[#23a559] mt-0.5">
                                {item.correctOption}. {correctOpt?.text || ''}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Written Responses + Manual Grading */}
                <div className="space-y-4">
                  <h3 className="font-display text-base font-bold text-white">
                    Written Responses — Manual Evaluation (0–5 Marks Each)
                  </h3>
                  <div className="space-y-4">
                    {detail.writtenResponses.map((item) => {
                      const editState = writtenEdits[item.responseId] || {
                        marksAwarded: item.marksAwarded,
                        adminComment: item.adminComment || '',
                      };
                      return (
                        <div
                          key={item.responseId}
                          className="rounded-xl border border-white/8 bg-[#2b2d31] p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <p className="text-sm font-semibold text-white">
                              <span className="font-mono text-[#5865f2] mr-2">
                                Q{item.sortOrder}.
                              </span>
                              {item.prompt}
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-xs text-[#b5bac1] mr-1">Score:</span>
                              {[0, 1, 2, 3, 4, 5].map((scoreVal) => (
                                <button
                                  key={scoreVal}
                                  type="button"
                                  onClick={() =>
                                    setWrittenEdits((prev) => ({
                                      ...prev,
                                      [item.responseId]: {
                                        ...editState,
                                        marksAwarded: scoreVal,
                                      },
                                    }))
                                  }
                                  className={`h-7 w-7 rounded font-mono text-xs font-bold transition-colors ${
                                    editState.marksAwarded === scoreVal
                                      ? 'bg-[#5865f2] text-white'
                                      : 'bg-[#1e1f22] text-[#b5bac1] hover:text-white'
                                  }`}
                                >
                                  {scoreVal}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="rounded-lg border border-white/8 bg-[#1e1f22] p-3.5 text-sm text-[#e3e5e8] whitespace-pre-wrap leading-relaxed">
                            {item.answerText}
                          </div>

                          <input
                            type="text"
                            value={editState.adminComment}
                            onChange={(e) =>
                              setWrittenEdits((prev) => ({
                                ...prev,
                                [item.responseId]: {
                                  ...editState,
                                  adminComment: e.target.value,
                                },
                              }))
                            }
                            placeholder="Optional reviewer note for this answer..."
                            className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3 py-2 text-xs text-white placeholder:text-[#6d6f78] focus:border-[#5865f2] focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Private Staff Notes */}
                <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-5 space-y-4">
                  <label
                    htmlFor="private-staff-notes"
                    className="block font-display text-base font-bold text-white"
                  >
                    Private Staff Notes (Never Visible to Applicant)
                  </label>
                  <textarea
                    id="private-staff-notes"
                    rows={3}
                    value={privateNotes}
                    onChange={(e) => setPrivateNotes(e.target.value)}
                    placeholder="Record voice interview observations, background checks, or team feedback..."
                    className="w-full rounded-lg border border-white/10 bg-[#1e1f22] p-3.5 text-sm text-white placeholder:text-[#6d6f78] focus:border-[#5865f2] focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingEval}
                      onClick={() => void handleSaveEvaluation()}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#5865f2] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4752c4] disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      {savingEval ? 'Saving Evaluation...' : 'Save Grades & Notes'}
                    </button>
                  </div>
                </div>

                {/* Status Actions & Audit History */}
                <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-5 space-y-5">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-white">
                        Application Decision &amp; Status
                      </h3>
                      <span
                        className={`text-xs font-bold ${
                          STATUS_STYLE[detail.application.status] || 'text-white'
                        }`}
                      >
                        Current: {detail.application.status}
                      </span>
                    </div>

                    <input
                      type="text"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Optional status change reason (logged in audit history)..."
                      className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3.5 py-2 text-xs text-white placeholder:text-[#6d6f78] focus:border-[#5865f2] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => void handleUpdateStatus('Accepted')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#23a559] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e8e4c] disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept Application
                    </button>
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => void handleUpdateStatus('Shortlisted')}
                      className="rounded-lg bg-[#00a8fc]/20 border border-[#00a8fc]/40 px-4 py-2 text-xs font-semibold text-[#7dd3fc] hover:bg-[#00a8fc]/30 disabled:opacity-50"
                    >
                      Shortlist Applicant
                    </button>
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => void handleUpdateStatus('Under Review')}
                      className="rounded-lg bg-[#313338] border border-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-[#3a3c42] disabled:opacity-50"
                    >
                      Mark Under Review
                    </button>
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => void handleUpdateStatus('Declined')}
                      className="rounded-lg bg-[#f23f42] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d83538] disabled:opacity-50"
                    >
                      Decline Application
                    </button>
                  </div>

                  <div className="border-t border-white/8 pt-4 space-y-2.5">
                    <p className="text-xs font-semibold text-[#b5bac1]">
                      Application Status History
                    </p>
                    <div className="space-y-2">
                      {detail.statusHistory.map((h) => (
                        <div
                          key={h.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#b5bac1] rounded-lg bg-[#1e1f22] px-3 py-2"
                        >
                          <span>
                            <strong className="text-white">{h.newStatus}</strong>
                            {h.previousStatus ? ` (from ${h.previousStatus})` : ''} —{' '}
                            {h.note}
                          </span>
                          <span className="font-mono text-[11px] text-[#80848e]">
                            {h.changedByEmail} ·{' '}
                            {new Date(h.createdAt).toLocaleString('en-IN', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
