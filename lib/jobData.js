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

// Curated learning resources for each missing skill. Used to anchor the LLM and
// to power the deterministic fallback. Keep these short & concrete.
export const LEARNING_RESOURCES = {
  'PM Experience': [
    'Reforge — Product Management Foundations',
    'Book: "Inspired" by Marty Cagan',
    'Apply for an APM rotation or shadow a PM for a sprint'
  ],
  'Growth Experience': [
    'Reforge — Growth Series (Acquisition / Retention / Monetization)',
    'Book: "Hacking Growth" by Sean Ellis',
    'Run 2–3 growth experiments end-to-end and document the learnings'
  ],
  'Marketplace Experience': [
    'A16Z Marketplace 100 + "All Markets Are Not Created Equal" essay (Bill Gurley)',
    'Reforge — Marketplace Dynamics course',
    'Tear down 3 marketplaces (Airbnb, DoorDash, Etsy) and write up liquidity levers'
  ],
  'SQL': [
    'Mode Analytics SQL Tutorial (free, hands-on)',
    'LeetCode Database section — 30 problems in 30 days',
    'Practice on a public dataset (Stripe Sigma, BigQuery public datasets)'
  ],
  'Product Analytics': [
    'Amplitude Academy — Product Analytics Certified track (free)',
    'Book: "Lean Analytics" by Alistair Croll',
    'Instrument and analyze one funnel end-to-end on a real product'
  ],
  'A/B Testing': [
    'Udacity — A/B Testing by Google (free)',
    'Book: "Trustworthy Online Controlled Experiments" by Ron Kohavi',
    'Design & critique 5 experiment briefs (hypothesis, MDE, sample size)'
  ],
  Amplitude: [
    'Amplitude Academy — CDP & Product Analytics certifications (free)',
    'Build a behavioral cohort + retention chart on the Amplitude demo workspace',
    'Watch the "Amplitude Engage" replays for real case studies'
  ],
  Mixpanel: [
    'Mixpanel University — free certification tracks',
    'Set up a funnel + retention report on the Mixpanel demo project',
    'Compare Mixpanel vs. Amplitude on the same dataset and write a memo'
  ],
  Agile: [
    'Atlassian Agile Coach (free)',
    'Scrum.org — Professional Scrum Product Owner (PSPO I) certification',
    'Run a 2-week sprint with a side project to internalize ceremonies'
  ],
  'Customer Discovery': [
    'Book: "The Mom Test" by Rob Fitzpatrick',
    'Reforge — User Insights for Product Decisions',
    'Run 10 customer interviews this month and publish the synthesis'
  ],
  Communication: [
    'Book: "Made to Stick" by Chip & Dan Heath',
    'Write 1 product narrative per week (Amazon 6-pager format)',
    'Toastmasters or Maven — short live courses on executive comms'
  ]
};

// Build a roadmap object for a list of missing skills.
export function buildRoadmap(missing) {
  const out = [];
  for (const skill of missing) {
    const resources = LEARNING_RESOURCES[skill] || [
      'Find a top-rated course on Coursera, Reforge, or Maven',
      'Read 1 foundational book and write a 1-page summary',
      'Apply the skill on a real project and document the results'
    ];
    out.push({ skill, resources });
  }
  return out;
}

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

// Templated fallback feedback (used if LLM fails). Produces a full email body
// with a learning roadmap for rejected candidates.
export function templatedScreeningReason(applicant, score, missing, role) {
  const firstName = (applicant?.name || 'Candidate').split(' ')[0];
  if (score >= 75) {
    const strengths =
      missing.length === 0
        ? 'across all the core competencies for this role'
        : 'across most of the core competencies for this role';
    return [
      `Hi ${firstName},`,
      ``,
      `Thank you for applying for the ${role} role at TechCo. After reviewing your background, we found strong alignment ${strengths}, and we'd love to move you forward to the interview round.`,
      ``,
      `Our team will reach out within the next 2 business days with available slots and an interview prep guide. We're excited to learn more about your work.`,
      ``,
      `Warm regards,`,
      `The TechCo Talent Team`,
      `Sent via FeedbackHire AI`
    ].join('\n');
  }

  const gapsList = missing.length
    ? missing.slice(0, 5).join(', ').replace(/, ([^,]*)$/, ', and $1')
    : 'a few critical competencies';
  const roadmap = buildRoadmap(missing.slice(0, 4));

  const roadmapBlock = roadmap.length
    ? [
        ``,
        `📍 Your Personalized Learning Roadmap`,
        ``,
        ...roadmap.flatMap((r) => [
          `${r.skill}`,
          ...r.resources.map((res) => `  • ${res}`),
          ``
        ])
      ]
    : [];

  return [
    `Hi ${firstName},`,
    ``,
    `Thank you for applying for the ${role} role at TechCo. We genuinely appreciate the time you invested in your application.`,
    ``,
    `After a thorough review, we've decided not to move forward at this time. While your profile shows real strengths in product ownership, we found gaps in ${gapsList} that are critical for this specific position.`,
    ``,
    `We don't believe a rejection should be the end of the conversation. Below is a personalized roadmap of resources we'd recommend to strengthen the areas above. Re-apply once you've put a few of these into practice — we'd love to see your application again.`,
    ...roadmapBlock,
    `Wishing you the very best,`,
    `The TechCo Talent Team`,
    `Sent via FeedbackHire AI`
  ].join('\n');
}

export function templatedInterviewRejection(applicant, reasons, role) {
  const firstName = (applicant?.name || 'Candidate').split(' ')[0];
  const list = reasons && reasons.length
    ? reasons.slice(0, 3).join(', ').replace(/, ([^,]*)$/, ', and $1')
    : 'a few key areas';
  return `Hi ${firstName}, thank you for taking the time to interview for the ${role} role. While we were impressed with your enthusiasm and product ownership experience, we felt stronger ${list.toLowerCase()} were required for this position. We genuinely appreciate the opportunity to learn about your work and wish you the very best in your career.`;
}
