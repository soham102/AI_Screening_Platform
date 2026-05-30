'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabaseClient';
import { JOB, INTERVIEW_REJECTION_CHIPS } from '@/lib/jobData';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import {
  Sparkles,
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  CalendarClock,
  Trophy,
  Search,
  FileText,
  ExternalLink,
  Mail,
  Filter,
  Loader2,
  ArrowLeft,
  Brain,
  RotateCcw
} from 'lucide-react';

const STATUS_STYLES = {
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Shortlisted: 'bg-blue-50 text-blue-700 border-blue-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  Selected: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Completed: 'bg-slate-100 text-slate-700 border-slate-200'
};

const scoreColor = (s) => {
  if (s == null) return 'bg-slate-100 text-slate-500 border-slate-200';
  if (s >= 85) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (s >= 75) return 'bg-blue-50 text-blue-700 border-blue-200';
  if (s >= 60) return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-rose-50 text-rose-700 border-rose-200';
};

// Treat 0 / null / undefined as "not yet screened"
const hasScore = (a) =>
  a && a.match_score != null && a.match_score > 0 && (a.status || '').trim() !== 'Pending';

const Dashboard = () => {
  const [applicants, setApplicants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [screening, setScreening] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, shortlisted: 0, rejected: 0 });
  const [screenSummary, setScreenSummary] = useState(null);

  // Interview review
  const [reviewing, setReviewing] = useState(null); // applicant object
  const [rejectChips, setRejectChips] = useState([]);
  const [interviewBusy, setInterviewBusy] = useState(false);
  const [emailPreview, setEmailPreview] = useState(null); // { decision, message, applicant }

  const fetchApplicants = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('applicants1')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      toast.error('Failed to load applicants', { description: error.message });
      setApplicants([]);
    } else {
      setApplicants(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchApplicants();
  }, []);

  // KPIs
  const kpis = useMemo(() => {
    const k = {
      total: applicants.length,
      pending: 0,
      shortlisted: 0,
      rejected: 0,
      interviewRound: 0,
      selected: 0
    };
    for (const a of applicants) {
      const s = (a.status || 'Pending').trim();
      if (s === 'Pending') k.pending += 1;
      else if (s === 'Shortlisted') k.shortlisted += 1;
      else if (s === 'Rejected') k.rejected += 1;
      if (a.interview_status && a.interview_status !== 'Completed' && s === 'Shortlisted') {
        k.interviewRound += 1;
      }
      if (a.final_decision === 'Selected') k.selected += 1;
    }
    return k;
  }, [applicants]);

  const filtered = useMemo(() => {
    if (!search.trim()) return applicants;
    const q = search.toLowerCase();
    return applicants.filter(
      (a) =>
        (a.name || '').toLowerCase().includes(q) ||
        (a.email || '').toLowerCase().includes(q) ||
        (a.status || '').toLowerCase().includes(q)
    );
  }, [applicants, search]);

  const shortlisted = useMemo(
    () => applicants.filter((a) => (a.status || '').trim() === 'Shortlisted'),
    [applicants]
  );
  const selectedList = useMemo(
    () => applicants.filter((a) => a.final_decision === 'Selected'),
    [applicants]
  );
  const rejectedList = useMemo(
    () =>
      applicants.filter(
        (a) => a.final_decision === 'Rejected' || (a.status || '').trim() === 'Rejected'
      ),
    [applicants]
  );

  // Reset all candidates back to a clean demo state
  const [resetting, setResetting] = useState(false);
  const resetDemo = async () => {
    if (resetting) return;
    const ok = window.confirm(
      'Reset the demo? This will set every candidate back to Pending and clear all scores and feedback.'
    );
    if (!ok) return;
    setResetting(true);
    setScreenSummary(null);
    try {
      const { error } = await supabase
        .from('applicants1')
        .update({
          status: 'Pending',
          match_score: 0,
          screening_reason: null,
          interview_status: null,
          interview_rejection_reason: null,
          final_decision: null
        })
        .neq('id', -1); // matches all rows
      if (error) throw error;
      await fetchApplicants();
      toast.success('Demo reset', {
        description: 'All candidates are back to Pending. Click "Filter Candidates" to run AI screening.'
      });
    } catch (e) {
      toast.error('Reset failed', { description: e.message });
    } finally {
      setResetting(false);
    }
  };

  // --- AI Screening flow ---
  const runScreening = async () => {
    const pending = applicants.filter((a) => (a.status || 'Pending').trim() === 'Pending');
    if (pending.length === 0) {
      toast.info('Nothing to screen', { description: 'No candidates are in Pending state.' });
      return;
    }
    setScreening(true);
    setScreenSummary(null);
    setProgress({ done: 0, total: pending.length, shortlisted: 0, rejected: 0 });

    let shortlistedCount = 0;
    let rejectedCount = 0;

    const CONCURRENCY = 5;
    const queue = [...pending];

    const worker = async () => {
      while (queue.length) {
        const applicant = queue.shift();
        if (!applicant) break;

        // Per-candidate fetch with a 15s timeout + one retry on failure.
        const fetchOnce = async () => {
          const controller = new AbortController();
          const t = setTimeout(() => controller.abort(), 15000);
          try {
            const r = await fetch('/api/screen', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ applicant }),
              signal: controller.signal
            });
            const d = await r.json();
            if (!r.ok) throw new Error(d.error || 'Screening failed');
            return d;
          } finally {
            clearTimeout(t);
          }
        };

        let data;
        try {
          try {
            data = await fetchOnce();
          } catch (e1) {
            console.warn('Screen retry for', applicant.name, e1?.message);
            data = await fetchOnce();
          }

          const update = {
            match_score: data.match_score,
            screening_reason: data.screening_reason,
            status: data.status
          };
          if (data.status === 'Shortlisted') {
            update.interview_status = 'Pending';
            shortlistedCount += 1;
          } else {
            update.final_decision = 'Rejected';
            rejectedCount += 1;
          }

          const { error: upErr } = await supabase
            .from('applicants1')
            .update(update)
            .eq('id', applicant.id);
          if (upErr) console.error('Supabase update error', upErr);

          // optimistic local update
          setApplicants((prev) =>
            prev.map((a) => (a.id === applicant.id ? { ...a, ...update } : a))
          );
        } catch (e) {
          console.error('Screen error for', applicant.name, e);
        } finally {
          setProgress((p) => ({
            done: p.done + 1,
            total: p.total,
            shortlisted: shortlistedCount,
            rejected: rejectedCount
          }));
        }
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

    setScreening(false);
    setScreenSummary({ shortlisted: shortlistedCount, rejected: rejectedCount });
    toast.success('AI Screening Complete', {
      description: `${shortlistedCount} shortlisted, ${rejectedCount} rejected.`
    });
    // refresh
    fetchApplicants();
  };

  // --- Interview Decisions ---
  const openReview = (a) => {
    setReviewing(a);
    setRejectChips([]);
  };

  const closeReview = () => {
    setReviewing(null);
    setRejectChips([]);
  };

  const toggleChip = (c) => {
    setRejectChips((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const selectCandidate = async () => {
    if (!reviewing) return;
    setInterviewBusy(true);
    try {
      const res = await fetch('/api/interview-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applicant: reviewing, decision: 'Selected' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      const update = {
        interview_status: 'Completed',
        final_decision: 'Selected'
      };
      await supabase.from('applicants1').update(update).eq('id', reviewing.id);
      setApplicants((prev) =>
        prev.map((a) => (a.id === reviewing.id ? { ...a, ...update } : a))
      );
      setEmailPreview({ decision: 'Selected', message: data.message, applicant: reviewing });
      closeReview();
      toast.success('Candidate Selected', { description: `${reviewing.name} moved to offer stage.` });
    } catch (e) {
      toast.error('Failed', { description: e.message });
    } finally {
      setInterviewBusy(false);
    }
  };

  const rejectCandidate = async () => {
    if (!reviewing) return;
    if (rejectChips.length === 0) {
      toast.info('Pick at least one feedback area', {
        description: 'Select the areas where the candidate did not meet the bar.'
      });
      return;
    }
    setInterviewBusy(true);
    try {
      const res = await fetch('/api/interview-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicant: reviewing,
          decision: 'Rejected',
          reasons: rejectChips
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      const update = {
        interview_status: 'Completed',
        final_decision: 'Rejected',
        interview_rejection_reason: data.message
      };
      await supabase.from('applicants1').update(update).eq('id', reviewing.id);
      setApplicants((prev) =>
        prev.map((a) => (a.id === reviewing.id ? { ...a, ...update } : a))
      );
      setEmailPreview({ decision: 'Rejected', message: data.message, applicant: reviewing });
      closeReview();
      toast.success('Feedback sent', { description: `Personalized rejection generated for ${reviewing.name}.` });
    } catch (e) {
      toast.error('Failed', { description: e.message });
    } finally {
      setInterviewBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Nav */}
      <nav className="sticky top-0 z-40 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-slate-900">FeedbackHire AI</div>
              <div className="text-[10px] text-slate-500">HR Dashboard · {JOB.title}</div>
            </div>
          </div>
          <Link href="/">
            <Button variant="ghost" className="text-slate-700">
              <ArrowLeft className="mr-1 h-4 w-4" /> Back to Job Post
            </Button>
          </Link>
        </div>
      </nav>

      <main className="container mx-auto px-4 py-8">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <KpiCard label="Applications" value={kpis.total} icon={<Users className="h-4 w-4" />} tone="blue" />
          <KpiCard label="Pending Screening" value={kpis.pending} icon={<Clock className="h-4 w-4" />} tone="amber" />
          <KpiCard label="Shortlisted" value={kpis.shortlisted} icon={<CheckCircle2 className="h-4 w-4" />} tone="blue" />
          <KpiCard label="Rejected" value={kpis.rejected} icon={<XCircle className="h-4 w-4" />} tone="rose" />
          <KpiCard label="Interview Round" value={kpis.interviewRound} icon={<CalendarClock className="h-4 w-4" />} tone="violet" />
          <KpiCard label="Selected" value={kpis.selected} icon={<Trophy className="h-4 w-4" />} tone="emerald" />
        </div>

        <Tabs defaultValue="applications" className="mt-8">
          <TabsList className="bg-white border border-slate-200">
            <TabsTrigger value="applications">Applications</TabsTrigger>
            <TabsTrigger value="interview">Interview Candidates</TabsTrigger>
            <TabsTrigger value="final">Final Decisions</TabsTrigger>
          </TabsList>

          {/* TAB 1 - Applications */}
          <TabsContent value="applications" className="mt-4">
            <Card className="border-slate-200">
              <CardContent className="p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">All Applications</h2>
                    <p className="text-xs text-slate-500">
                      {kpis.total} candidates · {kpis.pending} awaiting AI screening
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search by name, email, status…"
                        className="h-9 w-64 pl-8"
                      />
                    </div>
                    <Button
                      onClick={resetDemo}
                      disabled={screening || resetting}
                      variant="outline"
                      className="border-slate-300 text-slate-700 hover:bg-slate-100"
                      title="Reset all candidates back to Pending for a fresh demo"
                    >
                      {resetting ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <RotateCcw className="mr-2 h-4 w-4" />
                      )}
                      Reset Demo
                    </Button>
                    <Button
                      onClick={runScreening}
                      disabled={screening || kpis.pending === 0}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      {screening ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> AI Screening Candidates...
                        </>
                      ) : (
                        <>
                          <Filter className="mr-2 h-4 w-4" /> Filter Candidates ({kpis.pending})
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {screening && (
                  <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
                    <div className="flex items-center gap-2 text-sm font-medium text-blue-700">
                      <Brain className="h-4 w-4 animate-pulse" /> AI Screening Candidates...
                    </div>
                    <Progress
                      value={(progress.done / Math.max(progress.total, 1)) * 100}
                      className="mt-3 h-2"
                    />
                    <div className="mt-2 flex items-center justify-between text-xs text-blue-700">
                      <span>{progress.done} of {progress.total} screened</span>
                      <span>{progress.shortlisted} shortlisted · {progress.rejected} rejected</span>
                    </div>
                  </div>
                )}

                {screenSummary && !screening && (
                  <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" /> Screening complete
                    </div>
                    <div className="mt-1 text-sm text-emerald-700">
                      {screenSummary.shortlisted} Shortlisted · {screenSummary.rejected} Rejected — every
                      candidate received a personalized feedback note.
                    </div>
                  </div>
                )}

                <div className="mt-5 overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Name</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Phone</th>
                        <th className="px-4 py-3">Resume</th>
                        <th className="px-4 py-3">Score</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {loading ? (
                        <tr>
                          <td colSpan={6} className="p-8 text-center text-slate-500">
                            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" /> Loading applicants…
                          </td>
                        </tr>
                      ) : filtered.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-8 text-center text-slate-500">
                            No applicants found.
                          </td>
                        </tr>
                      ) : (
                        filtered.map((a) => (
                          <tr key={a.id} className="hover:bg-slate-50/60">
                            <td className="px-4 py-3 font-medium text-slate-900">{a.name}</td>
                            <td className="px-4 py-3 text-slate-600">{a.email}</td>
                            <td className="px-4 py-3 text-slate-600">{a.phone || '—'}</td>
                            <td className="px-4 py-3">
                              {a.resume_drive_link ? (
                                <a
                                  href={a.resume_drive_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                                >
                                  <FileText className="h-3.5 w-3.5" /> View
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {hasScore(a) ? (
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${scoreColor(
                                    a.match_score
                                  )}`}
                                >
                                  {a.match_score}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
                                  STATUS_STYLES[(a.status || 'Pending').trim()] ||
                                  'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {a.status || 'Pending'}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 2 - Interview Candidates */}
          <TabsContent value="interview" className="mt-4">
            <Card className="border-slate-200">
              <CardContent className="p-4 sm:p-6">
                <h2 className="text-base font-semibold text-slate-900">Interview Round</h2>
                <p className="text-xs text-slate-500">
                  {shortlisted.length} shortlisted candidates ready for review
                </p>

                <div className="mt-5 overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Name</th>
                        <th className="px-4 py-3">Match Score</th>
                        <th className="px-4 py-3">Interview Status</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {shortlisted.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-8 text-center text-slate-500">
                            No shortlisted candidates yet. Run AI Screening first.
                          </td>
                        </tr>
                      ) : (
                        shortlisted.map((a) => (
                          <tr key={a.id} className="hover:bg-slate-50/60">
                            <td className="px-4 py-3 font-medium text-slate-900">{a.name}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${scoreColor(
                                  a.match_score
                                )}`}
                              >
                                {a.match_score ?? '—'}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
                                  STATUS_STYLES[a.interview_status] ||
                                  'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {a.interview_status || 'Pending'}
                              </span>
                              {a.final_decision && (
                                <span className="ml-2 text-xs text-slate-500">→ {a.final_decision}</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openReview(a)}
                                className="border-blue-200 text-blue-700 hover:bg-blue-50"
                              >
                                Review Candidate
                              </Button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 3 - Final Decisions */}
          <TabsContent value="final" className="mt-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="border-emerald-200">
                <CardContent className="p-4 sm:p-6">
                  <div className="flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-emerald-600" />
                    <h3 className="text-base font-semibold text-slate-900">Selected Candidates</h3>
                    <Badge className="ml-auto bg-emerald-600 hover:bg-emerald-600">
                      {selectedList.length}
                    </Badge>
                  </div>
                  <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
                    <table className="w-full text-sm">
                      <thead className="bg-emerald-50 text-left text-xs uppercase tracking-wide text-emerald-700">
                        <tr>
                          <th className="px-3 py-2">Name</th>
                          <th className="px-3 py-2">Email</th>
                          <th className="px-3 py-2">Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {selectedList.length === 0 ? (
                          <tr><td colSpan={3} className="p-6 text-center text-slate-500">No selections yet.</td></tr>
                        ) : (
                          selectedList.map((a) => (
                            <tr key={a.id}>
                              <td className="px-3 py-2 font-medium text-slate-900">{a.name}</td>
                              <td className="px-3 py-2 text-slate-600">{a.email}</td>
                              <td className="px-3 py-2">
                                <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${scoreColor(a.match_score)}`}>
                                  {a.match_score ?? '—'}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-rose-200">
                <CardContent className="p-4 sm:p-6">
                  <div className="flex items-center gap-2">
                    <XCircle className="h-4 w-4 text-rose-600" />
                    <h3 className="text-base font-semibold text-slate-900">Rejected Candidates</h3>
                    <Badge className="ml-auto bg-rose-600 hover:bg-rose-600">{rejectedList.length}</Badge>
                  </div>
                  <div className="mt-4 max-h-[640px] space-y-3 overflow-y-auto pr-1">
                    {rejectedList.length === 0 ? (
                      <p className="p-6 text-center text-sm text-slate-500">No rejections yet.</p>
                    ) : (
                      rejectedList.map((a) => (
                        <details
                          key={a.id}
                          className="group rounded-lg border border-slate-200 bg-white p-3 open:bg-slate-50"
                        >
                          <summary className="flex cursor-pointer list-none items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-medium text-slate-900">{a.name}</div>
                              <div className="text-xs text-slate-500">{a.email}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${scoreColor(
                                  a.match_score
                                )}`}
                              >
                                {a.match_score ?? '—'}
                              </span>
                              <span className="text-[10px] uppercase tracking-wide text-slate-400 group-open:hidden">
                                Show feedback
                              </span>
                              <span className="hidden text-[10px] uppercase tracking-wide text-slate-400 group-open:inline">
                                Hide
                              </span>
                            </div>
                          </summary>
                          <div className="mt-3 rounded-md border border-slate-200 bg-white p-3">
                            <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-700">
{a.interview_rejection_reason || a.screening_reason || 'No feedback available.'}
                            </pre>
                          </div>
                        </details>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </main>

      {/* Review Modal */}
      <Dialog open={!!reviewing} onOpenChange={(o) => !o && closeReview()}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {reviewing?.name}
              {reviewing && (
                <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${scoreColor(reviewing.match_score)}`}>
                  {reviewing.match_score ?? '—'}
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              {reviewing?.email} · Interview decision for {JOB.title}
            </DialogDescription>
          </DialogHeader>

          {reviewing && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                {reviewing.resume_drive_link && (
                  <a
                    href={reviewing.resume_drive_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-blue-700 hover:bg-blue-100"
                  >
                    <FileText className="h-3.5 w-3.5" /> View Resume <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  AI Screening Summary
                </div>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">
                  {reviewing.screening_reason || 'No screening summary available.'}
                </p>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  If rejecting, select feedback areas
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {INTERVIEW_REJECTION_CHIPS.map((c) => {
                    const active = rejectChips.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleChip(c)}
                        className={`rounded-full border px-2.5 py-1 text-xs transition ${
                          active
                            ? 'border-rose-300 bg-rose-50 text-rose-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={closeReview} disabled={interviewBusy}>
              Cancel
            </Button>
            <Button
              variant="outline"
              className="border-rose-300 text-rose-700 hover:bg-rose-50"
              onClick={rejectCandidate}
              disabled={interviewBusy}
            >
              {interviewBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <XCircle className="mr-2 h-4 w-4" />}
              Generate Feedback & Reject
            </Button>
            <Button
              onClick={selectCandidate}
              disabled={interviewBusy}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {interviewBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
              Select Candidate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Email Preview Modal */}
      <Dialog open={!!emailPreview} onOpenChange={(o) => !o && setEmailPreview(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-blue-600" />
              Email Preview · {emailPreview?.decision === 'Selected' ? 'Offer' : 'Rejection'}
            </DialogTitle>
            <DialogDescription>
              To: {emailPreview?.applicant?.email}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-inner">
            <div className="text-xs text-slate-500">
              <span className="font-semibold text-slate-700">Subject:</span>{' '}
              {emailPreview?.decision === 'Selected'
                ? `Congratulations — Next Steps for ${JOB.title}`
                : `Update on your application for ${JOB.title}`}
            </div>
            <Separator className="my-3" />
            <pre className="max-h-[55vh] overflow-y-auto whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-800">
{emailPreview?.message}
            </pre>
          </div>
          <DialogFooter>
            <Button onClick={() => setEmailPreview(null)} className="bg-blue-600 hover:bg-blue-700">
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const TONE = {
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  violet: 'bg-violet-50 text-violet-700 border-violet-200'
};

const KpiCard = ({ label, value, icon, tone = 'blue' }) => (
  <Card className="border-slate-200">
    <CardContent className="p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <span className={`flex h-7 w-7 items-center justify-center rounded-md border ${TONE[tone]}`}>
          {icon}
        </span>
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{value}</div>
    </CardContent>
  </Card>
);

export default Dashboard;
