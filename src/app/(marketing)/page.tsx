import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { DeveloperLinks } from "@/components/layout/developer-links";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { Markdown } from "@/components/ui/markdown";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";
import { getLatestDailyBrief } from "@/features/air-quality/services/dashboard-data";
import { AtmosphereExplorer } from "@/features/atmosphere/components/atmosphere-explorer";
import { buildAtmosphereModel } from "@/features/atmosphere/model";
import { getLatestCpcbReading } from "@/features/atmosphere/services/atmosphere-data";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatDateTimeIst } from "@/lib/utils/format";

const principles: { step: string; title: string; body: string }[] = [
  {
    step: "01",
    title: "Data first",
    body: "Readings come from identified providers, keep their AQI standard, and carry observation and fetch times.",
  },
  {
    step: "02",
    title: "AI second",
    body: "The assistant reasons only over data it has retrieved through audited tools. It never invents values or sources.",
  },
  {
    step: "03",
    title: "Actionable intelligence third",
    body: "Guidance is practical, states its uncertainty, and never promises that an activity is completely safe.",
  },
];

const integrityRules: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "layers",
    title: "AQI standards are never mixed",
    body: "India's CPCB AQI is used where available. Another scale is never silently substituted for it.",
  },
  {
    icon: "database",
    title: "Every value is labelled",
    body: "Measured station data, modelled area estimates and forecasts are visibly distinguished.",
  },
  {
    icon: "clock",
    title: "Freshness is visible",
    body: "Each reading shows who supplied it, when it applies and when Hawa AI fetched it.",
  },
  {
    icon: "shield",
    title: "Honest when data is missing",
    body: "If a provider is unavailable or stale, Hawa AI says so instead of filling the gap.",
  },
];

/** The five questions Hawa AI answers, each mapped to the module that answers it. */
const questions: { question: string; answer: string; href: string; module: string; icon: IconName }[] = [
  {
    question: "What's happening?",
    answer: "Live station AQI with its source and time, model estimates labelled as such, and a scheduled AI daily brief.",
    href: "/dashboard",
    module: "Dashboard",
    icon: "grid",
  },
  {
    question: "Why is it happening?",
    answer: "Air Guardian retrieves real data through audited tools and explains it in English or Hindi. City insights show trends and daily rhythms.",
    href: "/guardian",
    module: "Air Guardian",
    icon: "chat",
  },
  {
    question: "What's likely to happen?",
    answer: "Forecasts are shown as forecasts, with their bias stated, and compared hour by hour.",
    href: "/insights",
    module: "City insights",
    icon: "chart",
  },
  {
    question: "What should I do?",
    answer: "The health advisor applies India's official AQI health advice to your group and activity; the planner ranks the best times. AI explains both.",
    href: "/advisor",
    module: "Health advisor",
    icon: "calendar",
  },
  {
    question: "How can I help my city?",
    answer: "Photograph a pollution source. Gemini vision classifies it, and it appears on the map as a community report.",
    href: "/reports/new",
    module: "Civic reports",
    icon: "flag",
  },
];

const dataSources: { name: string; role: string }[] = [
  {
    name: "OpenAQ — CPCB/RSPCB monitoring stations",
    role: "Primary source. Hourly measurements from six continuous monitoring stations in Jaipur. Hawa AI calculates the CPCB AQI from them and labels it as calculated.",
  },
  {
    name: "Open-Meteo Air Quality",
    role: "Model estimates and forecasts. Always labelled as modelled, and never used to calculate an AQI.",
  },
  {
    name: "India National AQI (CPCB) method",
    role: "Breakpoints and categories used to calculate the AQI. Not an official CPCB feed; values are labelled as calculated by Hawa AI.",
  },
  {
    name: "Google Gemini",
    role: "Explains, classifies and interprets. Runs only on the server, only over retrieved data, and every figure it states is checked.",
  },
  {
    name: "OpenStreetMap",
    role: "Basemap for the pollution map and the report location picker.",
  },
];

/** What the developer built, layer by layer. */
const developerScope: string[] = [
  "Hourly ingestion and CPCB AQI calculation",
  "Supabase Postgres, PostGIS and row-level security",
  "Gemini tools with server-side grounding checks",
  "Health-advice rules engine from official guidance",
  "Interface, map and WebGL air scene",
];

const developerStack = ["Next.js 16", "React 19", "TypeScript", "Supabase", "PostGIS", "Gemini API", "three.js", "Vercel"];

export default function LandingPage() {
  return (
    <>
      {/* Hero: the live reading, made visible */}
      <section className="relative isolate overflow-hidden">
        {/* Static backdrop: shown while the scene loads and kept if WebGL is unavailable. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_80%_60%_at_70%_100%,rgb(37_99_235/0.16),transparent_70%),radial-gradient(ellipse_60%_50%_at_20%_0%,rgb(148_163_184/0.08),transparent_70%)]"
        />
        {/* Legibility scrim behind the headline. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-[5] bg-linear-to-b from-night/70 via-transparent to-night/80 lg:bg-linear-to-r lg:from-night/85 lg:via-night/30 lg:to-transparent"
        />
        <div className="mx-auto grid min-h-[calc(100svh-4rem)] max-w-6xl content-center items-end gap-10 px-4 pt-14 pb-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-20 lg:pb-16">
          <div className="lg:self-center">
            <p className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-slate-400 uppercase">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-white/70" />
              {siteConfig.pilotCity.name} pilot · hourly station data
            </p>
            <h1 className="mt-5 text-[2.6rem] leading-[1.02] font-semibold tracking-tight text-white sm:text-6xl lg:text-7xl">
              The air is invisible.
              <span className="block text-slate-400">Its impact isn&apos;t.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
              {siteConfig.name} turns {siteConfig.pilotCity.name}&apos;s monitoring-station data into air you can
              see and guidance you can act on, with every value labelled by provider, AQI standard and time.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/dashboard" size="lg">
                Open dashboard
                <Icon name="arrowRight" size={18} />
              </ButtonLink>
              <ButtonLink href="/demo" size="lg" variant="outlineInverse">
                <Icon name="sparkle" size={18} />
                Take the guided demo
              </ButtonLink>
            </div>
          </div>

          <Suspense fallback={<ReadingSkeleton />}>
            <LiveAtmosphere />
          </Suspense>
        </div>
      </section>

      {/* Five questions */}
      <section id="modules" className="scroll-mt-20 border-t border-white/10">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.7fr] lg:gap-16">
          <div>
            <p className="text-xs font-medium tracking-[0.18em] text-slate-400 uppercase">From seeing to acting</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">Five questions, answered with evidence</h2>
            <p className="mt-3 text-base leading-7 text-slate-300">
              Seven modules on one verified data layer. AI retrieves, explains and classifies; code calculates.
            </p>
            <ButtonLink href="/demo" variant="outlineInverse" className="mt-6">
              See it end to end in 3 minutes
              <Icon name="arrowRight" size={16} />
            </ButtonLink>
          </div>
          <ol className="divide-y divide-white/10 border-y border-white/10">
            {questions.map((item, index) => (
              <li key={item.question}>
                <Link
                  href={item.href}
                  className="group grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg py-5 transition-colors hover:bg-white/[0.03] sm:grid-cols-[auto_1fr_auto] sm:items-start sm:px-2"
                >
                  <span className="pt-1 font-mono text-xs text-slate-400">0{index + 1}</span>
                  <span>
                    <span className="block text-lg font-medium text-white">{item.question}</span>
                    <span className="mt-1 block text-sm leading-6 text-slate-400">{item.answer}</span>
                  </span>
                  <span className="col-start-2 inline-flex items-center gap-1.5 text-sm font-medium text-blue-300 sm:col-start-3 sm:pt-1.5">
                    <Icon name={item.icon} size={16} />
                    {item.module}
                    <Icon name="arrowRight" size={14} className="transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* AI daily brief */}
      <section aria-labelledby="brief-heading" className="border-t border-white/10 bg-night-raised">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.7fr] lg:gap-16">
          <div>
            <p className="text-xs font-medium tracking-[0.18em] text-slate-400 uppercase">AI daily brief</p>
            <h2 id="brief-heading" className="mt-3 text-3xl font-semibold tracking-tight text-white">
              Today, in words
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-400">
              Generated on a schedule from stored station data, never on page load. Every figure it states is
              checked against that data before it is published.
            </p>
          </div>
          <Suspense fallback={<Skeleton className="h-40 w-full rounded-xl bg-white/5" />}>
            <BriefTeaser />
          </Suspense>
        </div>
      </section>

      {/* Principles */}
      <section id="principles" className="scroll-mt-20 border-t border-white/10">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-xs font-medium tracking-[0.18em] text-slate-400 uppercase">Our engineering principle</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {principles.map((principle) => (
              <li key={principle.step} className="border-l border-white/15 pl-5">
                <span className="font-mono text-sm text-slate-400">{principle.step}</span>
                <h3 className="mt-2 text-xl font-semibold tracking-tight text-white">{principle.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{principle.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Data integrity */}
      <section id="data-integrity" className="scroll-mt-20 border-t border-white/10 bg-night-raised">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-white">
              Built to be trusted, not just to look good
            </h2>
            <p className="mt-3 max-w-lg text-base leading-7 text-slate-300">
              If environmental data is unreliable, even the best AI produces unreliable advice. These rules apply
              to every screen, every answer and the scene above.
            </p>
            <ul className="mt-10 grid gap-6 sm:grid-cols-2">
              {integrityRules.map((rule) => (
                <li key={rule.title}>
                  <Icon name={rule.icon} className="text-blue-300" />
                  <h3 className="mt-3 font-semibold text-white">{rule.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-400">{rule.body}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-white/10 bg-night p-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold text-white">Data sources</h3>
              <Badge tone="inverse">Jaipur pilot</Badge>
            </div>
            <ul className="mt-6 flex flex-col divide-y divide-white/10">
              {dataSources.map((source) => (
                <li key={source.name} className="py-4 first:pt-0 last:pb-0">
                  <p className="font-medium text-white">{source.name}</p>
                  <p className="mt-1 text-sm leading-6 text-slate-400">{source.role}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <MeetTheDeveloper />
    </>
  );
}

function MeetTheDeveloper() {
  const { developer } = siteConfig;
  return (
    <section id="developer" aria-labelledby="developer-heading" className="scroll-mt-20 border-t border-white/10">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.7fr] lg:gap-16">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-slate-400 uppercase">Meet the developer</p>
          <h2 id="developer-heading" className="mt-3 text-3xl font-semibold tracking-tight text-white">
            Built in {siteConfig.pilotCity.name}, for {siteConfig.pilotCity.name}
          </h2>
          <p className="mt-3 text-base leading-7 text-slate-300">
            {siteConfig.name} is designed, built and deployed by {developer.name}, a{" "}
            {developer.role.toLowerCase()} based in {siteConfig.pilotCity.name}, the city this pilot covers.
          </p>
          <a
            href={siteConfig.repositoryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-blue-300 underline-offset-4 hover:underline"
          >
            <Icon name="code" size={16} />
            Read the source code on GitHub
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>

        <article
          aria-labelledby="developer-name"
          className="rounded-2xl border border-white/10 bg-night-raised p-6 sm:p-8"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <Image
              src={developer.photo}
              alt={`Portrait of ${developer.name}`}
              width={112}
              height={112}
              className="size-24 rounded-full object-cover ring-1 ring-white/15 sm:size-28"
            />
            <div>
              <h3 id="developer-name" className="text-2xl font-semibold tracking-tight text-white">
                {developer.name}
              </h3>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-400">
                {developer.role}
                <span aria-hidden="true">·</span>
                <Icon name="pin" size={14} className="text-slate-400" />
                {developer.location}
              </p>
            </div>
          </div>

          <h4 className="mt-8 text-sm font-semibold text-white">Built end to end</h4>
          <ul className="mt-3 grid gap-2 text-sm leading-6 text-slate-300 sm:grid-cols-2">
            {developerScope.map((item) => (
              <li key={item} className="flex gap-2">
                <Icon name="check" size={16} className="mt-1 shrink-0 text-blue-300" />
                {item}
              </li>
            ))}
          </ul>

          <h4 className="mt-6 text-sm font-semibold text-white">Stack</h4>
          <ul className="mt-3 flex flex-wrap gap-2">
            {developerStack.map((item) => (
              <li key={item}>
                <Badge tone="inverse">{item}</Badge>
              </li>
            ))}
          </ul>

          <DeveloperLinks className="mt-8 border-t border-white/10 pt-6" />
        </article>
      </div>
    </section>
  );
}

function ReadingSkeleton() {
  return (
    <div className="w-full lg:max-w-md lg:justify-self-end">
      <Skeleton className="h-[26rem] w-full rounded-2xl bg-white/5" />
    </div>
  );
}

/**
 * The latest calculated CPCB AQI near the city centre, read from storage
 * (never a provider call), shown as text and as the particle scene.
 */
async function LiveAtmosphere() {
  if (!isSupabaseConfigured()) return <ReadingUnavailable />;
  let source;
  try {
    source = await getLatestCpcbReading("jaipur-city-centre");
  } catch {
    return <ReadingUnavailable />;
  }
  await connection();
  const model = buildAtmosphereModel(source, new Date());
  if (!model) return <ReadingUnavailable />;
  return <AtmosphereExplorer model={model} />;
}

function ReadingUnavailable() {
  return (
    <div className="w-full rounded-2xl border border-dashed border-white/20 bg-night/80 p-6 text-center lg:max-w-md lg:justify-self-end">
      <p className="text-sm font-medium text-white">Live station data on the dashboard</p>
      <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-slate-400">
        The latest reading could not be loaded here. Nothing is shown rather than guessing, and the air scene
        stays off without real data.
      </p>
      <ButtonLink href="/dashboard" variant="outlineInverse" size="sm" className="mt-4">
        Open the dashboard
      </ButtonLink>
    </div>
  );
}

const BRIEF_STALE_AFTER_HOURS = 6;

/** Latest stored AI brief (scheduled, never generated on page load). */
async function BriefTeaser() {
  let brief = null;
  if (isSupabaseConfigured()) {
    try {
      brief = await getLatestDailyBrief();
    } catch {
      brief = null;
    }
  }
  await connection();
  if (!brief) {
    return (
      <div className="rounded-xl border border-dashed border-white/20 p-6">
        <p className="text-sm font-medium text-white">No AI brief is available yet</p>
        <p className="mt-1 text-sm leading-6 text-slate-400">
          A brief is generated only when enough fresh station data is available. Measured values are unaffected.
        </p>
      </div>
    );
  }
  const stale = new Date().getTime() - Date.parse(brief.dataAsOf) > BRIEF_STALE_AFTER_HOURS * 3_600_000;
  return (
    <article className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="inverse">
          <Icon name="sparkle" size={11} />
          AI-generated
        </Badge>
        {stale ? <Badge tone="warning">Stale</Badge> : null}
        <span className="text-xs text-slate-400">
          Data as of {formatDateTimeIst(brief.dataAsOf)} · generated {formatDateTimeIst(brief.generatedAt)}
        </span>
      </div>
      <p className="text-2xl leading-snug font-semibold tracking-tight text-white">{brief.content.headline}</p>
      <Markdown text={brief.content.summary} className="text-base leading-7 text-slate-300 [&_strong]:text-white" />
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-300 underline-offset-4 hover:underline"
      >
        Full brief, evidence and sources on the dashboard
        <Icon name="arrowRight" size={14} />
      </Link>
    </article>
  );
}
