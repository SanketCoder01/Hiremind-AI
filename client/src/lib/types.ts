export type Role = 'candidate' | 'recruiter';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  emailVerified: boolean;
  avatarPath?: string | null;
  headline?: string | null;
  company?: string | null;
  designation?: string | null;
}

export type Priority = 'mandatory' | 'preferred' | 'optional';
export type ReqCategory = 'skill' | 'education' | 'experience' | 'location' | 'certification' | 'employment' | 'other';

export interface Requirement {
  id: string;
  category: ReqCategory;
  priority: Priority;
  label: string;
  skill?: string;
  minLevel?: 'any' | 'diploma' | 'bachelor' | 'master' | 'phd';
  fields?: string[];
  minYears?: number;
  maxYears?: number;
  minInternships?: number;
  cities?: string[];
  states?: string[];
  workModes?: ('remote' | 'hybrid' | 'onsite')[];
  keywords?: string[];
  source?: string;
}

export interface JDAnalysis {
  jobTitle: string;
  summary: string;
  employmentType: string[];
  responsibilities: string[];
  requirements: Requirement[];
}

export interface AnalysisRecord {
  data: JDAnalysis;
  engine: 'llm' | 'rules';
  model: string | null;
  warnings: string[];
  edited: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Evidence {
  requirement: string;
  skill?: string;
  sourceType: 'project' | 'internship' | 'certification' | 'education' | 'skill' | 'profile' | 'preferences';
  sourceId?: string;
  sourceTitle: string;
  excerpt: string;
  evidenceType: string;
  strength: number;
  inferred: boolean;
  linkUrl?: string | null;
  linkStatus?: 'not_verified' | 'no_link';
}

export type ReqStatus = 'demonstrated' | 'claimed' | 'related' | 'met' | 'partial' | 'unmet' | 'review';

export interface RequirementResult {
  requirementId: string;
  label: string;
  category: ReqCategory;
  priority: Priority;
  status: ReqStatus;
  satisfied: boolean;
  strength: number;
  explanation: string;
  evidence: Evidence[];
}

export interface HiddenSkill {
  skill: string;
  sourceType: 'project' | 'internship';
  sourceId: string;
  sourceTitle: string;
  excerpt: string;
  confidence: 'high' | 'medium' | 'low';
  verificationStatus: string;
  linkUrl?: string | null;
}

export type PipelineStatus = 'matched' | 'shortlisted' | 'interview_invited' | 'interview_scheduled' | 'interview_completed' | 'selected' | 'rejected';

export interface MatchEntry {
  id: string;
  shortlistId: string;
  candidateId: string;
  rank: number | null;
  score: number;
  eligible: boolean;
  breakdown: { key: string; label: string; weight: number; value: number; points: number }[];
  requirements: RequirementResult[];
  hiddenSkills: HiddenSkill[];
  explanation: string;
  status: PipelineStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Placement {
  company: string;
  jobTitle: string | null;
  at: string;
  byYou: boolean;
}

export interface PlacementInfo {
  placed: boolean;
  openToOffers: boolean;
  placements: Placement[];
}

export interface LinkCheck {
  url: string;
  status: 'verified' | 'reachable' | 'mismatch' | 'not_found' | 'unreachable' | 'not_github' | 'error';
  checkedAt: string;
  repo?: { fullName: string; description?: string | null; stars: number; pushedAt?: string | null; languages: string[]; topics: string[] } | null;
  profile?: { login: string; publicRepos: number; followers: number; languages: string[] } | null;
  matchedSkills: string[];
  unmatchedSkills: string[];
  message: string;
}

export interface CandidateCardData {
  id: string;
  fullName: string;
  headline?: string | null;
  city?: string | null;
  state?: string | null;
  region: string;
  avatarPath?: string | null;
  education: string | null;
  institution: string | null;
  graduationYear: number | null;
  skills: string[];
  projects: number;
  internships: number;
  experience: number;
  certifications: number;
  workModes: string[];
  preferredLocations: string[];
  experienceYears?: number;
  placement?: PlacementInfo;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, any>;
  read: boolean;
  createdAt: string;
}

export interface Activity {
  id: string;
  type: string;
  message: string;
  meta: Record<string, any>;
  createdAt: string;
}

export interface Interview {
  id: string;
  matchId: string;
  candidateId: string;
  date: string | null;
  time: string | null;
  durationMin: number;
  mode: 'video' | 'phone' | 'onsite';
  meetingLink: string | null;
  location: string | null;
  status: 'invited' | 'scheduled' | 'completed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
  candidateName?: string;
  jobTitle?: string;
  company?: string;
  feedback?: string | null;
  rating?: number | null;
  shortlistId?: string;
  pipelineStatus?: PipelineStatus;
}

export interface LlmInfo {
  available: boolean;
  provider: string | null;
  model: string | null;
}
