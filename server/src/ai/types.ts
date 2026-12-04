import type { EduLevel } from './taxonomy.js';

export type Priority = 'mandatory' | 'preferred' | 'optional';
export type ReqCategory = 'skill' | 'education' | 'experience' | 'location' | 'certification' | 'employment' | 'other';

export interface Requirement {
  id: string;
  category: ReqCategory;
  priority: Priority;
  label: string;
  /** canonical skill for category=skill */
  skill?: string;
  /** education */
  minLevel?: EduLevel;
  fields?: string[];
  /** experience */
  minYears?: number;
  maxYears?: number;
  minInternships?: number;
  /** location */
  cities?: string[];
  states?: string[];
  workModes?: ('remote' | 'hybrid' | 'onsite')[];
  /** certification keywords */
  keywords?: string[];
  /** original line from the JD this was extracted from */
  source?: string;
}

export interface JDAnalysis {
  jobTitle: string;
  summary: string;
  employmentType: string[];
  responsibilities: string[];
  requirements: Requirement[];
}

export interface AnalysisResult {
  analysis: JDAnalysis;
  engine: 'llm' | 'rules';
  model: string | null;
  warnings: string[];
}

/** Candidate data as seen by the matching engine. Protected characteristics are NOT included. */
export interface CandidateBundle {
  id: string;
  fullName: string;
  email?: string;
  headline?: string | null;
  summary?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  employmentStatus?: string | null;
  avatarPath?: string | null;
  githubUrl?: string | null;
  linkedinUrl?: string | null;
  portfolioUrl?: string | null;
  /** Result of the GitHub evidence check for the profile GitHub link, if it has been run. */
  githubCheck?: unknown;
  /** Plain text extracted from the uploaded resume (PDF/DOCX), if any. */
  resumeText?: string | null;
  skills: { id: string; name: string; category: string; proficiency: string; years: number }[];
  education: {
    id: string;
    degree: string;
    specialization?: string | null;
    institution: string;
    university?: string | null;
    startYear?: number | null;
    graduationYear?: number | null;
    score?: string | null;
    coursework?: string | null;
  }[];
  projects: {
    id: string;
    title: string;
    description: string;
    technologies: string[];
    skillsDemonstrated: string[];
    startDate?: string | null;
    endDate?: string | null;
    githubUrl?: string | null;
    liveUrl?: string | null;
    demoUrl?: string | null;
    /** Result of the GitHub evidence check, if it has been run. */
    linkCheck?: unknown;
  }[];
  internships: {
    id: string;
    organization: string;
    role: string;
    kind: string;
    startDate?: string | null;
    endDate?: string | null;
    responsibilities?: string | null;
    technologies: string[];
    achievements?: string | null;
    links: string[];
  }[];
  certifications: {
    id: string;
    name: string;
    issuer: string;
    issueDate?: string | null;
    credentialId?: string | null;
    verificationUrl?: string | null;
  }[];
  preferences: {
    preferredStates: string[];
    preferredCities: string[];
    workModes: string[];
    jobTypes: string[];
    openToRelocate: boolean;
  };
}

export type EvidenceType =
  | 'Project Demonstration'
  | 'Internship Experience'
  | 'Work Experience'
  | 'Certification'
  | 'Coursework'
  | 'Explicit Skill Claim'
  | 'Resume Mention'
  | 'Related Technology'
  | 'Profile Data';

export interface Evidence {
  requirement: string;
  skill?: string;
  sourceType: 'project' | 'internship' | 'certification' | 'education' | 'skill' | 'resume' | 'profile' | 'preferences';
  sourceId?: string;
  sourceTitle: string;
  excerpt: string;
  evidenceType: EvidenceType;
  strength: number; // 0..1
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

export interface MatchResult {
  candidateId: string;
  eligible: boolean;
  score: number;
  breakdown: { key: string; label: string; weight: number; value: number; points: number }[];
  requirements: RequirementResult[];
  missingMandatory: string[];
  hiddenSkills: HiddenSkill[];
  explanation: string;
}
