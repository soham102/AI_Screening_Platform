'use client';

import Link from 'next/link';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Building2,
  MapPin,
  Briefcase,
  Users,
  Clock,
  CheckCircle2,
  Sparkles,
  TrendingUp,
  Heart,
  ArrowRight,
  DollarSign,
  GraduationCap
} from 'lucide-react';
import { JOB } from '@/lib/jobData';

const HERO_IMG =
  'https://images.unsplash.com/photo-1610494475096-ad11c3a21638?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjAzMzN8MHwxfHNlYXJjaHwxfHxzYW4lMjBmcmFuY2lzY28lMjB0ZWNoJTIwb2ZmaWNlfGVufDB8fHxibHVlfDE3ODAxMzkxODh8MA&ixlib=rb-4.1.0&q=85';

const Page = () => {
  const handleApply = () => {
    toast.success('Application Submitted Successfully', {
      description: 'Our AI will screen your application and you will hear back with feedback — no matter the decision.'
    });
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
              <div className="text-[10px] text-slate-500">Powered by TechCo Talent</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/dashboard">
              <Button variant="ghost" className="text-slate-700">HR Dashboard</Button>
            </Link>
            <Button onClick={handleApply} className="bg-blue-600 hover:bg-blue-700">Apply Now</Button>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <header className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div
          className="absolute inset-0 opacity-[0.08]"
          style={{ backgroundImage: `url(${HERO_IMG})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
        />
        <div className="container relative mx-auto px-4 py-12 lg:py-16">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100">Hiring now</Badge>
            <Badge variant="outline" className="border-emerald-300 text-emerald-700">
              {JOB.applicationsCount} Applications Received
            </Badge>
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">
            {JOB.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5"><Building2 className="h-4 w-4" />{JOB.company}</span>
            <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" />{JOB.location}</span>
            <span className="inline-flex items-center gap-1.5"><Briefcase className="h-4 w-4" />{JOB.type}</span>
            <span className="inline-flex items-center gap-1.5"><DollarSign className="h-4 w-4" />{JOB.salary}</span>
            <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" />Posted {JOB.postedDays} days ago</span>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button size="lg" onClick={handleApply} className="bg-blue-600 hover:bg-blue-700">
              Apply Now <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <Link href="/dashboard">
              <Button size="lg" variant="outline">View HR Dashboard</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="container mx-auto grid gap-8 px-4 py-10 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* About */}
          <Card className="border-slate-200">
            <CardContent className="p-6">
              <h2 className="text-lg font-semibold text-slate-900">About {JOB.company}</h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{JOB.about}</p>
              <Separator className="my-6" />
              <h3 className="text-base font-semibold text-slate-900">What you'll do</h3>
              <ul className="mt-3 space-y-2">
                {JOB.responsibilities.map((r) => (
                  <li key={r} className="flex items-start gap-2 text-sm text-slate-700">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-blue-600" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* Requirements */}
          <Card className="border-slate-200">
            <CardContent className="p-6">
              <h2 className="text-lg font-semibold text-slate-900">Requirements</h2>
              <div className="mt-4 grid gap-6 sm:grid-cols-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Must Have</h3>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {JOB.mustHave.map((s) => (
                      <Badge key={s} className="bg-blue-50 text-blue-700 hover:bg-blue-50 border border-blue-200 font-normal">{s}</Badge>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Nice to Have</h3>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {JOB.niceToHave.map((s) => (
                      <Badge key={s} variant="outline" className="border-slate-300 text-slate-600 font-normal">{s}</Badge>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Benefits */}
          <Card className="border-slate-200">
            <CardContent className="p-6">
              <h2 className="text-lg font-semibold text-slate-900">Benefits</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {JOB.benefits.map((b) => (
                  <li key={b} className="flex items-start gap-2 text-sm text-slate-700">
                    <Heart className="mt-0.5 h-4 w-4 flex-shrink-0 text-rose-500" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <aside className="space-y-6">
          <Card className="border-slate-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Users className="h-4 w-4 text-blue-600" /> Applications
                </div>
                <Badge className="bg-blue-600 hover:bg-blue-600">{JOB.applicationsCount}</Badge>
              </div>
              <p className="mt-2 text-xs text-slate-500">Received in the last 7 days</p>
              <Separator className="my-4" />
              <Button size="lg" onClick={handleApply} className="w-full bg-blue-600 hover:bg-blue-700">
                Apply Now
              </Button>
              <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-500">
                Every applicant gets personalized feedback — even if the answer is no.
              </p>
            </CardContent>
          </Card>

          <Card className="border-blue-200 bg-gradient-to-br from-blue-50 to-white">
            <CardContent className="p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-blue-700">
                <Sparkles className="h-4 w-4" /> The FeedbackHire promise
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                We don't ghost candidates. Our AI reviews every resume and writes a personal note —
                celebrating strengths or naming the specific skills that need growth.
              </p>
            </CardContent>
          </Card>

          <Card className="border-slate-200">
            <CardContent className="p-6 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <TrendingUp className="h-4 w-4 text-emerald-600" /> About the team
              </div>
              <p className="text-sm text-slate-600">
                You'll join a 12-person product org reporting to the VP of Product. Tight feedback loops, weekly demos, and a culture of customer obsession.
              </p>
              <Separator />
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <GraduationCap className="h-4 w-4 text-blue-600" /> Growth
              </div>
              <p className="text-sm text-slate-600">
                Annual learning budget, conference attendance, and an in-house mentorship program.
              </p>
            </CardContent>
          </Card>
        </aside>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 py-6 sm:flex-row">
          <p className="text-xs text-slate-500">© {new Date().getFullYear()} {JOB.company} · Powered by FeedbackHire AI</p>
          <p className="text-xs text-slate-500">From application to decision, every candidate gets meaningful feedback.</p>
        </div>
      </footer>
    </div>
  );
};

export default Page;
