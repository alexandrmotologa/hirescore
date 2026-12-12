export interface Dictionary {
  appName: string;
  tagline: string;
  nav: {
    commandCenter: string;
    screening: string;
    interviews: string;
    roles: string;
  };
  common: {
    demoGuide: string;
    askAssistant: string;
    settings: string;
    resetDemo: string;
    blindModeOn: string;
    blindModeOff: string;
    close: string;
    save: string;
    cancel: string;
    downloadTxt: string;
    downloadMd: string;
    downloadCsv: string;
    downloadIcs: string;
    printA4: string;
    loading: string;
    demoResetSuccess: string;
    activeRole: string;
    yearsShort: string;
    scoreOutOf100: string;
    verifiedQuotes: string;
    unverifiedClaims: string;
    missingGaps: string;
    mustHavePassed: string;
    mustHaveFailed: string;
    humanGateLabel: string;
    autopilotLabel: string;
    deterministicNotice: string;
    rateLimitNotice: string;
    providerErrorNotice: string;
    liveAiNotice: string;
  };
  dashboard: {
    title: string;
    subtitle: string;
    kpiActiveRoles: string;
    kpiScreened: string;
    kpiShortlisted: string;
    kpiScheduled: string;
    kpiMinutesSaved: string;
    matrixTitle: string;
    matrixSubtitle: string;
    matrixStageHeader: string;
    matrixAutopilotHeader: string;
    matrixHumanHeader: string;
    matrixRows: Array<{
      stage: string;
      autopilot: string;
      human: string;
    }>;
    auditTitle: string;
    outboxTitle: string;
    sendWebhook: string;
    webhookSent: string;
    webhookFailed: string;
    noAudit: string;
    noOutbox: string;
  };
  screening: {
    title: string;
    subtitle: string;
    intakeTitle: string;
    intakeSubtitle: string;
    dropzoneTitle: string;
    dropzoneHint: string;
    loadSamples: string;
    pasteCvTitle: string;
    pasteCvPlaceholder: string;
    candidateNameLabel: string;
    candidateNamePlaceholder: string;
    scorePastedBtn: string;
    leaderboardTitle: string;
    noCandidatesTitle: string;
    noCandidatesHint: string;
    inspectorTitle: string;
    cvPreviewTitle: string;
    evidenceBreakdownTitle: string;
    interviewQuestionsTitle: string;
    humanDecisionTitle: string;
    decisionNotePlaceholder: string;
    approveBtn: string;
    holdBtn: string;
    rejectBtn: string;
    scheduleInterviewCta: string;
    blindBannerTitle: string;
    blindBannerText: string;
    quoteVerifiedTag: string;
    quoteUnverifiedTag: string;
    quoteMissingTag: string;
    mustHaveTag: string;
    niceToHaveTag: string;
    uploadProgress: string;
    scoringProgress: string;
    samplesLoadedToast: string;
    fileScoredToast: string;
    decisionSavedToast: string;
    rejectionEmailTitle: string;
    noQuoteFound: string;
    yearsRequired: string;
  };
  interviews: {
    title: string;
    subtitle: string;
    selectCandidateLabel: string;
    selectPanelLabel: string;
    durationLabel: string;
    startDateLabel: string;
    findSlotsBtn: string;
    expandWindowBtn: string;
    suggestedSlotsTitle: string;
    noSlotsTitle: string;
    noSlotsHint: string;
    bottleneckLabel: string;
    excludedHolidaysLabel: string;
    confirmSlotBtn: string;
    meetingLinkLabel: string;
    scheduledListTitle: string;
    scorecardTitle: string;
    scorecardNotesLabel: string;
    scorecardNotesPlaceholder: string;
    recommendationLabel: string;
    saveScorecardBtn: string;
    slotConfirmedToast: string;
    scorecardSavedToast: string;
    icsDownloadedToast: string;
    noShortlistedHint: string;
  };
  roles: {
    title: string;
    subtitle: string;
    createRoleBtn: string;
    roleTitleEn: string;
    roleTitleRo: string;
    departmentLabel: string;
    locationLabel: string;
    jdLabel: string;
    criteriaTitle: string;
    addCriterionBtn: string;
    criterionLabelEn: string;
    criterionLabelRo: string;
    categoryLabel: string;
    weightLabel: string;
    minYearsLabel: string;
    keywordsLabel: string;
    saveRoleBtn: string;
    roleSavedToast: string;
    exportCsvBtn: string;
    csvExportedToast: string;
    policySummaryTitle: string;
  };
  settings: {
    title: string;
    subtitle: string;
    passThresholdLabel: string;
    blindDefaultLabel: string;
    defaultDurationLabel: string;
    webhookUrlLabel: string;
    webhookPlaceholder: string;
    webhookHint: string;
    savedToast: string;
    invalidWebhookError: string;
  };
  qa: {
    title: string;
    subtitle: string;
    placeholder: string;
    sendBtn: string;
    charCount: string;
    suggestions: string[];
  };
  guide: {
    title: string;
    subtitle: string;
    steps: Array<{ title: string; detail: string }>;
    ecosystemTitle: string;
    ecosystemNote: string;
  };
}

export const en: Dictionary = {
  appName: "hirescore",
  tagline: "Evidence-Cited Screening & Interview Cockpit",
  nav: {
    commandCenter: "Command Center",
    screening: "Screening",
    interviews: "Interviews",
    roles: "Roles & Rubrics",
  },
  common: {
    demoGuide: "Demo Guide",
    askAssistant: "Hiring Assistant",
    settings: "Policy Settings",
    resetDemo: "Reset Demo",
    blindModeOn: "Blind Screening: ON",
    blindModeOff: "Blind Screening: OFF",
    close: "Close",
    save: "Save Changes",
    cancel: "Cancel",
    downloadTxt: "Export .TXT",
    downloadMd: "Export .MD",
    downloadCsv: "Export .CSV",
    downloadIcs: "Download .ICS",
    printA4: "Print A4 Scorecard",
    loading: "Processing...",
    demoResetSuccess: "Workspace reset to realistic baseline roles and sample pipeline.",
    activeRole: "Active Role",
    yearsShort: "yrs",
    scoreOutOf100: "Weighted Score",
    verifiedQuotes: "Verified Quotes",
    unverifiedClaims: "Unverified Claims",
    missingGaps: "Missing Gaps",
    mustHavePassed: "All Must-Haves Passed",
    mustHaveFailed: "Missing Must-Have",
    humanGateLabel: "Human Gate",
    autopilotLabel: "Automated Evidence",
    deterministicNotice: "Scored via deterministic EN/RO/RU verifier (no external LLM key required).",
    rateLimitNotice: "AI burst/daily cap reached; scored safely via deterministic verifier.",
    providerErrorNotice: "External LLM unavailable; scored safely via deterministic verifier.",
    liveAiNotice: "Scored via live LLM with verbatim substring quote verification.",
  },
  dashboard: {
    title: "Recruitment Command Center",
    subtitle: "Pre-hire decision cockpit: from Job Description intake and verbatim CV verification to conflict-free interview scheduling.",
    kpiActiveRoles: "Active Roles",
    kpiScreened: "Candidates Screened",
    kpiShortlisted: "Shortlist Ready",
    kpiScheduled: "Interviews Scheduled",
    kpiMinutesSaved: "Recruiter Minutes Saved",
    matrixTitle: "Automation vs. Human Gate Boundary",
    matrixSubtitle: "Automated pipeline extracts evidence and checks calendars; hiring leads own every shortlist, rejection, and final hire verdict.",
    matrixStageHeader: "Workflow Stage",
    matrixAutopilotHeader: "Automated Evidence Pipeline",
    matrixHumanHeader: "Mandatory Human Gate",
    matrixRows: [
      {
        stage: "Multi-CV Parsing & Scoring",
        autopilot: "Extracts PDF/DOCX/TXT up to 20k chars and matches rubric criteria to exact CV quotes.",
        human: "Defines criterion weights, sets Must-Have knock-outs, and reviews unverified claims.",
      },
      {
        stage: "Blind Bias Protection",
        autopilot: "Masks names, emails, phones, profile slugs, age cues, and locations across CV previews.",
        human: "Explicitly approves advancing candidate to shortlist before identity reveal.",
      },
      {
        stage: "Interview Scheduling",
        autopilot: "Scans 09:00-17:30 EET business days excluding Moldova public holidays to avoid double-booking.",
        human: "Selects interview panel, confirms the time slot, and conducts live technical evaluation.",
      },
    ],
    auditTitle: "Pipeline Audit Trail",
    outboxTitle: "Integration Outbox",
    sendWebhook: "Test Webhook POST",
    webhookSent: "Webhook payload delivered.",
    webhookFailed: "Webhook validation or delivery failed.",
    noAudit: "No audit entries recorded yet.",
    noOutbox: "No outbound notifications queued yet.",
  },
  screening: {
    title: "Multi-CV Intake & Evidence Workbench",
    subtitle: "Upload real PDF, DOCX, TXT, or MD resumes (up to 4 MB and 20,000 characters) or run realistic sample CVs to inspect verbatim evidence.",
    intakeTitle: "Clean CV Intake",
    intakeSubtitle: "Choose a target role above, then drop multiple CVs or load realistic sample CVs across English, Romanian, and Russian.",
    dropzoneTitle: "Drop PDF, DOCX, TXT, or MD CVs here",
    dropzoneHint: "Max 4 MB per file, up to 20,000 extracted characters. Scanned image-only PDFs are rejected clearly.",
    loadSamples: "Load Sample CVs",
    pasteCvTitle: "Or paste plain CV text directly",
    pasteCvPlaceholder: "Paste CV text in English, Romanian, or Russian (20 to 20,000 chars)...",
    candidateNameLabel: "Optional Candidate Label",
    candidateNamePlaceholder: "Auto-detected from CV if left blank",
    scorePastedBtn: "Score Pasted CV",
    leaderboardTitle: "Candidate Leaderboard",
    noCandidatesTitle: "No candidates screened for this role yet",
    noCandidatesHint: "Upload CVs above or click Load Sample CVs to populate ranked evaluations.",
    inspectorTitle: "Evidence Inspector",
    cvPreviewTitle: "CV Text with Highlighted Evidence",
    evidenceBreakdownTitle: "Weighted Rubric Breakdown",
    interviewQuestionsTitle: "Gap-Targeted Technical Interview Questions",
    humanDecisionTitle: "Human Shortlist Gate",
    decisionNotePlaceholder: "Add manager rationale, compensation expectation note, or interview focus...",
    approveBtn: "Approve for Interview",
    holdBtn: "Keep on Hold",
    rejectBtn: "Reject + Draft Feedback",
    scheduleInterviewCta: "Find Conflict-Free Slot",
    blindBannerTitle: "Blind Screening Active",
    blindBannerText: "Candidate name, contact details, profile URLs, age markers, and location cues are masked until you approve advancing to interview.",
    quoteVerifiedTag: "Verbatim Quote Verified",
    quoteUnverifiedTag: "Unverified Claim",
    quoteMissingTag: "Missing Evidence",
    mustHaveTag: "Must-Have",
    niceToHaveTag: "Nice-to-Have",
    uploadProgress: "Extracting text from uploaded CV...",
    scoringProgress: "Running weighted rubric & substring quote verification...",
    samplesLoadedToast: "Sample CVs screened and verified against active rubric.",
    fileScoredToast: "CV parsed, scored, and verified against verbatim quotes.",
    decisionSavedToast: "Human decision recorded and Outbox updated.",
    rejectionEmailTitle: "Drafted Rejection Feedback Preview",
    noQuoteFound: "No verbatim substring found in CV text.",
    yearsRequired: "min yrs",
  },
  interviews: {
    title: "Scorecard & Conflict-Free Slot Scheduler",
    subtitle: "Finds conflict-free 45 or 60 minute windows across interviewers (09:00-17:30 EET, excluding Moldova holidays) and generates RFC-5545 .ICS + A4 scorecards.",
    selectCandidateLabel: "Candidate",
    selectPanelLabel: "Interview Panel",
    durationLabel: "Duration",
    startDateLabel: "Search Start Date",
    findSlotsBtn: "Find Conflict-Free Slots",
    expandWindowBtn: "Expand to 20 Business Days",
    suggestedSlotsTitle: "Top Conflict-Free Slots",
    noSlotsTitle: "No common slot found in window",
    noSlotsHint: "Try expanding the search horizon to 20 business days or adjusting the panel.",
    bottleneckLabel: "Primary calendar bottleneck",
    excludedHolidaysLabel: "Excluded Moldova public holidays",
    confirmSlotBtn: "Confirm Slot & Generate .ICS",
    meetingLinkLabel: "Video Meeting Link",
    scheduledListTitle: "Scheduled Interviews & A4 Scorecards",
    scorecardTitle: "Structured Technical Interview Scorecard",
    scorecardNotesLabel: "Live Interviewer Observations",
    scorecardNotesPlaceholder: "Record technical depth, architecture trade-offs, and verification of CV gaps...",
    recommendationLabel: "Final Panel Recommendation",
    saveScorecardBtn: "Save Scorecard",
    slotConfirmedToast: "Interview slot confirmed and Outbox invite logged.",
    scorecardSavedToast: "Structured scorecard saved.",
    icsDownloadedToast: "RFC-5545 .ics calendar invitation downloaded.",
    noShortlistedHint: "Approve a candidate for interview in Screening first, or select an existing candidate.",
  },
  roles: {
    title: "Job Rubrics, Bias Guard & CSV Export",
    subtitle: "Configure Must-Have knock-out criteria, weighted Nice-to-Have skills, and export candidate screening evaluations to RFC-4180 CSV.",
    createRoleBtn: "New Role Rubric",
    roleTitleEn: "Role Title (EN)",
    roleTitleRo: "Role Title (RO)",
    departmentLabel: "Department",
    locationLabel: "Location",
    jdLabel: "Job Description",
    criteriaTitle: "Weighted Rubric Criteria",
    addCriterionBtn: "Add Criterion",
    criterionLabelEn: "Criterion Label (EN)",
    criterionLabelRo: "Criterion Label (RO)",
    categoryLabel: "Category",
    weightLabel: "Weight (1-10)",
    minYearsLabel: "Min Years (optional)",
    keywordsLabel: "Match Keywords (comma-separated)",
    saveRoleBtn: "Save Role Rubric",
    roleSavedToast: "Role rubric saved.",
    exportCsvBtn: "Export Evaluations (.CSV)",
    csvExportedToast: "Candidate evaluations exported to CSV.",
    policySummaryTitle: "Active Screening Policy",
  },
  settings: {
    title: "Recruitment Policy & Webhook Settings",
    subtitle: "Configure pass thresholds, blind review defaults, interview length, and SSRF-protected outbound webhook URL.",
    passThresholdLabel: "Shortlist Pass Threshold (%)",
    blindDefaultLabel: "Enable Blind Screening by default",
    defaultDurationLabel: "Default Interview Duration",
    webhookUrlLabel: "Outbox Webhook URL (HTTPS)",
    webhookPlaceholder: "https://hooks.example.com/hiring-events",
    webhookHint: "Localhost, private IPv4/IPv6 ranges, and cloud metadata endpoints are blocked automatically.",
    savedToast: "Policy settings saved.",
    invalidWebhookError: "Webhook URL failed SSRF security validation.",
  },
  qa: {
    title: "Pre-Hire Assistant",
    subtitle: "Ask about rubric weights, verified CV quotes, blind mode, or interview slots (max 500 chars).",
    placeholder: "e.g. Who passed all must-have criteria for this role?",
    sendBtn: "Ask",
    charCount: "chars",
    suggestions: [
      "Who is the top candidate for the active role?",
      "Are there any unverified claims flagged in CVs?",
      "How does Blind Screening protect against bias?",
      "How many interview slots are scheduled?",
    ],
  },
  guide: {
    title: "90-Second Demo Walkthrough",
    subtitle: "Step-by-step verification of evidence-grounded screening and scheduling.",
    steps: [
      {
        title: "1. Multi-CV Intake & Quote Verification",
        detail: "Open Screening, click Load Sample CVs (or upload real PDF/DOCX/TXT files), and click any criterion to jump directly to the highlighted verbatim quote inside the CV.",
      },
      {
        title: "2. Blind Screening Toggle",
        detail: "Toggle Blind Screening ON in the top bar to mask candidate names, emails, phones, profile handles, and location cues until shortlist approval.",
      },
      {
        title: "3. Gap-Targeted Questions & Slot Finder",
        detail: "Approve a candidate for interview, then switch to Interviews to find conflict-free 45/60-min slots excluding Moldova holidays and export RFC-5545 .ICS + A4 Scorecard.",
      },
    ],
    ecosystemTitle: "Ecosystem Separation (0% Overlap)",
    ecosystemNote: "hirescore handles pre-hire JD screening, evidence verification, and interview scheduling. Once a candidate is hired, onboarding, leave tracking, and offboarding move to hr-autopilot.",
  },
};
