import type {
  ApplicationStatus,
  RecommendationTier,
  StaffRoleId,
} from './roles.ts';

export interface PortalConfig {
  isRecruitmentOpen: boolean;
  rolesEnabled: Record<StaffRoleId, boolean>;
  requirements: string[];
  instructions: string;
  updatedAt: string;
}

export interface PublicQuestion {
  id: number;
  code: string;
  role: StaffRoleId;
  questionType: 'MCQ' | 'WRITTEN';
  sortOrder: number;
  prompt: string;
  options: Array<{ key: 'A' | 'B' | 'C' | 'D' | 'E'; text: string }> | null;
}

export interface PersonalInfoForm {
  discordUsername: string;
  discordUserId: string;
  age: string;
  preferredLanguage: 'English' | 'Hindi' | 'Both' | '';
  dailyActiveHours: string;
  timezone: string;
  voiceInterviewAvailable: 'Yes' | 'No' | '';
  previousExperience: 'Yes' | 'No' | 'Beginner' | '';
}

export interface AgreementsForm {
  genuine: boolean;
  terms: boolean;
  noAsking: boolean;
  rejectionRule: boolean;
}

export interface SubmissionConfirmation {
  referenceId: string;
  discordUsername: string;
  discordUserId: string;
  role: StaffRoleId;
  roleTitle: string;
  submittedAt: string;
  mcqScore: number;
  status: string;
}

export interface AdminProfile {
  id: number;
  email: string;
  displayName: string;
  role: string;
}

export interface AdminOverviewSummary {
  total: number;
  vcModerator: number;
  ticketSupport: number;
  chatModerator: number;
  pending: number;
  underReview: number;
  shortlisted: number;
  accepted: number;
  declined: number;
}

export interface AdminApplicationRow {
  id: number;
  referenceId: string;
  role: StaffRoleId;
  status: ApplicationStatus;
  mcqScore: number;
  writtenScore: number;
  totalScore: number;
  submittedAt: string;
  updatedAt: string;
  discordUsername: string;
  discordUserId: string;
  age: number;
  preferredLanguage: string;
  dailyActiveHours: string;
  previousExperience: string;
  recommendationTier: RecommendationTier | null;
}

export interface AdminApplicationDetail {
  application: {
    id: number;
    referenceId: string;
    applicantId: number;
    role: StaffRoleId;
    status: ApplicationStatus;
    mcqScore: number;
    writtenScore: number;
    totalScore: number;
    agreedGenuine: boolean;
    agreedTerms: boolean;
    agreedNoAsking: boolean;
    agreedRejectionRule: boolean;
    submittedAt: string;
    updatedAt: string;
  };
  applicant: {
    id: number;
    discordUsername: string;
    discordUserId: string;
    age: number;
    preferredLanguage: string;
    dailyActiveHours: string;
    timezone: string;
    voiceInterviewAvailable: string;
    previousExperience: string;
  };
  evaluation: {
    applicationId: number;
    evaluatorEmail: string;
    privateNotes: string;
    recommendationTier: RecommendationTier;
    updatedAt: string;
  };
  mcqResponses: Array<{
    responseId: number;
    questionId: number;
    sortOrder: number;
    prompt: string;
    options: Array<{ key: 'A' | 'B' | 'C' | 'D' | 'E'; text: string }>;
    selectedOption: string;
    correctOption: string;
    isCorrect: boolean;
    marksAwarded: number;
  }>;
  writtenResponses: Array<{
    responseId: number;
    questionId: number;
    sortOrder: number;
    prompt: string;
    answerText: string;
    marksAwarded: number;
    adminComment: string;
  }>;
  statusHistory: Array<{
    id: number;
    previousStatus: string | null;
    newStatus: string;
    changedByEmail: string;
    note: string;
    createdAt: string;
  }>;
}

export interface AdminSettingsPayload {
  isRecruitmentOpen: boolean;
  vcModEnabled: boolean;
  ticketSupportEnabled: boolean;
  chatModEnabled: boolean;
  requirements: string[];
  instructions: string;
  hasWebhookConfigured: boolean;
  webhookPreview: string;
  updatedAt: string;
}

export interface AdminUserRecord {
  id: number;
  email: string;
  displayName: string;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}
