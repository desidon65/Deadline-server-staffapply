import React from 'react';
import { ArrowLeft, ShieldAlert, Mail, FileText, Scale } from 'lucide-react';
import { TERMS_AND_CONDITIONS } from '../shared/roles.ts';
import type { AppView } from './PortalHeader.tsx';

interface LegalPageProps {
  page: 'privacy' | 'terms' | 'support';
  onNavigate: (view: AppView) => void;
}

export function LegalPages({ page, onNavigate }: LegalPageProps) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
      <button
        type="button"
        onClick={() => onNavigate('portal')}
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-[#b5bac1] hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Recruitment Portal
      </button>

      {page === 'privacy' && (
        <article className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 sm:p-10 space-y-8">
          <header className="space-y-2 border-b border-white/8 pb-6">
            <div className="flex items-center gap-2 text-sm font-medium text-[#5865f2]">
              <FileText className="w-4 h-4" />
              <span>Privacy Policy</span>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white">
              Deadline | Indian – Privacy Policy
            </h1>
            <p className="text-sm text-[#b5bac1]">
              Last updated: December 2026 · Applies to all staff recruitment submissions.
            </p>
          </header>

          <section className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-white">
              1. Application Data Collected
            </h2>
            <p className="text-sm leading-relaxed text-[#b5bac1]">
              When you submit a staff application to Deadline | Indian, we collect only the information required to evaluate your candidacy: your Discord Username, Discord User ID, Age (verified 16+), Preferred Interview Language, Daily Active Hours, Timezone, Voice Interview availability, Previous Staff Experience, your selected Staff Position, and your responses to the 5 multiple-choice and 5 written questionnaire items.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-white">
              2. Why This Data Is Collected
            </h2>
            <p className="text-sm leading-relaxed text-[#b5bac1]">
              Your submission data is used strictly for evaluating staff eligibility, preventing duplicate submissions, scheduling interviews in your preferred language, and maintaining an audit trail of recruitment decisions for the Deadline | Indian Discord community. We do not sell, rent, or distribute applicant information to third parties.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-white">
              3. Who Can Access Your Data
            </h2>
            <p className="text-sm leading-relaxed text-[#b5bac1]">
              Only authorized Deadline | Indian senior administrators authenticated through the protected Staff Admin Dashboard can view full applications, written responses, evaluation scores, and private staff notes. Public Discord webhook notifications include only your Discord Username, Discord ID, applied role, Reference ID, and MCQ score—never your written responses or private notes.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-white">
              4. Data Retention Period
            </h2>
            <p className="text-sm leading-relaxed text-[#b5bac1]">
              Submitted applications and evaluation records are retained for up to 12 months from the submission date to manage active recruitment cycles, cooldown enforcement, and historical staff audit logs, or until a verified deletion request is processed.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-white">
              5. How to Request Deletion
            </h2>
            <p className="text-sm leading-relaxed text-[#b5bac1]">
              You may request permanent deletion of your application records at any time by contacting a Senior Administrator through the official Deadline | Indian Discord server support channel with your Reference ID and Discord User ID for identity verification. Verified deletion requests are processed within 7 days.
            </p>
          </section>
        </article>
      )}

      {page === 'terms' && (
        <article className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 sm:p-10 space-y-8">
          <header className="space-y-2 border-b border-white/8 pb-6">
            <div className="flex items-center gap-2 text-sm font-medium text-[#5865f2]">
              <Scale className="w-4 h-4" />
              <span>Official Recruitment Rules</span>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white">
              Terms &amp; Conditions
            </h1>
            <p className="text-sm text-[#b5bac1]">
              Every applicant must read and accept all rules below before submitting an application to Deadline | Indian.
            </p>
          </header>

          <ol className="space-y-4">
            {TERMS_AND_CONDITIONS.map((rule, index) => (
              <li
                key={rule}
                className="flex items-start gap-4 rounded-lg border border-white/6 bg-[#313338] px-4 py-3.5"
              >
                <span className="font-mono tabular-nums text-xs font-semibold text-[#5865f2] mt-0.5">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <p className="text-sm leading-relaxed text-[#f2f3f5]">{rule}</p>
              </li>
            ))}
          </ol>
        </article>
      )}

      {page === 'support' && (
        <article className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 sm:p-10 space-y-8">
          <header className="space-y-2 border-b border-white/8 pb-6">
            <div className="flex items-center gap-2 text-sm font-medium text-[#5865f2]">
              <Mail className="w-4 h-4" />
              <span>Applicant Assistance</span>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white">
              Contact Support
            </h1>
            <p className="text-sm text-[#b5bac1]">
              Need technical help with your submission or want to request application data deletion?
            </p>
          </header>

          <div className="rounded-lg border border-[#f23f42]/30 bg-[#2c1d20]/60 p-5 flex items-start gap-3.5">
            <ShieldAlert className="w-5 h-5 text-[#f23f42] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">
                Important Rule About Pending Applications
              </p>
              <p className="text-sm text-[#b5bac1] leading-relaxed">
                Asking staff members about pending applications is strictly prohibited. Repeatedly asking about application status can result in immediate disqualification or blacklisting. Please use the Status Checker on the home page with your Reference ID instead.
              </p>
            </div>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div className="rounded-lg border border-white/8 bg-[#313338] p-5 space-y-2">
              <h2 className="font-display text-base font-semibold text-white">
                Technical &amp; Form Issues
              </h2>
              <p className="text-sm text-[#b5bac1] leading-relaxed">
                If you encounter a technical issue submitting your application or need to correct a submitted Discord User ID, open a general support ticket in the <strong className="text-white">Deadline | Indian</strong> Discord server and reference your submission Reference ID.
              </p>
            </div>

            <div className="rounded-lg border border-white/8 bg-[#313338] p-5 space-y-2">
              <h2 className="font-display text-base font-semibold text-white">
                Privacy &amp; Data Deletion
              </h2>
              <p className="text-sm text-[#b5bac1] leading-relaxed">
                To request permanent removal of your stored applicant data under our Privacy Policy, submit a deletion request to Senior Staff via the Deadline | Indian server with your Reference ID and Discord User ID.
              </p>
            </div>
          </div>
        </article>
      )}
    </div>
  );
}
