export const JOB = {
  company: 'TechCo',
  title: 'Product Manager – Growth & Marketplace',
  location: 'San Francisco, CA',
  type: 'Full-Time',
  salary: '$160K – $220K + Equity',
  team: 'Product',
  applicationsCount: 100,
  postedDays: 7,
  about:
    'TechCo is reinventing how millions of buyers and sellers transact on our marketplace. We are looking for a PM to own growth experiments and unlock the next phase of marketplace liquidity.',
  responsibilities: [
    'Own the growth roadmap for the marketplace, from acquisition to activation to retention.',
    'Run rigorous A/B tests across signup, onboarding, and pricing surfaces.',
    'Define and track north-star metrics, OKRs, and weekly business reviews.',
    'Partner with Engineering, Design, Data Science, and Marketing to ship weekly.',
    'Talk to customers every week and translate insights into a prioritized backlog.'
  ],
  mustHave: [
    '5+ years Product Management experience',
    'Growth Product experience',
    'Marketplace experience',
    'A/B Testing',
    'Product Analytics',
    'SQL',
    'Amplitude or Mixpanel',
    'Agile / Scrum',
    'Customer Discovery',
    'OKRs and Metrics',
    'Strong Communication Skills',
    'Cross-functional Leadership'
  ],
  niceToHave: [
    'Fintech experience',
    'Payments experience',
    'Dynamic Pricing',
    'Monetization ownership',
    'AI / ML exposure'
  ],
  benefits: [
    'Top-tier health, dental, and vision',
    'Unlimited PTO + company shutdown weeks',
    'Equity in a category-defining marketplace',
    'WFH stipend + SF HQ with daily lunch',
    '$2,000/yr learning budget'
  ]
};

export const SKILL_TAGS = [
  'PM Experience',
  'Growth Experience',
  'Marketplace Experience',
  'SQL',
  'Product Analytics',
  'A/B Testing',
  'Amplitude',
  'Mixpanel',
  'Agile',
  'Customer Discovery',
  'Communication'
];

export const INTERVIEW_REJECTION_CHIPS = [
  'Communication Skills',
  'Product Thinking',
  'Product Analytics',
  'SQL Knowledge',
  'Marketplace Knowledge',
  'Growth Strategy',
  'Stakeholder Management',
  'Leadership',
  'Customer Discovery',
  'Experience Mismatch',
  'Cultural Fit'
];

// Deterministic hash → pseudo-random 0..1 from a string
function seededRand(seedStr, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // xorshift
  h ^= h << 13;
  h ^= h >>> 17;
  h ^= h << 5;
  return ((h >>> 0) % 100000) / 100000;
}

// Generate a deterministic but realistic match-score and missing skills for an applicant.
// We target ~25% with score >= 75 across a population of 100.
export function deterministicScreening(applicant) {
  const seed = String(applicant?.id || applicant?.email || applicant?.name || Math.random());
  // Base score skewed so ~25% land above 75.
  // r1 ∈ [0,1). Use cubic to push mass toward the low end.
  const r1 = seededRand(seed, 1);
  const r2 = seededRand(seed, 2);
  // 35..95 range overall, mode around 60
  let score = Math.round(35 + Math.pow(r1, 1.4) * 62);
  // small jitter
  score += Math.round((r2 - 0.5) * 6);
  score = Math.max(30, Math.min(98, score));

  // Pick missing skills inversely to score
  const allSkills = SKILL_TAGS.slice();
  // Number of missing: high score => few missing, low score => many missing
  const missingCount =
    score >= 85 ? 0 :
    score >= 75 ? 1 :
    score >= 65 ? 2 :
    score >= 55 ? 3 :
    score >= 45 ? 4 : 5;

  // Deterministic shuffle
  const shuffled = allSkills
    .map((s, i) => ({ s, k: seededRand(seed, 100 + i) }))
    .sort((a, b) => a.k - b.k)
    .map((o) => o.s);

  const missing = shuffled.slice(0, missingCount);
  const present = shuffled.slice(missingCount);

  return { score, missing, present };
}

// Templated fallback feedback (used if LLM fails)
export function templatedScreeningReason(applicant, score, missing, role) {
  const firstName = (applicant?.name || 'Candidate').split(' ')[0];
  if (score >= 75) {
    const strengths = missing.length === 0
      ? 'across all core competencies for this role'
      : 'across most core competencies for this role';
    return `Hi ${firstName}, thank you for applying for the ${role} role. Your profile demonstrates strong alignment ${strengths}, and we'd like to move you forward to the interview stage. Our team will reach out shortly with next steps.`;
  }
  const gaps = missing.length
    ? missing.slice(0, 3).join(', ').replace(/, ([^,]*)$/, ', and $1')
    : 'a few critical areas';
  return `Hi ${firstName}, thank you for applying for the ${role} role. While your profile demonstrates strengths in product ownership, we found gaps in ${gaps} that are critical for this position. We encourage you to strengthen these areas and apply again in the future.`;
}

export function templatedInterviewRejection(applicant, reasons, role) {
  const firstName = (applicant?.name || 'Candidate').split(' ')[0];
  const list = reasons && reasons.length
    ? reasons.slice(0, 3).join(', ').replace(/, ([^,]*)$/, ', and $1')
    : 'a few key areas';
  return `Hi ${firstName}, thank you for taking the time to interview for the ${role} role. While we were impressed with your enthusiasm and product ownership experience, we felt stronger ${list.toLowerCase()} were required for this position. We genuinely appreciate the opportunity to learn about your work and wish you the very best in your career.`;
}
