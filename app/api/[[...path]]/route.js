import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import {
  JOB,
  deterministicScreening,
  templatedScreeningReason,
  templatedInterviewRejection,
  buildRoadmap
} from '@/lib/jobData';

// Try multiple Emergent baseURL candidates so we don't fail silently.
const EMERGENT_BASES = [
  'https://integrations.emergentagent.com/llm/v1',
  'https://integrations.emergentagent.com/v1'
];

async function callLLM(systemPrompt, userPrompt, maxTokens = 240, timeoutMs = 7000) {
  const apiKey = process.env.EMERGENT_LLM_KEY;
  if (!apiKey) throw new Error('No EMERGENT_LLM_KEY');
  let lastErr = null;
  for (const baseURL of EMERGENT_BASES) {
    try {
      const client = new OpenAI({ apiKey, baseURL, timeout: timeoutMs });
      // Hard timeout via Promise.race so we never blow past the serverless limit.
      const completion = await Promise.race([
        client.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ],
          temperature: 0.5,
          max_tokens: maxTokens
        }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('LLM timeout')), timeoutMs)
        )
      ]);
      const text = completion?.choices?.[0]?.message?.content?.trim();
      if (text) return text;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('LLM failed');
}

function extractPath(request) {
  const url = new URL(request.url);
  const parts = url.pathname.split('/').filter(Boolean);
  // expect ['api', ...rest]
  return parts.slice(1).join('/');
}

export async function GET(request) {
  const path = extractPath(request);
  if (path === 'health') {
    return NextResponse.json({ ok: true, service: 'FeedbackHire AI' });
  }
  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}

export async function POST(request) {
  const path = extractPath(request);

  try {
    if (path === 'screen') {
      // body: { applicant: {id, name, email, ...} }
      const body = await request.json();
      const applicant = body?.applicant;
      if (!applicant) {
        return NextResponse.json({ error: 'applicant required' }, { status: 400 });
      }

      const { score, missing, present } = deterministicScreening(applicant);
      const status = score >= 75 ? 'Shortlisted' : 'Rejected';
      // top-3 missing skills for the LLM call (keeps it fast & fits in tokens),
      // top-4 for the templated fallback
      const roadmap = status === 'Rejected' ? buildRoadmap(missing.slice(0, 3)) : [];

      // Generate personalized feedback via LLM, with templated fallback
      let reason;
      try {
        // Increase max tokens because we now ask for a full email with roadmap.
        const sys = `You are an empathetic Head of Talent at ${JOB.company} writing personalized email-style feedback to a candidate for the role: ${JOB.title}. Write in plain text only (no markdown, no asterisks, no headings prefixed with #). Always include line breaks between paragraphs. End with the sign-off:\n\nWarm regards,\nThe ${JOB.company} Talent Team\nSent via FeedbackHire AI`;

        let userMsg;
        if (status === 'Shortlisted') {
          userMsg = `Decision: SHORTLISTED for interview.\nCandidate first name: ${(applicant.name || 'Candidate').split(' ')[0]}\nMatch score: ${score}/100\nKey strengths observed: ${present.slice(0, 5).join(', ') || 'all required competencies'}\nMinor gaps (if any): ${missing.join(', ') || 'none'}\n\nWrite a warm, professional email (around 6-8 short lines) that:\n1. Greets the candidate by first name.\n2. Confirms they've been shortlisted for an interview.\n3. References 2-3 specific strengths.\n4. Tells them the recruiting team will reach out within 2 business days with interview slots and a prep guide.\n5. Ends with the required sign-off.`;
        } else {
          const roadmapText = roadmap
            .map(
              (r) =>
                `${r.skill}:\n  • ${r.resources.join('\n  • ')}`
            )
            .join('\n\n');
          userMsg = `Decision: REJECTED at screening.\nCandidate first name: ${(applicant.name || 'Candidate').split(' ')[0]}\nMatch score: ${score}/100\nMissing skills (in priority order): ${missing.join(', ') || 'a few core areas'}\n\nWrite a thoughtful rejection email with EXACTLY this structure (use blank lines between sections):\n\nLine 1: \"Hi <first name>,\"\n\nParagraph: Thank them for applying for the ${JOB.title} role at ${JOB.company}.\n\nParagraph: Explain that after a thorough review, we've decided not to move forward at this time. Acknowledge a real strength or two from their background, then name the specific missing skills (${missing.join(', ')}) as the reason.\n\nParagraph: Reassure them that a rejection should not be the end of the conversation. Tell them the section below is a personalized learning roadmap, and encourage them to re-apply after working on a few of these resources.\n\nThen include exactly this block (keep the heading line as-is, plain text, use bullet character \"•\"):\n\n📍 Your Personalized Learning Roadmap\n\n${roadmapText}\n\nFinal short paragraph: a warm, sincere wish for their job search.\n\nSign-off (use exactly):\nWarm regards,\nThe ${JOB.company} Talent Team\nSent via FeedbackHire AI\n\nDo NOT invent new courses or resources. Use ONLY the resources listed above. Do NOT use markdown asterisks or hash headings.`;
        }

        reason = await callLLM(sys, userMsg, status === 'Rejected' ? 450 : 220, 7000);
      } catch (e) {
        reason = templatedScreeningReason(applicant, score, missing, JOB.title);
      }

      return NextResponse.json({
        match_score: score,
        missing_skills: missing,
        present_skills: present,
        status,
        screening_reason: reason
      });
    }

    if (path === 'interview-feedback') {
      // body: { applicant, reasons: [..], decision: 'Selected'|'Rejected' }
      const body = await request.json();
      const { applicant, reasons = [], decision } = body || {};
      if (!applicant || !decision) {
        return NextResponse.json({ error: 'applicant and decision required' }, { status: 400 });
      }

      const firstName = (applicant.name || 'Candidate').split(' ')[0];

      // Map interview chips → underlying skill keys we have resources for
      const CHIP_TO_SKILL = {
        'Communication Skills': 'Communication',
        'Product Thinking': 'PM Experience',
        'Product Analytics': 'Product Analytics',
        'SQL Knowledge': 'SQL',
        'Marketplace Knowledge': 'Marketplace Experience',
        'Growth Strategy': 'Growth Experience',
        'Customer Discovery': 'Customer Discovery',
        'Stakeholder Management': 'Communication',
        Leadership: 'PM Experience',
        'Experience Mismatch': 'PM Experience',
        'Cultural Fit': null
      };
      const mappedSkills = Array.from(
        new Set(reasons.map((r) => CHIP_TO_SKILL[r]).filter(Boolean))
      );
      const roadmap = buildRoadmap(mappedSkills.slice(0, 4));

      let message;
      try {
        if (decision === 'Selected') {
          const sys = `You are a hiring manager at ${JOB.company} writing a warm offer-stage email. Plain text only (no markdown). End with:\n\nWarm regards,\nThe ${JOB.company} Talent Team\nSent via FeedbackHire AI`;
          const user = `Candidate first name: ${firstName}\nRole: ${JOB.title}\n\nWrite a 5-7 line congratulatory email that:\n1. Opens with \"Hi ${firstName},\"\n2. Congratulates them on being selected after the interview round.\n3. Mentions the team will be in touch within 1-2 business days with the formal written offer and start-date discussion.\n4. Expresses genuine excitement about working with them.\n5. Ends with the required sign-off.`;
          message = await callLLM(sys, user, 240, 7000);
        } else {
          const sys = `You are a thoughtful Head of Talent at ${JOB.company} writing a post-interview rejection email. Plain text only (no markdown asterisks, no hash headings). Always include line breaks between sections.`;
          const roadmapText = roadmap.length
            ? roadmap
                .map((r) => `${r.skill}:\n  • ${r.resources.join('\n  • ')}`)
                .join('\n\n')
            : '';
          const user = `Candidate first name: ${firstName}\nRole: ${JOB.title}\nAreas where the candidate did not meet the bar in the interview: ${reasons.join(', ') || 'several core areas'}\n\nWrite an empathetic rejection email with EXACTLY this structure (use blank lines between sections):\n\nLine 1: \"Hi ${firstName},\"\n\nParagraph 1: Thank them for taking the time to interview for the ${JOB.title} role at ${JOB.company}.\n\nParagraph 2: Acknowledge a real strength they showed in the interview, then explain we've decided not to extend an offer this time. Name the specific gaps: ${reasons.join(', ')}.\n\nParagraph 3: Reassure them that this is not the end. Tell them the section below is a personalized roadmap to strengthen those areas, and you'd genuinely welcome a re-application.\n\n${roadmapText ? `Then include exactly this block (keep the heading line, plain text, bullet character \"•\"):\n\n📍 Your Personalized Learning Roadmap\n\n${roadmapText}\n\n` : ''}Final short paragraph: warm wish for their job search.\n\nSign-off (exact):\nWarm regards,\nThe ${JOB.company} Talent Team\nSent via FeedbackHire AI\n\nDo NOT invent resources. Use ONLY the resources listed above.`;
          message = await callLLM(sys, user, 450, 7000);
        }
      } catch (e) {
        if (decision === 'Selected') {
          message = `Hi ${firstName},\n\nCongratulations! We are delighted to move forward with your application for the ${JOB.title} position at ${JOB.company}. Our team will reach out within 1-2 business days with the formal offer and to discuss your start date.\n\nWe're truly excited about what you'll build with us.\n\nWarm regards,\nThe ${JOB.company} Talent Team\nSent via FeedbackHire AI`;
        } else {
          message = templatedInterviewRejection(applicant, reasons, JOB.title);
        }
      }

      return NextResponse.json({ message });
    }

    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (err) {
    console.error('API error', err);
    return NextResponse.json({ error: err.message || 'Internal error' }, { status: 500 });
  }
}
