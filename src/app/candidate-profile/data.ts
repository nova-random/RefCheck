// Mock data for the candidate profile demo: one candidate, his CV, and the result of every check on it.
// Real companies appear only as the candidate's claimed employers. Real candidates get the same shape
// (Perfil) from src/lib/profile.ts, built from the check engine.

export type Status = "verified" | "partial" | "unverified" | "false";

export interface Source {
  /** e.g. "Employment record", "Reference", "Public registry", "Network overlap", "Public fact", "Self-reported". */
  kind: string;
  name: string;
  detail: string;
}

export interface Check {
  id: string;
  /** Short atomic fact, e.g. "Worked at Tesla". */
  label: string;
  status: Status;
  claimed: string;
  found: string | null;
  /** 0–100: how sure we are of the status itself. */
  confidence: number;
  method: string[];
  sources: Source[];
  /** Suggested interview question, for anything not fully verified. */
  question?: string;
  /** Set when the claim is critical for the position: why it matters most (lib/revision.ts). */
  critical?: string;
}

/** A run of CV text; when `c` is set the run is the exact wording a check is about. */
export interface Seg {
  t: string;
  c?: string;
}

export interface CvItem {
  id: string;
  heading: Seg[];
  sub: Seg[];
  dates: Seg[];
  bullets: Seg[][];
}

export interface CvSection {
  title: string;
  items: CvItem[];
}

export const job = {
  company: "Company A",
  role: "Senior Project Manager",
  appliedOn: "8 Dec 2026",
  stage: "Screening",
};

export const candidate = {
  name: "Daniel Ortega Ruiz",
  initials: "DO",
  location: "Madrid, Spain",
  email: "d.ortega@example.com",
  headline: [{ t: "Project manager with " }, { t: "15+ years leading large-scale projects", c: "years" }, { t: " in automotive, energy and infrastructure." }] as Seg[],
  checkedOn: "9 Dec 2026, 14:02",
};

export const sections: CvSection[] = [
  {
    title: "Experience",
    items: [
      {
        id: "voltia",
        heading: [{ t: "Voltia Energy", c: "v-co" }],
        sub: [{ t: "Head of Projects", c: "v-role" }],
        dates: [{ t: "Sep 2020 – present" }],
        bullets: [
          [{ t: "Built a " }, { t: "12-person PMO from scratch", c: "v-pmo" }, { t: " covering all utility-scale solar projects." }],
          [{ t: "Delivered " }, { t: "300 MW of solar capacity", c: "v-mw" }, { t: " across Spain and Portugal." }],
        ],
      },
      {
        id: "tesla",
        heading: [{ t: "Tesla", c: "t-co" }],
        sub: [{ t: "Project Manager", c: "t-role" }],
        dates: [{ t: "Mar 2014 – Jun 2020", c: "t-dates" }],
        bullets: [
          [{ t: "Managed " }, { t: "20 projects", c: "t-proj" }, { t: " end-to-end, from scoping to handover." }],
          [{ t: "Managed " }, { t: "a team of 100 people", c: "t-team" }, { t: " across engineering, procurement and construction." }],
          [{ t: "Led construction of the Model S", c: "t-models" }, { t: " production line." }],
        ],
      },
      {
        id: "ferrovial",
        heading: [{ t: "Ferrovial", c: "f-co" }],
        sub: [{ t: "Assistant Project Manager", c: "f-role" }],
        dates: [{ t: "Sep 2011 – Feb 2014" }],
        bullets: [
          [{ t: "Coordinated a " }, { t: "€40M rail station upgrade in Valencia", c: "f-rail" }, { t: "." }],
          [{ t: "Reduced delivery time by 30%", c: "f-30" }, { t: " through lean scheduling." }],
        ],
      },
    ],
  },
  {
    title: "Education",
    items: [
      {
        id: "upm",
        heading: [{ t: "MSc Industrial Engineering, Universidad Politécnica de Madrid", c: "e-msc" }],
        sub: [],
        dates: [{ t: "2009 – 2011" }],
        bullets: [],
      },
    ],
  },
  {
    title: "Certifications & languages",
    items: [
      {
        id: "certs",
        heading: [{ t: "PMP (Project Management Professional)", c: "c-pmp" }],
        sub: [{ t: "PMI, 2016" }],
        dates: [],
        bullets: [[{ t: "Languages: Spanish (native), English (C2), " }, { t: "German (C1)", c: "c-de" }]],
      },
    ],
  },
];

const empRecord = (company: string, detail: string): Source => ({ kind: "Employment record", name: `${company}: verified employment record`, detail });

export const checks: Record<string, Check> = {
  years: {
    id: "years",
    label: "15+ years leading projects",
    status: "partial",
    claimed: "15+ years leading large-scale projects",
    found: "15 years 3 months of total experience, but only ~6 years in a lead role (Head of Projects since 2020; PM titles before were team-level).",
    confidence: 80,
    method: ["Summed verified employment periods across all stages.", "Classified each stage by seniority of the verified job title.", "Compared lead-role years with the claim."],
    sources: [empRecord("All employers", "Sep 2011 – today, no gaps over 3 months.")],
    question: "Which of your roles before 2020 had you as the accountable lead, rather than part of a PM team?",
  },
  "v-co": {
    id: "v-co",
    label: "Works at Voltia Energy",
    status: "verified",
    claimed: "Voltia Energy, Sep 2020 – present",
    found: "Employed since 1 Sep 2020, still active.",
    confidence: 97,
    method: ["Matched employer name in the company registry.", "Confirmed active employment with the employer's HR verification service."],
    sources: [empRecord("Voltia Energy", "Start 2020-09-01, status active."), { kind: "Public registry", name: "Mercantile registry", detail: "Voltia Energy S.L., active, 140 employees." }],
  },
  "v-role": {
    id: "v-role",
    label: "Title: Head of Projects",
    status: "partial",
    claimed: "Head of Projects",
    found: "Official title is Senior Project Manager. Two references describe him as acting head of the PMO since 2023.",
    confidence: 78,
    method: ["Read the job title in the employment record.", "Asked two references how the role is known internally."],
    sources: [empRecord("Voltia Energy", "Title: Senior Project Manager."), { kind: "Reference", name: "Lucía M., COO at Voltia", detail: "“He runs the PMO in practice; the title never caught up.”" }],
    question: "Your official title is Senior Project Manager. Since when have you run the PMO, and who did you report to?",
  },
  "v-pmo": {
    id: "v-pmo",
    label: "Built a 12-person PMO",
    status: "verified",
    claimed: "Built a 12-person PMO from scratch",
    found: "Two independent references confirm he set up the PMO in 2021; it has 11–13 people today.",
    confidence: 72,
    method: ["Contacted references who overlapped with him at Voltia.", "Required two independent confirmations of the same fact."],
    sources: [
      { kind: "Reference", name: "Lucía M., COO at Voltia", detail: "Confirms PMO set up in 2021, about 12 people." },
      { kind: "Network overlap", name: "Pablo R., ex-Voltia planner", detail: "Was hire #4 in the PMO." },
    ],
  },
  "v-mw": {
    id: "v-mw",
    label: "Delivered 300 MW",
    status: "partial",
    claimed: "300 MW of solar capacity",
    found: "Grid-connection records show 180 MW connected by Voltia during his tenure. A further 120 MW is under construction.",
    confidence: 85,
    method: ["Pulled grid-connection approvals for Voltia Energy since Sep 2020.", "Summed capacity of projects that reached connection.", "Separated projects still under construction."],
    sources: [
      { kind: "Public registry", name: "REE grid-access register", detail: "6 plants, 180 MW connected 2021–2026." },
      { kind: "Public registry", name: "Regional permits (Castilla-La Mancha)", detail: "2 plants, 120 MW in construction." },
    ],
    question: "Of the 300 MW, how much is connected and operating today?",
  },
  "t-co": {
    id: "t-co",
    label: "Worked at Tesla",
    status: "verified",
    claimed: "Tesla",
    found: "Employed at Tesla, Fremont, from May 2014 to Jun 2020.",
    confidence: 98,
    method: ["Requested employment verification from Tesla's verification provider.", "Cross-checked with people in our network who overlapped with him."],
    sources: [empRecord("Tesla", "2014-05-12 → 2020-06-30, Fremont CA."), { kind: "Network overlap", name: "3 ex-colleagues in network", detail: "Overlapped 2015–2019 in Manufacturing Engineering." }],
  },
  "t-role": {
    id: "t-role",
    label: "Title: Project Manager",
    status: "verified",
    claimed: "Project Manager",
    found: "Job title in employment record: Project Manager, Manufacturing Engineering.",
    confidence: 95,
    method: ["Compared the claimed title with the verified job title.", "Checked for seniority inflation (none)."],
    sources: [empRecord("Tesla", "Title: Project Manager (band P3).")],
  },
  "t-dates": {
    id: "t-dates",
    label: "Dates Mar 2014 – Jun 2020",
    status: "partial",
    claimed: "Mar 2014 – Jun 2020",
    found: "May 2014 – Jun 2020. Start date is 2 months later than stated.",
    confidence: 96,
    method: ["Compared claimed start/end with the employment record."],
    sources: [empRecord("Tesla", "Start 2014-05-12.")],
    question: "Your CV says March 2014; records show May. Was there a contract or onboarding period before?",
  },
  "t-proj": {
    id: "t-proj",
    label: "Managed 20 projects",
    status: "partial",
    claimed: "20 projects",
    found: "10 projects found with him named as project manager.",
    confidence: 74,
    method: [
      "Searched public building permits and equipment filings for Tesla Fremont 2014–2020 naming him.",
      "Asked 2 references to list projects he led.",
      "De-duplicated projects found in both sources.",
    ],
    sources: [
      { kind: "Public registry", name: "Alameda County permits", detail: "7 permits list him as project contact." },
      { kind: "Reference", name: "Mark T., former manager", detail: "Named 5 projects, 2 not in permits." },
    ],
    question: "We could trace 10 of the 20 projects. Can you name the others and your role in them?",
  },
  "t-team": {
    id: "t-team",
    label: "Managed 100 people",
    status: "unverified",
    claimed: "a team of 100 people",
    found: null,
    confidence: 0,
    method: ["Looked for org-chart or headcount data: none available.", "Asked references: one declined to quantify, one said “a large cross-functional group”."],
    sources: [{ kind: "Reference", name: "Mark T., former manager", detail: "Would not give a number." }],
    question: "How many of those 100 people reported to you directly, and how many were contractors or cross-functional?",
  },
  "t-models": {
    id: "t-models",
    label: "Led construction of Model S",
    status: "false",
    claimed: "Led construction of the Model S production line",
    found: "Model S production at Fremont started in June 2012, two years before he joined Tesla (May 2014).",
    confidence: 88,
    method: [
      "Identified the claimed project: the Model S production line, Fremont.",
      "Looked up when it was built: production started June 2012.",
      "Compared with his verified start date: May 2014.",
      "Checked for later Model S line work: a 2016 line refresh exists; he may have worked on that.",
    ],
    sources: [
      { kind: "Public fact", name: "Tesla Q2 2012 shareholder letter", detail: "First Model S deliveries 22 Jun 2012." },
      empRecord("Tesla", "Start 2014-05-12."),
    ],
    question: "The Model S line was running before you joined. Do you mean the 2016 line refresh? What exactly did you lead?",
  },
  "f-co": {
    id: "f-co",
    label: "Worked at Ferrovial",
    status: "verified",
    claimed: "Ferrovial, Sep 2011 – Feb 2014",
    found: "Employed Sep 2011 – Feb 2014.",
    confidence: 97,
    method: ["Employment verification with the employer."],
    sources: [empRecord("Ferrovial", "2011-09-05 → 2014-02-28, Madrid.")],
  },
  "f-role": {
    id: "f-role",
    label: "Title: Assistant PM",
    status: "verified",
    claimed: "Assistant Project Manager",
    found: "Title matches.",
    confidence: 95,
    method: ["Compared the claimed title with the verified job title."],
    sources: [empRecord("Ferrovial", "Title: Assistant Project Manager.")],
  },
  "f-rail": {
    id: "f-rail",
    label: "€40M rail upgrade",
    status: "verified",
    claimed: "€40M rail station upgrade in Valencia",
    found: "Public tender awarded to Ferrovial in 2012 for €38.7M; he is listed as site coordinator.",
    confidence: 90,
    method: ["Searched the public procurement platform for Ferrovial rail contracts in Valencia, 2011–2014.", "Checked the award document for his name."],
    sources: [{ kind: "Public registry", name: "Plataforma de Contratación del Sector Público", detail: "Contract ADIF-2012-0412, €38.7M." }],
  },
  "f-30": {
    id: "f-30",
    label: "Cut delivery time 30%",
    status: "unverified",
    claimed: "Reduced delivery time by 30%",
    found: null,
    confidence: 0,
    method: ["No public data on schedule performance.", "No reference from this period available yet."],
    sources: [],
    question: "30% against which baseline, and how was it measured?",
  },
  "e-msc": {
    id: "e-msc",
    label: "MSc, UPM",
    status: "verified",
    claimed: "MSc Industrial Engineering, UPM, 2011",
    found: "Degree awarded July 2011.",
    confidence: 99,
    method: ["Queried the national register of university degrees."],
    sources: [{ kind: "Public registry", name: "Registro Nacional de Titulados", detail: "Máster en Ingeniería Industrial, UPM, 2011." }],
  },
  "c-pmp": {
    id: "c-pmp",
    label: "PMP certified",
    status: "partial",
    claimed: "PMP, PMI, 2016",
    found: "Certified in 2016, but the certification lapsed in 2022 and was not renewed.",
    confidence: 99,
    method: ["Looked up the certification ID in the PMI registry."],
    sources: [{ kind: "Public registry", name: "PMI certification registry", detail: "Granted 2016-04, status: expired 2022-04." }],
    question: "Your PMP lapsed in 2022. Do you plan to renew it?",
  },
  "c-de": {
    id: "c-de",
    label: "German C1",
    status: "unverified",
    claimed: "German (C1)",
    found: null,
    confidence: 0,
    method: ["No certificate attached; no work history in a German-speaking country."],
    sources: [{ kind: "Self-reported", name: "CV only", detail: "No supporting document." }],
    question: "Do you have a certificate, or could we run part of the interview in German?",
  },
};

export const checkOrder = [
  "years", "v-co", "v-role", "v-pmo", "v-mw", "t-co", "t-role", "t-dates", "t-proj", "t-team", "t-models",
  "f-co", "f-role", "f-rail", "f-30", "e-msc", "c-pmp", "c-de",
];

/** Which CV item each check belongs to (for grouping). */
export const checkItem: Record<string, string> = {
  years: "summary", "v-co": "voltia", "v-role": "voltia", "v-pmo": "voltia", "v-mw": "voltia",
  "t-co": "tesla", "t-role": "tesla", "t-dates": "tesla", "t-proj": "tesla", "t-team": "tesla", "t-models": "tesla",
  "f-co": "ferrovial", "f-role": "ferrovial", "f-rail": "ferrovial", "f-30": "ferrovial",
  "e-msc": "upm", "c-pmp": "certs", "c-de": "certs",
};

export const itemLabel: Record<string, string> = {
  summary: "Summary", voltia: "Voltia Energy", tesla: "Tesla", ferrovial: "Ferrovial", upm: "Education", certs: "Certifications",
};

/** Timeline data, in decimal years. */
export const stages: Stage[] = [
  { id: "ferrovial", label: "Ferrovial · Asst. PM", claimed: [2011.67, 2014.08], found: [2011.67, 2014.08] },
  { id: "tesla", label: "Tesla · Project Manager", claimed: [2014.17, 2020.42], found: [2014.33, 2020.42] },
  { id: "voltia", label: "Voltia · Head of Projects", claimed: [2020.67, 2026.95], found: [2020.67, 2026.95] },
];

export const events: TimelineEvent[] = [
  { at: 2012.45, label: "Model S production starts", check: "t-models" },
  { at: 2016.3, label: "PMP granted", check: "c-pmp" },
  { at: 2022.3, label: "PMP lapses", check: "c-pmp" },
];

export interface Stage {
  id: string;
  label: string;
  /** In decimal years. */
  claimed: [number, number];
  found: [number, number] | null;
}

export interface TimelineEvent {
  at: number;
  label: string;
  check: string;
}

/** Everything the profile screen shows about one candidate. */
export interface Perfil {
  job: { company: string; role: string; appliedOn: string; stage: string };
  candidate: { name: string; initials: string; location: string; email?: string; headline: Seg[]; checkedOn: string };
  sections: CvSection[];
  checks: Record<string, Check>;
  checkOrder: string[];
  /** Which CV item each check belongs to (for grouping). */
  checkItem: Record<string, string>;
  itemLabel: Record<string, string>;
  stages: Stage[];
  events: TimelineEvent[];
  /** Questions already in the interview guide when the page opens. */
  guide: string[];
  /** What the position needs, against this CV (real candidates only). */
  requisitos?: { texto: string; critico: boolean; status: Status; estado: string; motivo: string; quien: string | null }[];
  /** How embellished the CV looks and how many claims get checked in depth (lib/revision.ts). */
  revision?: { riesgo: "low" | "medium" | "high"; motivos: string[]; tope: number };
  /**
   * Who the reference check would write to now (lib/referentes.ts): how many referees, and whether it is
   * about critical claims we couldn't verify — then it goes out on its own, without the recruiter.
   */
  referentes?: { aPreguntar: number; criticos: boolean };
}

export const STATUS: Record<Status, { label: string; short: string; icon: string; text: string; bg: string; ring: string; mark: string; bar: string }> = {
  verified: { label: "Verified", short: "Verified", icon: "✓", text: "text-ok", bg: "bg-ok-tint", ring: "ring-ok", mark: "decoration-ok", bar: "bg-ok" },
  partial: { label: "Doubtful", short: "Doubtful", icon: "≈", text: "text-review", bg: "bg-review-tint", ring: "ring-review", mark: "decoration-[#E3A700] bg-[#FFF3B8]", bar: "bg-review" },
  unverified: { label: "Not verified", short: "Not verified", icon: "?", text: "text-none", bg: "bg-none-tint", ring: "ring-none", mark: "decoration-none decoration-dashed", bar: "bg-none" },
  false: { label: "False", short: "False", icon: "✕", text: "text-risk", bg: "bg-risk-tint", ring: "ring-risk", mark: "decoration-risk decoration-wavy", bar: "bg-risk" },
};

export const statusOrder: Status[] = ["false", "partial", "unverified", "verified"];

export function counts(p: Pick<Perfil, "checks" | "checkOrder">) {
  const c: Record<Status, number> = { verified: 0, partial: 0, unverified: 0, false: 0 };
  for (const id of p.checkOrder) c[p.checks[id].status]++;
  return c;
}

export const demo: Perfil = {
  job,
  candidate,
  sections,
  checks,
  checkOrder,
  checkItem,
  itemLabel,
  stages,
  events,
  guide: ["t-models", "t-proj", "t-team"],
};

