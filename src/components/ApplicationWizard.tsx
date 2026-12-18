import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import {
  DAILY_ACTIVE_HOURS,
  PREFERRED_LANGUAGES,
  PREVIOUS_EXPERIENCE_OPTIONS,
  STAFF_ROLES,
  STAFF_ROLE_LIST,
  TERMS_AND_CONDITIONS,
  VOICE_INTERVIEW_OPTIONS,
  type StaffRoleId,
} from '../shared/roles.ts';
import type {
  AgreementsForm,
  PersonalInfoForm,
  PortalConfig,
  PublicQuestion,
  SubmissionConfirmation,
} from '../shared/types.ts';
import { useToast } from './Toast.tsx';

const DRAFT_STORAGE_KEY = 'deadline_indian_app_draft_v1';

const STEP_LABELS = [
  'Personal Info',
  'Select Role',
  'MCQ Assessment',
  'Written Prompts',
  'Terms & Review',
  'Confirmation',
] as const;

const DEFAULT_PERSONAL_INFO: PersonalInfoForm = {
  discordUsername: '',
  discordUserId: '',
  age: '',
  preferredLanguage: '',
  dailyActiveHours: '',
  timezone: 'Asia/Kolkata (IST)',
  voiceInterviewAvailable: '',
  previousExperience: '',
};

const DEFAULT_AGREEMENTS: AgreementsForm = {
  genuine: false,
  terms: false,
  noAsking: false,
  rejectionRule: false,
};

interface SavedDraft {
  step: number;
  personalInfo: PersonalInfoForm;
  selectedRole: StaffRoleId | '';
  mcqAnswers: Record<string, Record<string, string>>;
  writtenAnswers: Record<string, Record<string, string>>;
  agreements: AgreementsForm;
}

interface ApplicationWizardProps {
  portalConfig: PortalConfig;
  initialRole?: StaffRoleId;
  termsAgreedFromLanding: boolean;
  onSyncTermsAgreed: (agreed: boolean) => void;
  onExitToPortal: () => void;
}

export function ApplicationWizard({
  portalConfig,
  initialRole,
  termsAgreedFromLanding,
  onSyncTermsAgreed,
  onExitToPortal,
}: ApplicationWizardProps) {
  const { notify } = useToast();

  const loadInitialDraft = (): SavedDraft => {
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedDraft>;
        return {
          step:
            typeof parsed.step === 'number' && parsed.step >= 1 && parsed.step <= 5
              ? parsed.step
              : 1,
          personalInfo: { ...DEFAULT_PERSONAL_INFO, ...(parsed.personalInfo || {}) },
          selectedRole: initialRole || parsed.selectedRole || '',
          mcqAnswers: parsed.mcqAnswers || {},
          writtenAnswers: parsed.writtenAnswers || {},
          agreements: {
            ...DEFAULT_AGREEMENTS,
            ...(parsed.agreements || {}),
            terms: termsAgreedFromLanding || Boolean(parsed.agreements?.terms),
          },
        };
      }
    } catch {
      // Ignore corrupt draft
    }
    return {
      step: 1,
      personalInfo: DEFAULT_PERSONAL_INFO,
      selectedRole: initialRole || '',
      mcqAnswers: {},
      writtenAnswers: {},
      agreements: {
        ...DEFAULT_AGREEMENTS,
        terms: termsAgreedFromLanding,
      },
    };
  };

  const initialDraft = useMemo(loadInitialDraft, []);

  const [step, setStep] = useState<number>(initialDraft.step);
  const [personalInfo, setPersonalInfo] = useState<PersonalInfoForm>(
    initialDraft.personalInfo,
  );
  const [selectedRole, setSelectedRole] = useState<StaffRoleId | ''>(
    initialRole || initialDraft.selectedRole,
  );
  const [mcqByRole, setMcqByRole] = useState<Record<string, Record<string, string>>>(
    initialDraft.mcqAnswers,
  );
  const [writtenByRole, setWrittenByRole] = useState<
    Record<string, Record<string, string>>
  >(initialDraft.writtenAnswers);
  const [agreements, setAgreements] = useState<AgreementsForm>(initialDraft.agreements);

  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [questionsError, setQuestionsError] = useState('');

  const [validationError, setValidationError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<SubmissionConfirmation | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  // Persist local draft automatically unless submitted
  useEffect(() => {
    if (confirmation || step === 6) return;
    try {
      const payload: SavedDraft = {
        step,
        personalInfo,
        selectedRole,
        mcqAnswers: mcqByRole,
        writtenAnswers: writtenByRole,
        agreements,
      };
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [step, personalInfo, selectedRole, mcqByRole, writtenByRole, agreements, confirmation]);

  // Sync initialRole when clicked from landing page
  useEffect(() => {
    if (initialRole) {
      setSelectedRole(initialRole);
    }
  }, [initialRole]);

  // Load role-specific questions whenever selectedRole changes
  useEffect(() => {
    if (!selectedRole) {
      setQuestions([]);
      return;
    }
    if (!portalConfig.isRecruitmentOpen || !portalConfig.rolesEnabled[selectedRole]) {
      setQuestions([]);
      setQuestionsError(
        `Applications for ${STAFF_ROLES[selectedRole].title} are currently closed.`,
      );
      return;
    }

    let cancelled = false;
    setLoadingQuestions(true);
    setQuestionsError('');

    fetch(`/api/questions/${selectedRole}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load role questions.');
        }
        if (!cancelled) {
          setQuestions(data.questions || []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setQuestionsError(
            err instanceof Error ? err.message : 'Unable to load questionnaire.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingQuestions(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedRole, portalConfig]);

  const mcqQuestions = useMemo(
    () => questions.filter((q) => q.questionType === 'MCQ'),
    [questions],
  );
  const writtenQuestions = useMemo(
    () => questions.filter((q) => q.questionType === 'WRITTEN'),
    [questions],
  );

  const currentMcqAnswers = selectedRole ? mcqByRole[selectedRole] || {} : {};
  const currentWrittenAnswers = selectedRole ? writtenByRole[selectedRole] || {} : {};

  const validateStep1 = (): string | null => {
    const username = personalInfo.discordUsername.trim();
    const userId = personalInfo.discordUserId.trim();
    const ageNum = Number(personalInfo.age);

    if (username.length < 2 || username.length > 64) {
      return 'Please enter your Discord Username (2–64 characters).';
    }
    if (!/^\d{15,22}$/.test(userId)) {
      return 'Please enter a valid numeric Discord User ID (15–22 digits).';
    }
    if (!personalInfo.age || !Number.isInteger(ageNum) || ageNum < 16 || ageNum > 99) {
      return 'You must be at least 16 years old to apply for staff at Deadline | Indian.';
    }
    if (!personalInfo.preferredLanguage) {
      return 'Please choose your preferred interview language.';
    }
    if (!personalInfo.dailyActiveHours) {
      return 'Please select your daily active hours.';
    }
    if (!personalInfo.timezone.trim()) {
      return 'Please enter your timezone.';
    }
    if (!personalInfo.voiceInterviewAvailable) {
      return 'Please confirm whether you are available for voice interviews.';
    }
    if (!personalInfo.previousExperience) {
      return 'Please select your previous staff experience level.';
    }
    return null;
  };

  const validateStep2 = (): string | null => {
    if (!selectedRole) {
      return 'Please select a staff position to continue.';
    }
    if (!portalConfig.isRecruitmentOpen || !portalConfig.rolesEnabled[selectedRole]) {
      return 'The selected staff role is currently closed.';
    }
    if (loadingQuestions) {
      return 'Loading role questions. Please wait a moment.';
    }
    if (questionsError || mcqQuestions.length !== 5 || writtenQuestions.length !== 5) {
      return questionsError || 'Role questionnaire failed to load. Please retry.';
    }
    return null;
  };

  const validateStep3 = (): string | null => {
    for (const q of mcqQuestions) {
      if (!currentMcqAnswers[String(q.id)]) {
        return `Please select an answer for MCQ #${q.sortOrder}.`;
      }
    }
    return null;
  };

  const validateStep4 = (): string | null => {
    for (const q of writtenQuestions) {
      const text = (currentWrittenAnswers[String(q.id)] || '').trim();
      if (text.length < 5) {
        return `Please provide a complete written answer for Question #${q.sortOrder} (minimum 5 characters).`;
      }
      if (text.length > 4000) {
        return `Written answer for Question #${q.sortOrder} exceeds 4000 characters.`;
      }
    }
    return null;
  };

  const validateStep5 = (): string | null => {
    if (
      !agreements.genuine ||
      !agreements.terms ||
      !agreements.noAsking ||
      !agreements.rejectionRule
    ) {
      return 'You must check all four mandatory agreements before submitting.';
    }
    return null;
  };

  const canSubmitFinal =
    !validateStep1() &&
    !validateStep2() &&
    !validateStep3() &&
    !validateStep4() &&
    !validateStep5() &&
    !submitting;

  const handleNext = () => {
    setValidationError('');
    let err: string | null = null;
    if (step === 1) err = validateStep1();
    if (step === 2) err = validateStep2();
    if (step === 3) err = validateStep3();
    if (step === 4) err = validateStep4();

    if (err) {
      setValidationError(err);
      return;
    }

    setStep((prev) => Math.min(5, prev + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePrevious = () => {
    setValidationError('');
    setStep((prev) => Math.max(1, prev - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetDraft = () => {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    setPersonalInfo(DEFAULT_PERSONAL_INFO);
    setSelectedRole('');
    setMcqByRole({});
    setWrittenByRole({});
    setAgreements(DEFAULT_AGREEMENTS);
    onSyncTermsAgreed(false);
    setStep(1);
    setValidationError('');
    notify('Saved local draft cleared.', 'info');
  };

  const handleSubmitApplication = async () => {
    setValidationError('');
    const err =
      validateStep1() ||
      validateStep2() ||
      validateStep3() ||
      validateStep4() ||
      validateStep5();
    if (err) {
      setValidationError(err);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: selectedRole,
          personalInfo: {
            ...personalInfo,
            age: Number(personalInfo.age),
          },
          mcqAnswers: currentMcqAnswers,
          writtenAnswers: currentWrittenAnswers,
          agreements,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setValidationError(data.error || 'Failed to submit application.');
        notify(data.error || 'Application submission failed.', 'error');
        return;
      }

      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      setConfirmation(data);
      setStep(6);
      notify('Application submitted successfully!', 'success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setValidationError('Network error while submitting. Your local draft is preserved.');
      notify('Network error while submitting application.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyReferenceId = async () => {
    if (!confirmation) return;
    try {
      await navigator.clipboard.writeText(confirmation.referenceId);
      setCopiedRef(true);
      notify('Reference ID copied to clipboard.', 'success');
      window.setTimeout(() => setCopiedRef(false), 2500);
    } catch {
      notify('Could not copy automatically. Please select and copy manually.', 'error');
    }
  };

  const progressPercent = Math.round((step / 6) * 100);

  if (!portalConfig.isRecruitmentOpen && step !== 6) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="rounded-xl border border-[#f23f42]/35 bg-[#2b2d31] p-8 text-center space-y-5">
          <AlertCircle className="w-10 h-10 text-[#f23f42] mx-auto" />
          <h1 className="font-display text-2xl font-bold text-white">
            STAFF RECRUITMENT IS CURRENTLY CLOSED
          </h1>
          <p className="text-sm text-[#b5bac1] max-w-md mx-auto">
            STAFF RECRUITMENT IS CURRENTLY CLOSED. Please check back later.
          </p>
          <button
            type="button"
            onClick={onExitToPortal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#313338] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#3a3c42] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to Portal
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14 space-y-8">
      {/* Top Back Action + Reset Draft */}
      {step < 6 && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onExitToPortal}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#b5bac1] hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Overview
          </button>

          <button
            type="button"
            onClick={handleResetDraft}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#b5bac1] hover:text-white transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Saved Draft
          </button>
        </div>
      )}

      {/* Progress Header */}
      <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[#b5bac1]">
              Step {step} of 6 · {STEP_LABELS[step - 1]}
            </p>
            <h1 className="font-display text-2xl font-bold text-white mt-0.5">
              {selectedRole && step >= 3 && step <= 5
                ? `${STAFF_ROLES[selectedRole].title} Application`
                : 'Deadline | Indian Staff Application'}
            </h1>
          </div>
          <span className="font-mono tabular-nums text-sm font-semibold text-[#dee0fc]">
            {progressPercent}%
          </span>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-[#1e1f22]">
          <div
            className="h-full rounded-full bg-[#5865f2] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
          {STEP_LABELS.map((label, idx) => {
            const stepNum = idx + 1;
            const isActive = stepNum === step;
            const isDone = stepNum < step;
            return (
              <div
                key={label}
                className={`text-xs truncate ${
                  isActive
                    ? 'font-semibold text-white'
                    : isDone
                      ? 'text-[#23a559]'
                      : 'text-[#80848e]'
                }`}
              >
                <span className="font-mono tabular-nums mr-1">{stepNum}.</span>
                {label}
              </div>
            );
          })}
        </div>
      </div>

      {/* Validation Banner */}
      {validationError && (
        <div
          role="alert"
          className="rounded-xl border border-[#f23f42]/40 bg-[#2c1d20] px-4 py-3.5 text-sm text-white flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-[#f23f42] shrink-0 mt-0.5" />
          <span>{validationError}</span>
        </div>
      )}

      {/* =================================================================
          STEP 1: PERSONAL INFORMATION
      ================================================================= */}
      {step === 1 && (
        <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 sm:p-8 space-y-6">
          <div className="border-b border-white/8 pb-4 space-y-1">
            <h2 className="font-display text-xl font-bold text-white">
              Step 1 — Personal Information
            </h2>
            <p className="text-sm text-[#b5bac1]">
              Provide accurate Discord details. All fields are required and saved locally as you type.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="discordUsername"
                className="block text-xs font-semibold text-[#b5bac1]"
              >
                1. Discord Username *
              </label>
              <input
                id="discordUsername"
                type="text"
                value={personalInfo.discordUsername}
                onChange={(e) =>
                  setPersonalInfo((p) => ({ ...p, discordUsername: e.target.value }))
                }
                placeholder="e.g. rahul_mod"
                className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3.5 py-2.5 text-sm text-white placeholder:text-[#6d6f78] focus:border-[#5865f2] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="discordUserId"
                className="block text-xs font-semibold text-[#b5bac1]"
              >
                2. Discord User ID *
              </label>
              <input
                id="discordUserId"
                type="text"
                inputMode="numeric"
                value={personalInfo.discordUserId}
                onChange={(e) =>
                  setPersonalInfo((p) => ({
                    ...p,
                    discordUserId: e.target.value.replace(/\s+/g, ''),
                  }))
                }
                placeholder="17–20 digit numeric ID"
                className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-[#6d6f78] focus:border-[#5865f2] focus:outline-none"
              />
              <p className="text-[11px] text-[#80848e]">
                Enable Developer Mode in Discord Settings → Right-click profile → Copy User ID.
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="age" className="block text-xs font-semibold text-[#b5bac1]">
                3. Age (Minimum 16) *
              </label>
              <input
                id="age"
                type="number"
                min={16}
                max={99}
                value={personalInfo.age}
                onChange={(e) => setPersonalInfo((p) => ({ ...p, age: e.target.value }))}
                placeholder="16+"
                className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-[#6d6f78] focus:border-[#5865f2] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="preferredLanguage"
                className="block text-xs font-semibold text-[#b5bac1]"
              >
                4. Preferred Interview Language *
              </label>
              <select
                id="preferredLanguage"
                value={personalInfo.preferredLanguage}
                onChange={(e) =>
                  setPersonalInfo((p) => ({
                    ...p,
                    preferredLanguage: e.target.value as PersonalInfoForm['preferredLanguage'],
                  }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3.5 py-2.5 text-sm text-white focus:border-[#5865f2] focus:outline-none"
              >
                <option value="">Select language</option>
                {PREFERRED_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="dailyActiveHours"
                className="block text-xs font-semibold text-[#b5bac1]"
              >
                5. Daily Active Hours *
              </label>
              <select
                id="dailyActiveHours"
                value={personalInfo.dailyActiveHours}
                onChange={(e) =>
                  setPersonalInfo((p) => ({ ...p, dailyActiveHours: e.target.value }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3.5 py-2.5 text-sm text-white focus:border-[#5865f2] focus:outline-none"
              >
                <option value="">Select daily hours</option>
                {DAILY_ACTIVE_HOURS.map((hrs) => (
                  <option key={hrs} value={hrs}>
                    {hrs}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="timezone"
                className="block text-xs font-semibold text-[#b5bac1]"
              >
                6. Timezone *
              </label>
              <input
                id="timezone"
                type="text"
                value={personalInfo.timezone}
                onChange={(e) =>
                  setPersonalInfo((p) => ({ ...p, timezone: e.target.value }))
                }
                placeholder="Asia/Kolkata (IST)"
                className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-3.5 py-2.5 text-sm text-white placeholder:text-[#6d6f78] focus:border-[#5865f2] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#b5bac1]">
                7. Are you available for voice interviews? *
              </span>
              <div className="grid grid-cols-2 gap-3 pt-1">
                {VOICE_INTERVIEW_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      setPersonalInfo((p) => ({ ...p, voiceInterviewAvailable: opt }))
                    }
                    className={`rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors ${
                      personalInfo.voiceInterviewAvailable === opt
                        ? 'border-[#5865f2] bg-[#5865f2]/20 text-white'
                        : 'border-white/10 bg-[#1e1f22] text-[#b5bac1] hover:text-white'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#b5bac1]">
                8. Previous Staff Experience *
              </span>
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                {PREVIOUS_EXPERIENCE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      setPersonalInfo((p) => ({ ...p, previousExperience: opt }))
                    }
                    className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${
                      personalInfo.previousExperience === opt
                        ? 'border-[#5865f2] bg-[#5865f2]/20 text-white'
                        : 'border-white/10 bg-[#1e1f22] text-[#b5bac1] hover:text-white'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          STEP 2: SELECT STAFF ROLE
      ================================================================= */}
      {step === 2 && (
        <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 sm:p-8 space-y-6">
          <div className="border-b border-white/8 pb-4 space-y-1">
            <h2 className="font-display text-xl font-bold text-white">
              Step 2 — Select Staff Role
            </h2>
            <p className="text-sm text-[#b5bac1]">
              Choose one position to load its dedicated 10-question assessment (5 MCQs + 5 Written).
            </p>
          </div>

          <div className="grid gap-4">
            {STAFF_ROLE_LIST.map((role) => {
              const roleOpen =
                portalConfig.isRecruitmentOpen && portalConfig.rolesEnabled[role.id];
              const isSelected = selectedRole === role.id;

              return (
                <button
                  key={role.id}
                  type="button"
                  disabled={!roleOpen}
                  onClick={() => {
                    setValidationError('');
                    setSelectedRole(role.id);
                  }}
                  className={`w-full text-left rounded-xl border p-5 transition-all duration-150 ${
                    isSelected
                      ? 'border-[#5865f2] bg-[#5865f2]/15'
                      : 'border-white/8 bg-[#313338] hover:border-white/20'
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-lg font-bold text-white">
                      {role.title}
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        !roleOpen
                          ? 'text-[#f23f42]'
                          : isSelected
                            ? 'text-[#dee0fc]'
                            : 'text-[#23a559]'
                      }`}
                    >
                      {!roleOpen ? 'Role Closed' : isSelected ? 'Selected' : 'Open'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-[#b5bac1]">{role.description}</p>
                  <p className="mt-3 text-xs text-[#80848e]">
                    {role.responsibilities.slice(0, 3).join(' · ')}
                  </p>
                </button>
              );
            })}
          </div>

          {loadingQuestions && (
            <div className="flex items-center gap-2.5 text-sm text-[#b5bac1]">
              <Loader2 className="w-4 h-4 animate-spin text-[#5865f2]" />
              <span>Loading role-specific questionnaire...</span>
            </div>
          )}
        </div>
      )}

      {/* =================================================================
          STEP 3: ROLE-SPECIFIC MCQ QUESTIONS
      ================================================================= */}
      {step === 3 && (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-white">
                Step 3 — Role-Specific MCQ Questions
              </h2>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#dee0fc]">
                {
                  mcqQuestions.filter((q) => Boolean(currentMcqAnswers[String(q.id)]))
                    .length
                }{' '}
                / {mcqQuestions.length} Answered
              </span>
            </div>
            <p className="text-sm text-[#b5bac1]">
              Select exactly one option (A–E) for each scenario. Every question is mandatory.
            </p>
          </div>

          {mcqQuestions.map((q) => {
            const selectedKey = currentMcqAnswers[String(q.id)] || '';
            return (
              <div
                key={q.id}
                className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 space-y-4"
              >
                <div className="space-y-1">
                  <p className="font-mono tabular-nums text-xs font-semibold text-[#5865f2]">
                    MCQ {q.sortOrder} of 5
                  </p>
                  <h3 className="text-base font-semibold text-white leading-snug">
                    {q.prompt}
                  </h3>
                </div>

                <div className="space-y-2.5" role="radiogroup" aria-label={q.prompt}>
                  {(q.options || []).map((opt) => {
                    const isChecked = selectedKey === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        role="radio"
                        aria-checked={isChecked}
                        onClick={() => {
                          if (!selectedRole) return;
                          setValidationError('');
                          setMcqByRole((prev) => ({
                            ...prev,
                            [selectedRole]: {
                              ...(prev[selectedRole] || {}),
                              [String(q.id)]: opt.key,
                            },
                          }));
                        }}
                        className={`w-full flex items-start gap-3.5 rounded-lg border px-4 py-3 text-left transition-all duration-150 ${
                          isChecked
                            ? 'border-[#5865f2] bg-[#5865f2]/20 text-white'
                            : 'border-white/8 bg-[#313338] text-[#dbdee1] hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <span
                          className={`font-mono text-xs font-bold mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded ${
                            isChecked
                              ? 'bg-[#5865f2] text-white'
                              : 'bg-[#1e1f22] text-[#b5bac1]'
                          }`}
                        >
                          {opt.key}
                        </span>
                        <span className="text-sm leading-relaxed pt-0.5">{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* =================================================================
          STEP 4: WRITTEN QUESTIONS
      ================================================================= */}
      {step === 4 && (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-white">
                Step 4 — Written Questions
              </h2>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#dee0fc]">
                {
                  writtenQuestions.filter(
                    (q) => (currentWrittenAnswers[String(q.id)] || '').trim().length >= 5,
                  ).length
                }{' '}
                / {writtenQuestions.length} Completed
              </span>
            </div>
            <p className="text-sm text-[#b5bac1]">
              Answer all 5 written questions thoughtfully in your own words. Senior staff evaluate written responses manually.
            </p>
          </div>

          {writtenQuestions.map((q) => {
            const value = currentWrittenAnswers[String(q.id)] || '';
            return (
              <div
                key={q.id}
                className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-mono tabular-nums text-xs font-semibold text-[#5865f2]">
                      Question {q.sortOrder} of 10
                    </p>
                    <label
                      htmlFor={`written-${q.id}`}
                      className="block text-base font-semibold text-white leading-snug"
                    >
                      {q.prompt}
                    </label>
                  </div>
                  <span className="font-mono tabular-nums text-xs text-[#80848e] shrink-0">
                    {value.trim().length} / 4000
                  </span>
                </div>

                <textarea
                  id={`written-${q.id}`}
                  rows={5}
                  maxLength={4000}
                  value={value}
                  onChange={(e) => {
                    if (!selectedRole) return;
                    setValidationError('');
                    const nextVal = e.target.value;
                    setWrittenByRole((prev) => ({
                      ...prev,
                      [selectedRole]: {
                        ...(prev[selectedRole] || {}),
                        [String(q.id)]: nextVal,
                      },
                    }));
                  }}
                  placeholder="Write a clear, genuine, well-structured response..."
                  className="w-full rounded-lg border border-white/10 bg-[#1e1f22] px-4 py-3 text-sm text-white placeholder:text-[#6d6f78] focus:border-[#5865f2] focus:outline-none resize-y min-h-[130px]"
                />
              </div>
            );
          })}
        </div>
      )}

      {/* =================================================================
          STEP 5: TERMS & FINAL REVIEW
      ================================================================= */}
      {step === 5 && (
        <div className="space-y-6">
          <div className="rounded-xl border border-white/8 bg-[#2b2d31] p-6 sm:p-8 space-y-6">
            <div className="border-b border-white/8 pb-4 space-y-1">
              <h2 className="font-display text-xl font-bold text-white">
                Step 5 — Terms &amp; Final Review
              </h2>
              <p className="text-sm text-[#b5bac1]">
                Verify your details and confirm all four mandatory declarations before submitting.
              </p>
            </div>

            {/* Summary */}
            <div className="grid gap-4 sm:grid-cols-2 rounded-xl border border-white/8 bg-[#313338] p-5 text-sm">
              <div>
                <p className="text-xs text-[#b5bac1]">Discord Username</p>
                <p className="font-semibold text-white mt-0.5">
                  {personalInfo.discordUsername}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#b5bac1]">Discord User ID</p>
                <p className="font-mono text-white mt-0.5">{personalInfo.discordUserId}</p>
              </div>
              <div>
                <p className="text-xs text-[#b5bac1]">Applied Position</p>
                <p className="font-semibold text-[#dee0fc] mt-0.5">
                  {selectedRole ? STAFF_ROLES[selectedRole].title : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#b5bac1]">Age &amp; Language</p>
                <p className="text-white mt-0.5">
                  <span className="font-mono tabular-nums">{personalInfo.age}</span> yrs ·{' '}
                  {personalInfo.preferredLanguage}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#b5bac1]">Daily Hours &amp; Timezone</p>
                <p className="text-white mt-0.5">
                  {personalInfo.dailyActiveHours} · {personalInfo.timezone}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#b5bac1]">Questionnaire Completion</p>
                <p className="font-mono tabular-nums text-[#23a559] font-semibold mt-0.5">
                  10 / 10 Questions Answered
                </p>
              </div>
            </div>

            {/* Condensed Rules Reference */}
            <div className="rounded-xl border border-white/8 bg-[#1e1f22] p-5 space-y-3">
              <p className="text-xs font-semibold text-white">
                Deadline | Indian Recruitment Rules Summary
              </p>
              <ol className="space-y-1.5 text-xs text-[#b5bac1] max-h-48 overflow-y-auto pr-2">
                {TERMS_AND_CONDITIONS.map((rule, idx) => (
                  <li key={rule}>
                    <span className="font-mono text-[#5865f2] mr-1.5">{idx + 1}.</span>
                    {rule}
                  </li>
                ))}
              </ol>
            </div>

            {/* Four Mandatory Checkboxes */}
            <div className="space-y-3 pt-2">
              <label className="flex items-start gap-3 rounded-lg border border-white/8 bg-[#313338] px-4 py-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreements.genuine}
                  onChange={(e) =>
                    setAgreements((a) => ({ ...a, genuine: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#1e1f22] text-[#5865f2] focus:ring-[#5865f2]"
                />
                <span className="text-sm text-white">
                  I confirm that all information provided is genuine.
                </span>
              </label>

              <label className="flex items-start gap-3 rounded-lg border border-white/8 bg-[#313338] px-4 py-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreements.terms}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAgreements((a) => ({ ...a, terms: checked }));
                    onSyncTermsAgreed(checked);
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#1e1f22] text-[#5865f2] focus:ring-[#5865f2]"
                />
                <span className="text-sm text-white">
                  I have read and agree to all Terms &amp; Conditions.
                </span>
              </label>

              <label className="flex items-start gap-3 rounded-lg border border-white/8 bg-[#313338] px-4 py-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreements.noAsking}
                  onChange={(e) =>
                    setAgreements((a) => ({ ...a, noAsking: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#1e1f22] text-[#5865f2] focus:ring-[#5865f2]"
                />
                <span className="text-sm text-white">
                  I understand that asking about pending applications is prohibited.
                </span>
              </label>

              <label className="flex items-start gap-3 rounded-lg border border-white/8 bg-[#313338] px-4 py-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreements.rejectionRule}
                  onChange={(e) =>
                    setAgreements((a) => ({ ...a, rejectionRule: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#1e1f22] text-[#5865f2] focus:ring-[#5865f2]"
                />
                <span className="text-sm text-white">
                  I understand that rejection does not guarantee another opportunity.
                </span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          STEP 6: SUBMISSION CONFIRMATION
      ================================================================= */}
      {step === 6 && confirmation && (
        <div className="rounded-xl border border-[#23a559]/40 bg-[#2b2d31] p-6 sm:p-10 space-y-8">
          <div className="space-y-3 text-center max-w-xl mx-auto">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#23a559]/15 border border-[#23a559]/40">
              <CheckCircle2 className="w-7 h-7 text-[#23a559]" />
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              APPLICATION SUBMITTED SUCCESSFULLY!
            </h2>
            <p className="text-sm text-[#b5bac1] leading-relaxed">
              Thank you for applying to Deadline | Indian. Your application has been received and is awaiting staff review.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#1e1f22] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs text-[#b5bac1]">Unique Application Reference ID</p>
              <p className="font-mono text-2xl font-bold tracking-wider text-white mt-1">
                {confirmation.referenceId}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyReferenceId}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#5865f2] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4752c4] transition-colors shrink-0"
            >
              {copiedRef ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedRef ? 'Copied Reference ID' : 'Copy Reference ID'}
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3 rounded-xl border border-white/8 bg-[#313338] p-5 text-sm">
            <div>
              <p className="text-xs text-[#b5bac1]">Discord Username</p>
              <p className="font-semibold text-white mt-0.5">
                {confirmation.discordUsername}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#b5bac1]">Discord User ID</p>
              <p className="font-mono text-white mt-0.5">{confirmation.discordUserId}</p>
            </div>
            <div>
              <p className="text-xs text-[#b5bac1]">Applied Position</p>
              <p className="font-semibold text-[#dee0fc] mt-0.5">
                {confirmation.roleTitle}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#b5bac1]">Submission Date</p>
              <p className="font-mono tabular-nums text-white mt-0.5">
                {new Date(confirmation.submittedAt).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#b5bac1]">MCQ Score</p>
              <p className="font-mono tabular-nums font-semibold text-white mt-0.5">
                {confirmation.mcqScore} / 25
              </p>
            </div>
            <div>
              <p className="text-xs text-[#b5bac1]">Application Status</p>
              <p className="font-semibold text-[#23a559] mt-0.5">{confirmation.status}</p>
            </div>
          </div>

          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={onExitToPortal}
              className="rounded-lg bg-[#313338] border border-white/10 px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#3a3c42] transition-colors"
            >
              Return to Portal Home
            </button>
          </div>
        </div>
      )}

      {/* Navigation Footer for Steps 1–5 */}
      {step < 6 && (
        <div className="flex items-center justify-between gap-4 border-t border-white/8 pt-6">
          <button
            type="button"
            onClick={handlePrevious}
            disabled={step === 1 || submitting}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#2b2d31] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#313338] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Previous
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-2 rounded-lg bg-[#5865f2] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#4752c4] transition-colors"
            >
              Next Step
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmitApplication}
              disabled={!canSubmitFinal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#23a559] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1e8e4c] disabled:bg-[#3f4147] disabled:text-[#80848e] disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Submitting Application...
                </>
              ) : (
                'Submit Application'
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
