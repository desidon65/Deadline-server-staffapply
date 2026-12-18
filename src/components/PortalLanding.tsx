import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Headphones,
  MessageSquare,
  Search,
  Ticket,
} from 'lucide-react';
import {
  STAFF_ROLE_LIST,
  TERMS_AND_CONDITIONS,
  type StaffRoleId,
} from '../shared/roles.ts';
import type { PortalConfig } from '../shared/types.ts';
import type { AppView } from './PortalHeader.tsx';

interface PortalLandingProps {
  portalConfig: PortalConfig;
  termsAgreed: boolean;
  onTermsAgreedChange: (agreed: boolean) => void;
  onStartApplication: (preselectedRole?: StaffRoleId) => void;
  onNavigate: (view: AppView) => void;
}

const ROLE_ICONS: Record<StaffRoleId, React.ComponentType<{ className?: string }>> = {
  VC_MODERATOR: Headphones,
  TICKET_SUPPORT: Ticket,
  CHAT_MODERATOR: MessageSquare,
};

export function PortalLanding({
  portalConfig,
  termsAgreed,
  onTermsAgreedChange,
  onStartApplication,
  onNavigate,
}: PortalLandingProps) {
  const [termsExpanded, setTermsExpanded] = useState(true);
  const [backdropError, setBackdropError] = useState(false);
  const [crestError, setCrestError] = useState(false);

  const [lookupRef, setLookupRef] = useState('');
  const [lookupDiscordId, setLookupDiscordId] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupResult, setLookupResult] = useState<{
    referenceId: string;
    roleTitle: string;
    status: string;
    submittedAt: string;
  } | null>(null);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleStatusLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setLookupResult(null);

    if (!lookupRef.trim() || !lookupDiscordId.trim()) {
      setLookupError('Enter both your Reference ID and numeric Discord User ID.');
      return;
    }

    setLookupLoading(true);
    try {
      const params = new URLSearchParams({
        referenceId: lookupRef.trim().toUpperCase(),
        discordUserId: lookupDiscordId.trim(),
      });
      const res = await fetch(`/api/applications/status?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || 'Application not found.');
        return;
      }
      setLookupResult(data);
    } catch {
      setLookupError('Unable to reach the server. Please try again.');
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <div className="space-y-20 pb-20">
      {/* =================================================================
          HERO SECTION
      ================================================================= */}
      <section className="relative overflow-hidden border-b border-white/8 bg-[#1e1f22]">
        {!backdropError && (
          <img
            src="/src/assets/images/deadline_hero_backdrop_1797566025798.jpg"
            alt="Deadline | Indian community staff lounge"
            referrerPolicy="no-referrer"
            onError={() => setBackdropError(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#1e1f22] via-[#1e1f22]/92 to-[#1e1f22]/75"
        />

        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-8 space-y-6">
              {/* Recruitment Status Line (Unboxed clean status indicator with explicit label) */}
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tracking-wider">
                <span
                  className={
                    portalConfig.isRecruitmentOpen ? 'text-[#23a559]' : 'text-[#f23f42]'
                  }
                >
                  {portalConfig.isRecruitmentOpen
                    ? 'STAFF RECRUITMENT: OPEN'
                    : 'STAFF RECRUITMENT IS CURRENTLY CLOSED'}
                </span>
                <span className="text-[#4e5058]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#b5bac1]">Official Staff Application Portal</span>
              </div>

              <div className="space-y-3">
                <h1
                  className="font-display font-extrabold tracking-tight text-white leading-[1.08]"
                  style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.75rem)', textWrap: 'balance' }}
                >
                  WELCOME TO DEADLINE | INDIAN
                </h1>
                <p className="font-display text-xl sm:text-2xl font-semibold text-[#dee0fc]">
                  Become a Part of Our Staff Team
                </p>
              </div>

              <p className="max-w-2xl text-base leading-relaxed text-[#b5bac1]">
                Are you responsible, active, mature, and ready to help our community? Deadline | Indian is looking for dedicated individuals who can manage voice channels, support members through tickets, and maintain a healthy chat environment.
              </p>

              {!portalConfig.isRecruitmentOpen && (
                <div className="max-w-xl rounded-xl border border-[#f23f42]/35 bg-[#2c1d20]/85 px-4 py-3.5 text-sm text-white flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-[#f23f42] shrink-0 mt-0.5" />
                  <p className="font-medium">
                    STAFF RECRUITMENT IS CURRENTLY CLOSED. Please check back later.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onStartApplication()}
                  disabled={!portalConfig.isRecruitmentOpen}
                  className="inline-flex items-center justify-center rounded-lg bg-[#5865f2] px-6 py-3 text-sm font-semibold text-white shadow-[0_0_24px_rgba(88,101,242,0.35)] hover:bg-[#4752c4] disabled:bg-[#3f4147] disabled:text-[#80848e] disabled:shadow-none disabled:cursor-not-allowed transition-all duration-150 whitespace-nowrap shrink-0"
                >
                  Apply Now
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('requirements')}
                  className="inline-flex items-center justify-center rounded-lg border border-white/12 bg-[#2b2d31]/90 px-5 py-3 text-sm font-semibold text-white hover:bg-[#313338] transition-colors whitespace-nowrap shrink-0"
                >
                  View Requirements
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('roles')}
                  className="inline-flex items-center justify-center rounded-lg border border-white/12 bg-transparent px-5 py-3 text-sm font-semibold text-[#b5bac1] hover:text-white hover:border-white/25 transition-colors whitespace-nowrap shrink-0"
                >
                  Meet Staff Roles
                </button>
              </div>
            </div>

            <div className="lg:col-span-4 flex flex-col items-start lg:items-end">
              <div className="w-full max-w-xs rounded-xl border border-white/10 bg-[#2b2d31]/85 backdrop-blur-md p-6 space-y-5">
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#1e1f22] flex items-center justify-center">
                    {!crestError ? (
                      <img
                        src="/src/assets/images/deadline_guild_crest_1797566026281.jpg"
                        alt="Deadline | Indian crest"
                        referrerPolicy="no-referrer"
                        onError={() => setCrestError(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="font-display text-lg font-bold text-[#5865f2]">DI</span>
                    )}
                  </div>
                  <div>
                    <p className="font-display text-base font-bold text-white">
                      Deadline | Indian
                    </p>
                    <p className="text-xs text-[#b5bac1]">Staff Recruitment Portal</p>
                  </div>
                </div>

                <div className="border-t border-white/8 pt-4 space-y-2.5 text-xs text-[#b5bac1]">
                  <div className="flex items-center justify-between">
                    <span>Open Positions</span>
                    <span className="font-mono tabular-nums font-semibold text-white">
                      {
                        Object.values(portalConfig.rolesEnabled).filter(Boolean).length
                      }{' '}
                      / 3
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Assessment Format</span>
                    <span className="font-mono tabular-nums text-white">5 MCQ + 5 Written</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Minimum Age</span>
                    <span className="font-mono tabular-nums text-white">16+ Years</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Interview Languages</span>
                    <span className="text-white">English / Hindi</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          STAFF POSITION SELECTION
      ================================================================= */}
      <section id="roles" className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8 scroll-mt-24">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-white/8 pb-5">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Staff Position Selection
            </h2>
            <p className="text-sm text-[#b5bac1] max-w-2xl">
              Choose the role that best matches your moderation strengths. Selecting a role loads its dedicated 10-question assessment.
            </p>
          </div>
          <p className="text-xs text-[#b5bac1] whitespace-nowrap">
            5 MCQs · 5 Written Prompts · 50 Marks Total
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {STAFF_ROLE_LIST.map((role) => {
            const Icon = ROLE_ICONS[role.id];
            const roleOpen =
              portalConfig.isRecruitmentOpen && portalConfig.rolesEnabled[role.id];

            return (
              <div
                key={role.id}
                className="flex flex-col justify-between rounded-xl border border-white/8 bg-[#2b2d31] p-6 transition-all duration-150 hover:border-[#5865f2]/60"
              >
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#313338] border border-white/8 text-[#5865f2]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        roleOpen ? 'text-[#23a559]' : 'text-[#f23f42]'
                      }`}
                    >
                      {roleOpen ? 'Accepting Applications' : 'Role Closed'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h3 className="font-display text-xl font-bold text-white">
                      {role.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#b5bac1]">
                      {role.description}
                    </p>
                  </div>

                  <div className="border-t border-white/8 pt-4 space-y-2.5">
                    <p className="text-xs font-semibold text-white">
                      Core Responsibilities
                    </p>
                    <ul className="space-y-2">
                      {role.responsibilities.map((resp) => (
                        <li
                          key={resp}
                          className="flex items-start gap-2.5 text-sm text-[#b5bac1]"
                        >
                          <Check className="w-4 h-4 text-[#5865f2] shrink-0 mt-0.5" />
                          <span>{resp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-6 mt-6 border-t border-white/8">
                  <button
                    type="button"
                    disabled={!roleOpen}
                    onClick={() => onStartApplication(role.id)}
                    className="w-full rounded-lg bg-[#5865f2] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4752c4] disabled:bg-[#313338] disabled:text-[#80848e] disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    {roleOpen ? `Apply Now — ${role.shortTitle}` : 'Currently Closed'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* =================================================================
          STAFF REQUIREMENTS
      ================================================================= */}
      <section id="requirements" className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8 scroll-mt-24">
        <div className="border-b border-white/8 pb-5 space-y-1.5">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Staff Requirements
          </h2>
          <p className="text-sm text-[#b5bac1] max-w-2xl">
            {portalConfig.instructions}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {portalConfig.requirements.map((reqText, index) => (
            <div
              key={`${index}-${reqText}`}
              className="flex items-start gap-3.5 rounded-xl border border-white/8 bg-[#2b2d31] px-4 py-3.5"
            >
              <span className="font-mono tabular-nums text-xs font-semibold text-[#5865f2] mt-0.5">
                {String(index + 1).padStart(2, '0')}
              </span>
              <p className="text-sm text-[#f2f3f5] leading-relaxed">{reqText}</p>
            </div>
          ))}
        </div>
      </section>

      {/* =================================================================
          EXPANDABLE TERMS & CONDITIONS
      ================================================================= */}
      <section id="terms" className="mx-auto max-w-6xl px-4 sm:px-6 scroll-mt-24">
        <div className="rounded-xl border border-white/8 bg-[#2b2d31] overflow-hidden">
          <button
            type="button"
            onClick={() => setTermsExpanded((prev) => !prev)}
            aria-expanded={termsExpanded}
            className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left hover:bg-[#313338] transition-colors"
          >
            <div className="space-y-1">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                Terms &amp; Conditions
              </h2>
              <p className="text-sm text-[#b5bac1]">
                Read all 10 recruitment rules carefully before beginning your application.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#b5bac1] whitespace-nowrap shrink-0">
              {termsExpanded ? 'Collapse' : 'Expand'}
              {termsExpanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {termsExpanded && (
            <div className="border-t border-white/8 px-6 py-6 space-y-6 bg-[#313338]/40">
              <ol className="grid gap-3 sm:grid-cols-2">
                {TERMS_AND_CONDITIONS.map((rule, index) => (
                  <li
                    key={rule}
                    className="flex items-start gap-3 text-sm text-[#e3e5e8] leading-relaxed"
                  >
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#5865f2] mt-1 shrink-0">
                      {index + 1}.
                    </span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ol>

              <div className="border-t border-white/8 pt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={termsAgreed}
                    onChange={(e) => onTermsAgreedChange(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#1e1f22] text-[#5865f2] focus:ring-[#5865f2]"
                  />
                  <span className="text-sm font-medium text-white">
                    I have read and agree to all Terms &amp; Conditions.
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => onNavigate('terms')}
                  className="text-xs font-medium text-[#b5bac1] hover:text-white underline underline-offset-4 self-start sm:self-auto"
                >
                  Open full Terms page
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* =================================================================
          APPLICATION STATUS CHECKER
      ================================================================= */}
      <section id="status-check" className="mx-auto max-w-6xl px-4 sm:px-6 scroll-mt-24">
        <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Check Application Status
            </h2>
            <p className="text-sm text-[#b5bac1]">
              Already submitted an application? Enter your Reference ID and Discord User ID below instead of messaging staff members.
            </p>
          </div>

          <form
            onSubmit={handleStatusLookup}
            className="grid gap-4 sm:grid-cols-12 sm:items-end"
          >
            <div className="sm:col-span-4 space-y-1.5">
              <label
                htmlFor="lookup-ref"
                className="block text-xs font-medium text-[#b5bac1]"
              >
                Reference ID
              </label>
              <input
                id="lookup-ref"
                type="text"
                value={lookupRef}
                onChange={(e) => setLookupRef(e.target.value)}
                placeholder="DI-2026-A1B2C3"
                className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-[#6d6f78] focus:border-[#5865f2] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-5 space-y-1.5">
              <label
                htmlFor="lookup-discord-id"
                className="block text-xs font-medium text-[#b5bac1]"
              >
                Discord User ID
              </label>
              <input
                id="lookup-discord-id"
                type="text"
                value={lookupDiscordId}
                onChange={(e) => setLookupDiscordId(e.target.value)}
                placeholder="123456789012345678"
                className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-[#6d6f78] focus:border-[#5865f2] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={lookupLoading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#313338] border border-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#3a3c42] disabled:opacity-50 transition-colors"
              >
                <Search className="w-4 h-4" />
                {lookupLoading ? 'Checking...' : 'Check Status'}
              </button>
            </div>
          </form>

          {lookupError && (
            <p className="text-sm text-[#f23f42]" role="alert">
              {lookupError}
            </p>
          )}

          {lookupResult && (
            <div className="rounded-lg border border-white/10 bg-[#313338] p-4 grid gap-4 sm:grid-cols-4 text-sm">
              <div>
                <p className="text-xs text-[#b5bac1]">Reference ID</p>
                <p className="font-mono font-semibold text-white mt-0.5">
                  {lookupResult.referenceId}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#b5bac1]">Applied Position</p>
                <p className="font-medium text-white mt-0.5">{lookupResult.roleTitle}</p>
              </div>
              <div>
                <p className="text-xs text-[#b5bac1]">Current Status</p>
                <p className="font-semibold text-[#dee0fc] mt-0.5">{lookupResult.status}</p>
              </div>
              <div>
                <p className="text-xs text-[#b5bac1]">Submitted Date</p>
                <p className="font-mono tabular-nums text-white mt-0.5">
                  {new Date(lookupResult.submittedAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
