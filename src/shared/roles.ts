export type StaffRoleId = 'VC_MODERATOR' | 'TICKET_SUPPORT' | 'CHAT_MODERATOR';

export type ApplicationStatus =
  | 'Pending'
  | 'Under Review'
  | 'Shortlisted'
  | 'Accepted'
  | 'Declined';

export type RecommendationTier =
  | 'Strong Candidate'
  | 'Potential Candidate'
  | 'Needs Further Review'
  | 'Weak Assessment';

export interface StaffRoleDefinition {
  id: StaffRoleId;
  title: string;
  shortTitle: string;
  description: string;
  responsibilities: string[];
  focusArea: string;
}

export const STAFF_ROLES: Record<StaffRoleId, StaffRoleDefinition> = {
  VC_MODERATOR: {
    id: 'VC_MODERATOR',
    title: 'VC Moderator',
    shortTitle: 'VC Mod',
    description:
      'Keep voice channels welcoming, orderly, and free from disruption through calm, decisive moderation.',
    focusArea: 'Voice Channels & Live Audio Moderation',
    responsibilities: [
      'Manage voice channels.',
      'Handle abusive behavior in VC.',
      'Control unnecessary disturbances.',
      'Handle members disrupting voice conversations.',
      'Maintain a respectful voice environment.',
      'Coordinate with senior staff.',
    ],
  },
  TICKET_SUPPORT: {
    id: 'TICKET_SUPPORT',
    title: 'Ticket Support Staff',
    shortTitle: 'Ticket Support',
    description:
      'Deliver accurate, confidential assistance inside member support tickets and escalate complex cases cleanly.',
    focusArea: 'Member Support & Confidential Ticket Handling',
    responsibilities: [
      'Handle member support tickets.',
      'Understand member problems.',
      'Provide accurate assistance.',
      'Handle complaints professionally.',
      'Maintain ticket confidentiality.',
      'Escalate complicated issues to senior staff.',
    ],
  },
  CHAT_MODERATOR: {
    id: 'CHAT_MODERATOR',
    title: 'Chat Moderator',
    shortTitle: 'Chat Mod',
    description:
      'Protect text channels from spam, toxicity, and rule violations while fostering a healthy community vibe.',
    focusArea: 'Text Channels & Community Health',
    responsibilities: [
      'Monitor text channels.',
      'Handle abusive language.',
      'Manage spam and unwanted links.',
      'Stop toxic arguments.',
      'Enforce server rules.',
      'Maintain a friendly community environment.',
    ],
  },
};

export const STAFF_ROLE_LIST: StaffRoleDefinition[] = [
  STAFF_ROLES.VC_MODERATOR,
  STAFF_ROLES.TICKET_SUPPORT,
  STAFF_ROLES.CHAT_MODERATOR,
];

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'Pending',
  'Under Review',
  'Shortlisted',
  'Accepted',
  'Declined',
];

export const TERMS_AND_CONDITIONS: string[] = [
  'All information and requirements may change at any time.',
  'Read all instructions carefully before applying.',
  'Asking staff members about pending applications is strictly prohibited.',
  'Repeatedly asking about application status can result in disqualification or blacklisting.',
  'If rejected, respect the decision. Do not create unnecessary tickets, argue, or beg for another chance.',
  'Accepted applicants must have a working microphone if their role requires voice communication.',
  'Applicants must be active, responsible, mature, and respectful.',
  'Interviews may be conducted in English, Hindi, or both.',
  'All information submitted must be genuine.',
  'Staff members must follow server rules and respect the staff hierarchy.',
];

export const DEFAULT_REQUIREMENTS: string[] = [
  'Minimum Age: 16+',
  'Must have a Discord account.',
  'Previous community engagement is preferred.',
  "Must understand Deadline | Indian's rules.",
  'Good communication skills.',
  'Responsible and mature behavior.',
  'Ability to handle conflicts.',
  'Understanding of humor and sarcasm.',
  'Willingness to work with other staff members.',
  'Must be honest and professional.',
];

export const DEFAULT_INSTRUCTIONS =
  'Complete all six steps accurately. Answer every multiple-choice scenario and written prompt in your own words without copying templates or rushing responses.';

export const PREFERRED_LANGUAGES = ['English', 'Hindi', 'Both'] as const;
export const DAILY_ACTIVE_HOURS = [
  '1–2 Hours',
  '3–4 Hours',
  '5–6 Hours',
  '7–8 Hours',
  '8+ Hours',
] as const;
export const VOICE_INTERVIEW_OPTIONS = ['Yes', 'No'] as const;
export const PREVIOUS_EXPERIENCE_OPTIONS = ['Yes', 'No', 'Beginner'] as const;

export function getRecommendationTier(totalScore: number): RecommendationTier {
  if (totalScore >= 40) return 'Strong Candidate';
  if (totalScore >= 30) return 'Potential Candidate';
  if (totalScore >= 20) return 'Needs Further Review';
  return 'Weak Assessment';
}

export function isValidStaffRole(value: unknown): value is StaffRoleId {
  return (
    value === 'VC_MODERATOR' ||
    value === 'TICKET_SUPPORT' ||
    value === 'CHAT_MODERATOR'
  );
}
