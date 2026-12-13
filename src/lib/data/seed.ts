import { enforceEvidenceGrounding } from "../domain/quote-verifier";
import { buildGapTargetedQuestions, computeWeightedRubricScore } from "../domain/rubric";
import { addDaysIso, formatIsoDate, getPublicHoliday, isWeekendIso } from "../domain/scheduler";
import {
  CandidateEvaluation,
  HiringState,
  Interviewer,
  JobRole,
} from "../storage/types";

export interface SampleCvFixture {
  id: string;
  roleId: string;
  fileName: string;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  detectedLanguage: "en" | "ro" | "ru";
  yearsExperience: number;
  rawCvText: string;
}

export const SEED_ROLES: JobRole[] = [
  {
    id: "role_fs_ts",
    title: "Senior Full-Stack TypeScript Engineer",
    titleRo: "Inginer Senior Full-Stack TypeScript",
    department: "Platform Engineering",
    location: "Chisinau / Remote (EU)",
    status: "active",
    jdText:
      "We are hiring a Senior Full-Stack TypeScript Engineer to build high-reliability SaaS workflows in Next.js, React 19, PostgreSQL/Supabase, and automated testing (Vitest/Playwright). Production experience with LLM APIs, strict Zod schema validation, and deterministic fallback architecture is strongly preferred.",
    criteria: [
      {
        id: "crit_ts_next",
        label: "TypeScript & Next.js App Router",
        labelRo: "TypeScript & Next.js App Router",
        category: "must_have",
        weight: 10,
        minYears: 3,
        keywords: ["typescript", "next.js", "nextjs", "react"],
      },
      {
        id: "crit_pg_sql",
        label: "PostgreSQL / Supabase & Row-Level Security",
        labelRo: "PostgreSQL / Supabase și Row-Level Security",
        category: "must_have",
        weight: 9,
        minYears: 2,
        keywords: ["postgres", "postgresql", "supabase", "rls", "sql"],
      },
      {
        id: "crit_testing",
        label: "Automated Testing (Vitest / Jest / Playwright)",
        labelRo: "Testare automată (Vitest / Jest / Playwright)",
        category: "must_have",
        weight: 8,
        minYears: null,
        keywords: ["vitest", "jest", "playwright", "e2e", "unit test", "testare"],
      },
      {
        id: "crit_ai_zod",
        label: "LLM Integration & Zod Schema Validation",
        labelRo: "Integrare LLM și validare schemă Zod",
        category: "nice_to_have",
        weight: 7,
        minYears: null,
        keywords: ["llm", "gemini", "openai", "anthropic", "zod", "structured output"],
      },
      {
        id: "crit_perf_ci",
        label: "CI/CD Pipelines & Performance Profiling",
        labelRo: "Pipeline-uri CI/CD și optimizare performanță",
        category: "nice_to_have",
        weight: 5,
        minYears: null,
        keywords: ["github actions", "ci/cd", "docker", "vercel", "lighthouse", "profiling"],
      },
    ],
  },
  {
    id: "role_perf_mkt",
    title: "Performance Marketing Specialist",
    titleRo: "Specialist Performance Marketing",
    department: "Growth & Demand",
    location: "Chisinau / Hybrid",
    status: "active",
    jdText:
      "We need a Performance Marketing Specialist to manage B2B paid acquisition across Google Ads, Meta Ads, and LinkedIn Campaign Manager, own GA4 conversion attribution, run A/B landing page experiments, and report CAC/ROAS weekly.",
    criteria: [
      {
        id: "crit_paid_ads",
        label: "Google Ads & Meta / LinkedIn Paid Acquisition",
        labelRo: "Google Ads & achiziție plătită Meta / LinkedIn",
        category: "must_have",
        weight: 10,
        minYears: 2,
        keywords: ["google ads", "meta ads", "linkedin ads", "ppc", "paid acquisition"],
      },
      {
        id: "crit_ga4_attr",
        label: "GA4 Analytics & Conversion Attribution",
        labelRo: "Analiză GA4 și atribuire conversii",
        category: "must_have",
        weight: 9,
        minYears: null,
        keywords: ["ga4", "google analytics", "gtm", "tag manager", "attribution", "atribuire"],
      },
      {
        id: "crit_cro_ab",
        label: "Landing Page CRO & A/B Testing",
        labelRo: "Optimizare conversie (CRO) și teste A/B",
        category: "nice_to_have",
        weight: 7,
        minYears: null,
        keywords: ["a/b", "cro", "conversion rate", "landing page", "optiuni", "experiment"],
      },
      {
        id: "crit_b2b_saas",
        label: "B2B SaaS Funnel & ROAS / CAC Reporting",
        labelRo: "Funnel B2B SaaS și raportare ROAS / CAC",
        category: "nice_to_have",
        weight: 6,
        minYears: null,
        keywords: ["roas", "cac", "ltv", "b2b", "saas", "hubspot"],
      },
    ],
  },
];

export const SAMPLE_CV_FIXTURES: SampleCvFixture[] = [
  {
    id: "sample_radug",
    roleId: "role_fs_ts",
    fileName: "Radu_Gheorghita_Senior_TS_CV.pdf",
    fullName: "Radu Gheorghiță",
    email: "radu.gheorghita@example.md",
    phone: "+373 69 441 820",
    location: "Chișinău, Moldova",
    detectedLanguage: "en",
    yearsExperience: 5.5,
    rawCvText: [
      "RADU GHEORGHITA",
      "Senior Full-Stack TypeScript Engineer | Chisinau, Moldova | radu.gheorghita@example.md | +373 69 441 820",
      "EXPERIENCE",
      "Lead Product Engineer, FinFlow SaaS (2022 - Present, 4 years)",
      "- Architected multi-tenant billing and compliance portals using Next.js App Router, React 19, and strict TypeScript.",
      "- Designed PostgreSQL schemas on Supabase with Row-Level Security policies and zero-downtime migrations.",
      "- Built Gemini and OpenAI extraction pipelines validated with Zod schemas and deterministic rule fallbacks.",
      "- Maintained 94% branch test coverage using Vitest and automated Playwright E2E checks in GitHub Actions CI/CD.",
      "Full-Stack Developer, WebCraft Studio (2020 - 2022, 2 years)",
      "- Delivered React dashboards and Node.js REST APIs deployed on Vercel.",
    ].join("\n"),
  },
  {
    id: "sample_irina_ro",
    roleId: "role_fs_ts",
    fileName: "Irina_Ceban_Backend_CV_RO.docx",
    fullName: "Irina Ceban",
    email: "irina.ceban@example.md",
    phone: "+373 60 318 905",
    location: "Chișinău, Moldova",
    detectedLanguage: "ro",
    yearsExperience: 3.0,
    rawCvText: [
      "IRINA CEBAN",
      "Inginer Software Full-Stack | Chișinău | irina.ceban@example.md | +373 60 318 905",
      "EXPERIENȚĂ PROFESIONALĂ",
      "Software Engineer, CloudBridge SRL (2023 - Prezent, 3 ani)",
      "- Dezvoltare aplicații web în TypeScript, React și Next.js pentru portaluri de logistică.",
      "- Integrare bază de date PostgreSQL și scriere proceduri SQL optimizate pentru raportare.",
      "- Configurare pipeline-uri CI/CD în GitHub Actions și deploy automat pe Vercel.",
      "Notă: Experiență practică pe frontend și API, fără framework-uri de testare automată menționate formal în echipa anterioară.",
    ].join("\n"),
  },
  {
    id: "sample_andrei_ru",
    roleId: "role_fs_ts",
    fileName: "Andrei_Moroz_Fullstack_RU.txt",
    fullName: "Andrei Moroz",
    email: "andrei.moroz@example.md",
    phone: "+373 79 204 115",
    location: "Bălți, Moldova",
    detectedLanguage: "ru",
    yearsExperience: 2.0,
    rawCvText: [
      "АНДРЕЙ МОРОЗ (Andrei Moroz)",
      "Full-Stack Developer | Balti | andrei.moroz@example.md | +373 79 204 115",
      "ОПЫТ РАБОТЫ",
      "Frontend & Node.js Developer, RetailTech (2024 - 2026, 2 years)",
      "- Разработка интерфейсов на React и TypeScript, интеграция Next.js API routes.",
      "- Написание unit-тестов на Vitest и базовых E2E сценариев на Playwright.",
      "- Работа с MongoDB и Redis для кэширования каталога товаров.",
    ].join("\n"),
  },
  {
    id: "sample_elena_mkt",
    roleId: "role_perf_mkt",
    fileName: "Doina_Balan_Growth_Marketing.pdf",
    fullName: "Doina Bălan",
    email: "doina.balan@example.md",
    phone: "+373 68 712 409",
    location: "Chișinău, Moldova",
    detectedLanguage: "en",
    yearsExperience: 4.0,
    rawCvText: [
      "DOINA BALAN",
      "Performance Marketing Lead | Chisinau | doina.balan@example.md | +373 68 712 409",
      "EXPERIENCE",
      "Growth Marketing Manager, SaaSify EU (2022 - Present, 4 years)",
      "- Managed EUR 45k/month across Google Ads, Meta Ads, and LinkedIn Ads for B2B SaaS demand generation.",
      "- Built GA4 server-side conversion attribution and HubSpot multi-touch ROAS / CAC dashboards.",
      "- Led 28 landing page A/B testing experiments improving trial conversion rate by 19%.",
    ].join("\n"),
  },
];

function buildInitialCandidates(): CandidateEvaluation[] {
  const roleTs = SEED_ROLES[0];
  const raduFixture = SAMPLE_CV_FIXTURES[0];
  const irinaFixture = SAMPLE_CV_FIXTURES[1];

  const raduEvidence = [
    enforceEvidenceGrounding({
      rawCvText: raduFixture.rawCvText,
      criterion: roleTs.criteria[0],
      proposedTier: "verified",
      proposedQuote:
        "Architected multi-tenant billing and compliance portals using Next.js App Router, React 19, and strict TypeScript.",
      detectedYears: 5.5,
      rationaleEn: "5.5 years of TypeScript and Next.js App Router production ownership.",
      rationaleRo: "5,5 ani de experiență în producție cu TypeScript și Next.js App Router.",
    }),
    enforceEvidenceGrounding({
      rawCvText: raduFixture.rawCvText,
      criterion: roleTs.criteria[1],
      proposedTier: "verified",
      proposedQuote:
        "Designed PostgreSQL schemas on Supabase with Row-Level Security policies and zero-downtime migrations.",
      detectedYears: 4,
      rationaleEn: "Direct PostgreSQL, Supabase, and RLS policy design verified.",
      rationaleRo: "Experiență directă verificată cu PostgreSQL, Supabase și politici RLS.",
    }),
    enforceEvidenceGrounding({
      rawCvText: raduFixture.rawCvText,
      criterion: roleTs.criteria[2],
      proposedTier: "verified",
      proposedQuote:
        "Maintained 94% branch test coverage using Vitest and automated Playwright E2E checks in GitHub Actions CI/CD.",
      detectedYears: 4,
      rationaleEn: "Vitest unit coverage and Playwright E2E automation documented.",
      rationaleRo: "Acoperire Vitest și teste E2E Playwright documentate în CI/CD.",
    }),
    enforceEvidenceGrounding({
      rawCvText: raduFixture.rawCvText,
      criterion: roleTs.criteria[3],
      proposedTier: "verified",
      proposedQuote:
        "Built Gemini and OpenAI extraction pipelines validated with Zod schemas and deterministic rule fallbacks.",
      detectedYears: 2,
      rationaleEn: "Production LLM + Zod validation and fallback architecture proven.",
      rationaleRo: "Pipeline-uri LLM + Zod și fallback determinist dovedite în producție.",
    }),
    enforceEvidenceGrounding({
      rawCvText: raduFixture.rawCvText,
      criterion: roleTs.criteria[4],
      proposedTier: "verified",
      proposedQuote:
        "Maintained 94% branch test coverage using Vitest and automated Playwright E2E checks in GitHub Actions CI/CD.",
      detectedYears: 4,
      rationaleEn: "GitHub Actions CI/CD and Vercel deployments verified.",
      rationaleRo: "Pipeline-uri GitHub Actions CI/CD și deploy Vercel verificate.",
    }),
  ];
  const raduSummary = computeWeightedRubricScore(raduEvidence);

  const irinaEvidence = [
    enforceEvidenceGrounding({
      rawCvText: irinaFixture.rawCvText,
      criterion: roleTs.criteria[0],
      proposedTier: "verified",
      proposedQuote:
        "Dezvoltare aplicații web în TypeScript, React și Next.js pentru portaluri de logistică.",
      detectedYears: 3,
      rationaleEn: "3 years with TypeScript, React, and Next.js.",
      rationaleRo: "3 ani cu TypeScript, React și Next.js.",
    }),
    enforceEvidenceGrounding({
      rawCvText: irinaFixture.rawCvText,
      criterion: roleTs.criteria[1],
      proposedTier: "partial",
      proposedQuote:
        "Integrare bază de date PostgreSQL și scriere proceduri SQL optimizate pentru raportare.",
      detectedYears: 2,
      rationaleEn: "PostgreSQL and SQL present, but Supabase RLS not explicitly shown.",
      rationaleRo: "PostgreSQL și SQL prezente, dar Supabase RLS nu apare explicit.",
    }),
    enforceEvidenceGrounding({
      rawCvText: irinaFixture.rawCvText,
      criterion: roleTs.criteria[2],
      proposedTier: "missing",
      proposedQuote: null,
      detectedYears: null,
      rationaleEn: "No automated testing framework (Vitest/Jest/Playwright) evidenced in CV.",
      rationaleRo: "Niciun framework de testare automată (Vitest/Jest/Playwright) evidențiat în CV.",
    }),
    enforceEvidenceGrounding({
      rawCvText: irinaFixture.rawCvText,
      criterion: roleTs.criteria[3],
      proposedTier: "missing",
      proposedQuote: null,
      detectedYears: null,
      rationaleEn: "No LLM integration or Zod schema validation mentioned.",
      rationaleRo: "Fără mențiuni despre integrare LLM sau validare Zod.",
    }),
    enforceEvidenceGrounding({
      rawCvText: irinaFixture.rawCvText,
      criterion: roleTs.criteria[4],
      proposedTier: "verified",
      proposedQuote:
        "Configurare pipeline-uri CI/CD în GitHub Actions și deploy automat pe Vercel.",
      detectedYears: 2,
      rationaleEn: "GitHub Actions CI/CD and Vercel verified.",
      rationaleRo: "GitHub Actions CI/CD și Vercel verificate.",
    }),
  ];
  const irinaSummary = computeWeightedRubricScore(irinaEvidence);

  return [
    {
      id: "cand_radu_seed",
      roleId: roleTs.id,
      fullName: raduFixture.fullName,
      email: raduFixture.email,
      phone: raduFixture.phone,
      location: raduFixture.location,
      fileName: raduFixture.fileName,
      detectedLanguage: raduFixture.detectedLanguage,
      rawCvText: raduFixture.rawCvText,
      yearsExperience: raduFixture.yearsExperience,
      weightedScore: raduSummary.weightedScore,
      mustHavePassed: raduSummary.mustHavePassed,
      status: "INTERVIEW_SCHEDULED",
      decision: "shortlist",
      decisionNote: "Strong fit across all must-haves with verified Zod/LLM fallback experience.",
      decidedBy: "Elena Rusu (Head of Engineering)",
      decidedAt: "2026-12-10T10:15:00.000Z",
      criterionResults: raduEvidence,
      interviewQuestions: buildGapTargetedQuestions(roleTs, raduEvidence),
      engineUsed: "deterministic-fallback",
      screenedAt: "2026-12-10T09:50:00.000Z",
    },
    {
      id: "cand_irina_seed",
      roleId: roleTs.id,
      fullName: irinaFixture.fullName,
      email: irinaFixture.email,
      phone: irinaFixture.phone,
      location: irinaFixture.location,
      fileName: irinaFixture.fileName,
      detectedLanguage: irinaFixture.detectedLanguage,
      rawCvText: irinaFixture.rawCvText,
      yearsExperience: irinaFixture.yearsExperience,
      weightedScore: irinaSummary.weightedScore,
      mustHavePassed: irinaSummary.mustHavePassed,
      status: irinaSummary.recommendedStatus,
      decision: "pending",
      decisionNote: "",
      decidedBy: null,
      decidedAt: null,
      criterionResults: irinaEvidence,
      interviewQuestions: buildGapTargetedQuestions(roleTs, irinaEvidence),
      engineUsed: "deterministic-fallback",
      screenedAt: "2026-12-11T14:20:00.000Z",
    },
  ];
}

export function getDefaultStartDateIso(now: Date = new Date()): string {
  let cursor = formatIsoDate(now);
  for (let i = 0; i < 14; i++) {
    cursor = addDaysIso(cursor, 1);
    if (!isWeekendIso(cursor) && getPublicHoliday(cursor) === null) {
      return cursor;
    }
  }
  return cursor;
}

export const SEED_INTERVIEWERS: Interviewer[] = [
  {
    id: "int_elena",
    fullName: "Elena Rusu",
    roleTitle: "Head of Engineering",
    roleTitleRo: "Director Inginerie",
    email: "elena.rusu@nordicsoft.example.md",
    busyIntervals: [
      {
        startIso: "2026-12-14T07:00:00.000Z",
        endIso: "2026-12-14T09:00:00.000Z",
        label: "Architecture Steering Sync",
      },
      {
        startIso: "2026-12-15T11:00:00.000Z",
        endIso: "2026-12-15T12:30:00.000Z",
        label: "Quarterly Planning Review",
      },
    ],
  },
  {
    id: "int_dan",
    fullName: "Dan Cojocaru",
    roleTitle: "Staff Platform Architect",
    roleTitleRo: "Arhitect Principal Platformă",
    email: "dan.cojocaru@nordicsoft.example.md",
    busyIntervals: [
      {
        startIso: "2026-12-14T08:30:00.000Z",
        endIso: "2026-12-14T10:00:00.000Z",
        label: "Database Migration Dry-Run",
      },
      {
        startIso: "2026-12-16T08:00:00.000Z",
        endIso: "2026-12-16T10:30:00.000Z",
        label: "Security & RLS Audit",
      },
    ],
  },
  {
    id: "int_maria",
    fullName: "Maria Vlas",
    roleTitle: "Talent & Growth Lead",
    roleTitleRo: "Lider Talent și Creștere",
    email: "maria.vlas@nordicsoft.example.md",
    busyIntervals: [
      {
        startIso: "2026-12-14T12:00:00.000Z",
        endIso: "2026-12-14T13:30:00.000Z",
        label: "Hiring Calibration",
      },
    ],
  },
];

export function createSeedState(): HiringState {
  const candidates = buildInitialCandidates();

  return {
    version: 1,
    locale: "en",
    blindMode: false,
    selectedRoleId: SEED_ROLES[0].id,
    roles: SEED_ROLES,
    candidates,
    interviewers: SEED_INTERVIEWERS,
    scheduledInterviews: [
      {
        id: "sched_radu_1",
        candidateId: "cand_radu_seed",
        roleId: SEED_ROLES[0].id,
        interviewerIds: ["int_elena", "int_dan"],
        startIso: "2026-12-14T10:00:00.000Z",
        endIso: "2026-12-14T11:00:00.000Z",
        durationMinutes: 60,
        meetingLink: "https://meet.jit.si/hirescore-radu-panel",
        scorecardNotes: "Probe production LLM rate-limit fallback edge cases.",
        ratings: { crit_ts_next: 5, crit_pg_sql: 5, crit_testing: 4 },
        recommendation: "pending",
        status: "scheduled",
        createdAt: "2026-12-10T10:25:00.000Z",
      },
    ],
    auditLog: [
      {
        id: "aud_1",
        timestamp: "2026-12-10T09:50:00.000Z",
        actor: "autopilot",
        actorName: "Evidence Scorer",
        workflow: "screening",
        summaryEn: "Screened Radu Gheorghita for Senior Full-Stack TypeScript Engineer (100/100, 5 verified quotes).",
        summaryRo: "Evaluat Radu Gheorghiță pentru Inginer Senior Full-Stack TypeScript (100/100, 5 citate verificate).",
        minutesSaved: 18,
      },
      {
        id: "aud_2",
        timestamp: "2026-12-10T10:15:00.000Z",
        actor: "human",
        actorName: "Elena Rusu",
        workflow: "shortlist",
        summaryEn: "Approved Radu Gheorghita for technical interview panel and generated RFC-5545 .ics invite.",
        summaryRo: "Aprobat Radu Gheorghiță pentru panelul tehnic și generată invitația .ics RFC-5545.",
        minutesSaved: 12,
      },
      {
        id: "aud_3",
        timestamp: "2026-12-11T14:20:00.000Z",
        actor: "autopilot",
        actorName: "Evidence Scorer",
        workflow: "screening",
        summaryEn: "Screened Irina Ceban (50.0/100) and flagged Missing Must-Have on Automated Testing.",
        summaryRo: "Evaluată Irina Ceban (50,0/100) și marcat criteriu obligatoriu lipsă la Testare automată.",
        minutesSaved: 18,
      },
    ],
    outbox: [
      {
        id: "out_1",
        timestamp: "2026-12-10T10:26:00.000Z",
        channel: "slack",
        recipient: "#hiring-eng",
        subject: "Shortlist approved: Radu Gheorghita (100/100)",
        subjectRo: "Listă scurtă aprobată: Radu Gheorghiță (100/100)",
        bodyPreview:
          "Panel scheduled with Elena Rusu and Dan Cojocaru on 2026-12-14 12:00 EET. A4 Scorecard attached.",
        bodyPreviewRo:
          "Panel programat cu Elena Rusu și Dan Cojocaru pe 2026-12-14 12:00 EET. Fișa de evaluare A4 atașată.",
        payloadJson: {
          candidateId: "cand_radu_seed",
          roleId: "role_fs_ts",
          score: 100,
        },
        deliveryStatus: "sent",
        workflow: "shortlist",
      },
    ],
    policy: {
      passScoreThreshold: 70,
      blindModeDefault: false,
      defaultInterviewDuration: 60,
      webhookUrl: "",
    },
    metrics: {
      automatedTasksCount: 3,
      minutesSavedTotal: 48,
    },
  };
}
