import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import {
  JOB,
  deterministicScreening,
  templatedScreeningReason,
  templatedInterviewRejection
} from '@/lib/jobData';

// Try multiple Emergent baseURL candidates so we don't fail silently.
const EMERGENT_BASES = [
  'https://integrations.emergentagent.com/llm/v1',
  'https://integrations.emergentagent.com/v1'
];

async function callLLM(systemPrompt, userPrompt) {
  const apiKey = process.env.EMERGENT_LLM_KEY;
  if (!apiKey) throw new Error('No EMERGENT_LLM_KEY');
  let lastErr = null;
  for (const baseURL of EMERGENT_BASES) {
    try {
      const client = new OpenAI({ apiKey, baseURL });
      const completion = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.7,
        max_tokens: 280
      });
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

      // Generate personalized feedback via LLM, with templated fallback
      let reason;
      try {
        const sys = `You are an empathetic recruiter at ${JOB.company} writing personalized screening feedback for the role: ${JOB.title}. Write 3-4 sentences, warm and professional, addressed to the candidate by first name. Do NOT use markdown, headings, or lists. Reference the specific skill gaps when rejecting, or the strengths when moving forward.`;
        const userMsg =
          status === 'Shortlisted'
            ? `Candidate first name: ${(applicant.name || 'Candidate').split(' ')[0]}\nMatch score: ${score}/100\nDecision: SHORTLISTED for interview.\nPresent skills: ${present.join(', ') || 'all required'}\nMissing skills: ${missing.join(', ') || 'none'}\nWrite an encouraging note letting them know they have been moved to the interview round.`
            : `Candidate first name: ${(applicant.name || 'Candidate').split(' ')[0]}\nMatch score: ${score}/100\nDecision: REJECTED at screening.\nMissing skills: ${missing.join(', ') || 'a few core areas'}\nWrite an empathetic rejection that names the missing skills as the reason and encourages them to apply again after strengthening these areas.`;
        reason = await callLLM(sys, userMsg);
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
      let message;
      try {
        if (decision === 'Selected') {
          const sys = `You are a hiring manager at ${JOB.company} writing a warm offer-stage email. Write 3-4 sentences. No markdown.`;
          const user = `Candidate first name: ${firstName}\nRole: ${JOB.title}\nCongratulate them on being selected after the interview round and let them know that our team will be in touch shortly with the formal offer details.`;
          message = await callLLM(sys, user);
        } else {
          const sys = `You are a thoughtful recruiter at ${JOB.company} writing a post-interview rejection. Write 3-4 sentences. Warm, specific, and constructive. No markdown.`;
          const user = `Candidate first name: ${firstName}\nRole: ${JOB.title}\nAreas where the candidate did not meet the bar in the interview: ${reasons.join(', ') || 'several core areas'}\nReference those areas specifically and wish them well.`;
          message = await callLLM(sys, user);
        }
      } catch (e) {
        if (decision === 'Selected') {
          message = `Hi ${firstName}, congratulations! We are delighted to move forward with your application for the ${JOB.title} position at ${JOB.company}. Our team will reach out shortly with the formal offer and next steps. We're truly excited about what you'll build with us.`;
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
