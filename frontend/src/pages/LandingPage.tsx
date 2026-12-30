import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Gift,
  Grid2x2,
  Loader2,
  Menu,
  MessageSquare,
  Send,
  Sparkles,
  X,
  Zap,
  Globe,
  Target,
  Mail,
  BarChart3,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { NetworkCanvas, VeloraLogo } from '../components/BrandVisuals';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

const PLACEHOLDER_DOMAINS = ['stripe.com', 'linear.app', 'calendly.com', 'notion.so', 'vercel.com'];

const CASE_STUDIES = [
  {
    name: 'Arjun Mehta',
    role: 'Founder, CloudScale Ops',
    initials: 'AM',
    quote: 'We pasted our URL on Monday morning. By Tuesday afternoon our team had 4 qualified demos booked from companies we had never found manually.',
    leads: '312',
    cpl: '$3.10',
  },
  {
    name: 'Hannah Lindqvist',
    role: 'CEO, Northwind Studio',
    initials: 'HL',
    quote: 'Velora replaced three separate scraping, enrichment, and cold-email tools. The AI scoring immediately highlighted our best-fit buyers.',
    leads: '148',
    cpl: '$5.40',
  },
  {
    name: 'David Osei',
    role: 'Managing Partner, Pulse B2B',
    initials: 'DO',
    quote: 'Combining personalized cold emails with WhatsApp follow-ups doubled our reply rate in the first two weeks without hiring an SDR.',
    leads: '264',
    cpl: '$4.25',
  },
  {
    name: 'Elena Rostova',
    role: 'VP Growth, MetricFlow',
    initials: 'ER',
    quote: 'Every email reads like a human researched the prospect for 20 minutes. Our calendar stays full while we focus on closing deals.',
    leads: '195',
    cpl: '$2.85',
  },
];

const MARQUEE_QUOTES = [
  { author: 'Marcus Vance', company: 'Vance Advisory', text: 'Finally an outbound platform that starts from our actual website positioning instead of dumping stale lists.' },
  { author: 'Priya Nair', company: 'Kinetix SaaS', text: 'The 0–100 lead scoring with transparent reasons saves our founders hours of manual qualification every week.' },
  { author: 'Tomás Herrera', company: 'Solis Logistics', text: 'We switched from manual spreadsheets to Velora CRM and exported clean verified lists in seconds.' },
  { author: 'Claire Bennett', company: 'Brightleaf Digital', text: 'The AI reply suggestions turned hesitant questions into booked discovery calls.' },
  { author: 'Kenji Sato', company: 'Nexus Robotics', text: 'Cleanest SaaS interface we have used. Zero clutter, fast campaigns, real numbers.' },
  { author: 'Rohan Kulkarni', company: 'FinStack India', text: 'Razorpay + Stripe billing and official Meta WhatsApp Cloud API support made rollout effortless.' },
];

const FAQ_ITEMS = [
  {
    q: 'How does Velora AI find and qualify leads from just my website?',
    a: 'When you paste your website URL, our scraper reads your live pages and Groq AI extracts your products, value proposition, competitors, and Ideal Customer Profile (ICP). It then searches real business directories (Google Places API or OpenStreetMap), enriches websites for public contacts, and scores each lead from 0 to 100 with explicit reasons.',
  },
  {
    q: 'Does Velora ever display fake or fabricated leads?',
    a: 'Never. Every business profile comes strictly from live API lookups (Google Places API, OpenStreetMap, Hunter.io, Apollo.io, live website scraping) or your own CSV imports. If an API key is not configured yet, Velora tells you transparently instead of generating synthetic leads.',
  },
  {
    q: 'What channels can I automate outreach on?',
    a: 'You can run personalized cold email sequences via Resend or SendGrid, send compliant WhatsApp outreach via the official Meta WhatsApp Cloud API, and generate tailored calling scripts for phone follow-ups.',
  },
  {
    q: 'How do free trial credits and pay-as-you-go pricing work?',
    a: 'Every new account starts with 30 free trial credits—no credit card required. You can top up pay-as-you-go credits anytime or upgrade to Starter, Growth, or Pro plans via Stripe or Razorpay.',
  },
  {
    q: 'Can I import my own leads and export to CSV or Excel?',
    a: 'Yes. The built-in CRM supports CSV import with automatic duplicate detection, tags, notes, follow-up reminders, bulk status updates, and one-click CSV and Excel (.xlsx) exports.',
  },
  {
    q: 'How does AI personalization avoid sounding like generic spam?',
    a: 'Velora combines your website positioning with each prospect’s industry, location, website metadata, and decision-maker role to draft unique subject lines, cold emails, follow-ups, WhatsApp notes, and 30-second call openers.',
  },
  {
    q: 'How are replies and meeting bookings handled?',
    a: 'When a prospect replies, Velora classifies buyer intent (interested, question, objection, unsubscribe), drafts a contextual AI reply suggestion with your booking link, and lets you log booked demos directly into campaign analytics.',
  },
  {
    q: 'Do I need to configure my own API keys?',
    a: 'Velora uses environment-based integration modules for Groq AI, Google Places, Hunter, Apollo, Resend, SendGrid, Meta WhatsApp Cloud API, Stripe, and Razorpay. You can view live connection status inside Dashboard → Integrations.',
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Navbar & Hero states
  const [productsOpen, setProductsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pillIdx, setPillIdx] = useState(0);
  const [placeholderText, setPlaceholderText] = useState('');
  const [websiteInput, setWebsiteInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<any>(null);
  const [analysisError, setAnalysisError] = useState('');

  // "I don't have a website" modal
  const [noSiteOpen, setNoSiteOpen] = useState(false);
  const [bizSell, setBizSell] = useState('');
  const [bizBuyer, setBizBuyer] = useState('');
  const [bizGeo, setBizGeo] = useState('');

  // Pricing slider + plans from backend
  const [budget, setBudget] = useState(30);
  const [plans, setPlans] = useState<any[]>([]);

  // FAQ single-open accordion
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Floating Support Chat
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([
    { role: 'bot', text: 'Hi! I am Velora Support. Ask me about website analysis, lead discovery, pricing, or integrations.' },
  ]);

  const inputRef = useRef<HTMLInputElement | null>(null);

  // Rotating hero pill
  useEffect(() => {
    const t = setInterval(() => setPillIdx((i) => (i + 1) % 2), 3400);
    return () => clearInterval(t);
  }, []);

  // Typewriter placeholder effect
  useEffect(() => {
    let domainIdx = 0;
    let charIdx = 0;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout>;

    const tick = () => {
      const target = `Paste your website, e.g., ${PLACEHOLDER_DOMAINS[domainIdx]}`;
      if (!deleting) {
        charIdx++;
        setPlaceholderText(target.slice(0, charIdx));
        if (charIdx === target.length) {
          deleting = true;
          timer = setTimeout(tick, 1800);
          return;
        }
      } else {
        charIdx--;
        setPlaceholderText(target.slice(0, charIdx));
        if (charIdx === 26) {
          deleting = false;
          domainIdx = (domainIdx + 1) % PLACEHOLDER_DOMAINS.length;
        }
      }
      timer = setTimeout(tick, deleting ? 32 : 55);
    };
    timer = setTimeout(tick, 200);
    return () => clearTimeout(timer);
  }, []);

  // Load real pricing plans from backend
  useEffect(() => {
    apiRequest<{ plans: any[] }>('/api/billing/plans')
      .then((d) => setPlans(d.plans || []))
      .catch(() => {});
  }, []);

  const handleAnalyzeUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!websiteInput.trim()) return;
    setAnalyzing(true);
    setAnalysisError('');
    setAnalysisResult(null);
    try {
      const data = await apiRequest('/api/ai/analyze-website', {
        method: 'POST',
        body: JSON.stringify({ url: websiteInput.trim() }),
      });
      setAnalysisResult(data);
    } catch (err: any) {
      setAnalysisError(err.message || 'Could not analyze website');
    } finally {
      setAnalyzing(false);
    }
  };

  const scrollToHero = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => inputRef.current?.focus(), 450);
  };

  const handleSupportSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const q = chatInput.trim();
    setChatMessages((prev) => [
      ...prev,
      { role: 'user', text: q },
      {
        role: 'bot',
        text: user
          ? 'Open Dashboard → AI Assistant for full workspace-aware Groq AI help, or paste your URL above to analyze any company right now.'
          : 'Create a free account (30 credits included) to run full ICP research, real business discovery, and email/WhatsApp campaigns!',
      },
    ]);
    setChatInput('');
  };

  // Pricing slider calculations (matching Explee proportions)
  const emailsCount = Math.round(budget * 25);
  const warmMin = budget === 0 ? 0 : Math.max(1, Math.round(budget * 0.067));
  const warmMax = budget === 0 ? 0 : Math.max(1, Math.round(budget * 0.2));
  const meetings = budget === 0 ? 0 : Math.max(1, Math.round(budget * 0.035));

  return (
    <div className="min-h-screen bg-[#f6f5f3] text-[#0b0b0b] overflow-x-clip">
      {/* STICKY GLASSMORPHIC NAVBAR */}
      <header className="sticky top-0 z-50 h-20 border-b border-black/[0.06] bg-[#f6f5f3]/80 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1240px] items-center justify-between px-5 sm:px-8">
          <Link to="/" className="focus:outline-none">
            <VeloraLogo />
          </Link>

          <nav className="hidden items-center gap-7 md:flex text-[15px] text-[#0b0b0b]">
            <div
              className="relative"
              onMouseEnter={() => setProductsOpen(true)}
              onMouseLeave={() => setProductsOpen(false)}
            >
              <button
                type="button"
                onClick={() => setProductsOpen((o) => !o)}
                className="flex items-center gap-1.5 py-2 text-[#0b0b0b]/85 hover:text-[#0b0b0b] transition"
              >
                <Grid2x2 className="h-4 w-4 text-[#059669]" />
                <span>Products</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-60" />
              </button>
              {productsOpen && (
                <div className="plaque-card absolute left-0 top-full w-72 p-2 z-50">
                  <a
                    href="#pipeline"
                    onClick={() => setProductsOpen(false)}
                    className="block rounded-xl p-3 hover:bg-black/[0.04] transition"
                  >
                    <div className="font-medium text-sm">Autonomous GTM</div>
                    <div className="text-xs text-[#808080] mt-0.5">AI agents that research, score & book demos</div>
                  </a>
                  <Link
                    to={user ? '/dashboard/find-leads' : '/auth?mode=register'}
                    className="block rounded-xl p-3 hover:bg-black/[0.04] transition"
                  >
                    <div className="font-medium text-sm">Lead Discovery & CRM</div>
                    <div className="text-xs text-[#808080] mt-0.5">Real businesses via Google Places & enrichment</div>
                  </Link>
                  <Link
                    to={user ? '/dashboard/campaigns' : '/auth?mode=register'}
                    className="block rounded-xl p-3 hover:bg-black/[0.04] transition"
                  >
                    <div className="font-medium text-sm">Email & WhatsApp Engine</div>
                    <div className="text-xs text-[#808080] mt-0.5">Personalized sequences & AI reply handling</div>
                  </Link>
                </div>
              )}
            </div>

            <a href="#pipeline" className="text-[#0b0b0b]/80 hover:text-[#0b0b0b] transition">How it works</a>
            <a href="#features" className="text-[#0b0b0b]/80 hover:text-[#0b0b0b] transition">Features</a>
            <a href="#pricing" className="text-[#0b0b0b]/80 hover:text-[#0b0b0b] transition">Pricing</a>
            <a href="#faq" className="text-[#0b0b0b]/80 hover:text-[#0b0b0b] transition">FAQ</a>

            {user ? (
              <Link
                to="/dashboard"
                className="rounded-xl bg-[#161616] px-4 py-2 text-sm font-medium text-[#f8f8f8] hover:bg-black transition"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link to="/auth?mode=login" className="text-[#0b0b0b]/85 hover:text-[#0b0b0b] transition">
                  Sign in
                </Link>
                <Link
                  to="/auth?mode=register"
                  className="rounded-xl bg-[#161616] px-4 py-2 text-sm font-medium text-[#f8f8f8] hover:bg-black transition"
                >
                  Start free
                </Link>
              </>
            )}
          </nav>

          <button
            type="button"
            className="md:hidden rounded-lg p-2 hover:bg-black/[0.05]"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-black/[0.08] bg-[#f6f5f3] px-6 py-4 space-y-3 md:hidden">
            <a href="#pipeline" onClick={() => setMobileMenuOpen(false)} className="block py-1 text-sm font-medium">How it works</a>
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="block py-1 text-sm font-medium">Features</a>
            <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="block py-1 text-sm font-medium">Pricing</a>
            <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="block py-1 text-sm font-medium">FAQ</a>
            <div className="flex gap-3 pt-2">
              {user ? (
                <Link to="/dashboard" className="w-full rounded-xl bg-[#161616] py-2.5 text-center text-sm font-medium text-white">
                  Open Dashboard
                </Link>
              ) : (
                <>
                  <Link to="/auth?mode=login" className="flex-1 rounded-xl border border-black/10 bg-white py-2.5 text-center text-sm font-medium">
                    Sign in
                  </Link>
                  <Link to="/auth?mode=register" className="flex-1 rounded-xl bg-[#161616] py-2.5 text-center text-sm font-medium text-white">
                    Start free
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* HERO SECTION */}
      <section className="relative flex min-h-[calc(100dvh-80px)] flex-col items-center justify-center px-5 py-16 text-center">
        <NetworkCanvas />

        <div className="relative z-10 mx-auto flex max-w-[820px] flex-col items-center">
          {/* Rotating Stat Pill */}
          <div className="plaque-card mb-7 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-medium text-[#0b0b0b]">
            <span className="h-2 w-2 rounded-full bg-[#10b981] pulse-emerald" />
            <span className="transition-all duration-300">
              {pillIdx === 0
                ? '$9 median cost per qualified B2B lead'
                : 'AI Website Analysis • ICP Research • Multi-Channel Outbound'}
            </span>
          </div>

          {/* Hero H1 matching Explee typography */}
          <h1 className="text-[clamp(2.2rem,6vw,3.75rem)] font-normal leading-[1.03] tracking-[-0.03em] text-[#0b0b0b]">
            Get <span className="text-[#059669]">1 to 3 hot leads</span> in 24 hours free
          </h1>

          {/* Trust Pills */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-[13.5px] text-[#0b0b0b]/80">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d9d9d9] bg-white/80 px-3.5 py-1">
              <Zap className="h-3.5 w-3.5 text-[#fe6b35]" />
              No SDRs or complex setup needed
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d9d9d9] bg-white/80 px-3.5 py-1">
              <Gift className="h-3.5 w-3.5 text-[#00ac35]" />
              30 free trial credits included
            </span>
          </div>

          {/* Website URL Input + Find My Leads CTA */}
          <form onSubmit={handleAnalyzeUrl} className="mt-8 w-full max-w-[600px]">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:rounded-2xl sm:border sm:border-black/[0.08] sm:bg-white sm:p-2 sm:shadow-[0_4px_20px_rgba(0,0,0,0.06)] sm:focus-within:border-[#161616] transition">
              <div className="flex flex-1 items-center gap-2.5 rounded-2xl border border-black/[0.08] bg-white px-4 py-3.5 sm:border-0 sm:bg-transparent sm:py-2">
                <Globe className="h-4 w-4 shrink-0 text-[#808080]" />
                <input
                  ref={inputRef}
                  id="hero-website-input"
                  type="text"
                  value={websiteInput}
                  onChange={(e) => setWebsiteInput(e.target.value)}
                  placeholder={placeholderText || 'Paste your website, e.g., stripe.com'}
                  className="w-full bg-transparent text-[15px] text-[#0b0b0b] placeholder:text-[#808080] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={analyzing || !websiteInput.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#161616] px-5 py-3.5 sm:py-3 text-[14.5px] font-medium text-[#f8f8f8] hover:bg-black disabled:opacity-45 transition cursor-pointer shrink-0"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing…
                  </>
                ) : (
                  <>
                    Find My Leads
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>

          <button
            type="button"
            onClick={() => setNoSiteOpen(true)}
            className="mt-3.5 text-[13.5px] text-[#808080] underline decoration-black/20 underline-offset-4 hover:text-[#0b0b0b] transition cursor-pointer"
          >
            I don&apos;t have a website
          </button>

          <p className="mt-5 max-w-[600px] text-[15.5px] leading-relaxed text-[#808080]">
            Our AI agents analyze your business, sharpen your ICP, discover real high-intent prospects,
            score every lead 0–100, write personalized emails &amp; WhatsApp outreach, and book demos.
          </p>

          {/* LIVE WEBSITE ANALYSIS PREVIEW CARD */}
          {analysisError && (
            <div className="mt-6 w-full max-w-[680px] rounded-2xl border border-red-200 bg-red-50 p-4 text-left text-sm text-red-700">
              {analysisError}
            </div>
          )}

          {analysisResult && (
            <div className="plaque-card mt-7 w-full max-w-[740px] p-6 text-left animate-fade-in">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.07] pb-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#059669]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Live Website Analysis Complete ({analysisResult.ai_provider})
                  </div>
                  <h3 className="mt-1 text-xl font-semibold text-[#0b0b0b]">{analysisResult.company_name}</h3>
                  <p className="text-xs text-[#808080]">{analysisResult.url}</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(user ? '/dashboard/ai-research' : `/auth?mode=register&website=${encodeURIComponent(analysisResult.url)}`)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#059669] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#047857] transition cursor-pointer"
                >
                  Generate ICP &amp; Find Leads
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-[#0b0b0b]/85">{analysisResult.summary}</p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="chip-tile p-3.5">
                  <div className="text-xs font-medium uppercase tracking-wider text-[#808080]">Products &amp; Services</div>
                  <ul className="mt-2 space-y-1 text-sm">
                    {(analysisResult.products_services || []).slice(0, 4).map((p: string, i: number) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="chip-tile p-3.5">
                  <div className="text-xs font-medium uppercase tracking-wider text-[#808080]">Target Keywords</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(analysisResult.keywords || []).slice(0, 8).map((k: string, i: number) => (
                      <span key={i} className="rounded-md bg-white px-2.5 py-1 text-xs font-medium border border-black/[0.06]">
                        {k}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* CASE STUDIES — 4-COLUMN PLAQUE GRID */}
      <section className="mx-auto max-w-[1240px] px-5 py-20 sm:px-8">
        <h2 className="text-center text-[32px] sm:text-[36px] font-normal tracking-[-0.02em] leading-tight">
          What our customers got out of it
        </h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {CASE_STUDIES.map((cs) => (
            <div key={cs.name} className="plaque-card flex flex-col justify-between p-6">
              <div>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#161616] text-xs font-semibold text-white">
                    {cs.initials}
                  </div>
                  <div>
                    <div className="text-[15px] font-semibold leading-snug">{cs.name}</div>
                    <div className="text-xs text-[#808080]">{cs.role}</div>
                  </div>
                </div>
                <p className="mt-4 text-[15px] leading-[1.6] text-[#0b0b0b]/85">&ldquo;{cs.quote}&rdquo;</p>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-2.5">
                <div className="chip-tile p-3">
                  <div className="tabular-nums text-[22px] font-semibold tracking-[-0.02em] text-[#0b0b0b]">
                    {cs.leads}
                  </div>
                  <div className="text-[12.5px] text-[#808080]">Hot leads</div>
                </div>
                <div className="chip-tile p-3">
                  <div className="tabular-nums text-[22px] font-semibold tracking-[-0.02em] text-[#059669]">
                    {cs.cpl}
                  </div>
                  <div className="text-[12.5px] text-[#808080]">Cost / lead</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* TESTIMONIAL MARQUEE — FULL BLEED 3-ROW GLIDE */}
      <section className="py-16">
        <h2 className="px-5 text-center text-[32px] sm:text-[36px] font-normal tracking-[-0.02em]">
          What customers are saying
        </h2>
        <div className="marquee-mask mt-10 space-y-4 overflow-hidden">
          {[0, 1].map((row) => (
            <div
              key={row}
              className={`marquee-track flex w-max gap-4 ${row === 0 ? 'animate-marquee-slow' : 'animate-marquee-reverse'}`}
            >
              {[...MARQUEE_QUOTES, ...MARQUEE_QUOTES].map((q, idx) => (
                <div key={idx} className="plaque-card w-[360px] sm:w-[420px] shrink-0 p-6 flex flex-col justify-between">
                  <p className="text-[15.5px] leading-[1.6] text-[#0b0b0b]/85">&ldquo;{q.text}&rdquo;</p>
                  <div className="mt-5 flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#059669]/12 text-xs font-semibold text-[#059669]">
                      {q.author.split(' ').map((x) => x[0]).join('')}
                    </div>
                    <div>
                      <div className="text-sm font-semibold">{q.author}</div>
                      <div className="text-xs text-[#808080]">{q.company}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* STICKY STACKING PIPELINE DECK — PRODUCT DASHBOARD PREVIEW */}
      <section id="pipeline" className="mx-auto max-w-[1140px] px-5 py-20 sm:px-8">
        <div className="text-center max-w-[640px] mx-auto">
          <h2 className="text-[32px] sm:text-[38px] font-normal tracking-[-0.02em]">
            We run the entire pipeline
          </h2>
          <p className="mt-3 text-[#808080]">
            From reading your website to booking demos — every step runs inside one connected workspace.
          </p>
        </div>

        <div className="mt-14 space-y-6">
          {/* Card 1 */}
          <div className="plaque-card sticky top-24 grid gap-8 p-7 sm:p-10 md:grid-cols-12 items-center">
            <div className="md:col-span-5">
              <span className="font-mono text-xs uppercase tracking-wider text-[#059669]">01 / Website Analysis</span>
              <h3 className="mt-2 text-[26px] sm:text-[32px] font-normal leading-tight tracking-[-0.02em]">
                Learns what you sell
              </h3>
              <p className="mt-3 text-[15px] text-[#808080] leading-relaxed">
                Paste any URL. Velora scrapes live pages and uses Groq AI to map your products, services, competitors, and positioning.
              </p>
            </div>
            <div className="md:col-span-7 chip-tile p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-[#808080]">
                <span className="font-mono">velora.ai/analyze</span>
                <span className="inline-flex items-center gap-1.5 text-[#059669] font-medium">
                  <span className="h-2 w-2 rounded-full bg-[#10b981] pulse-emerald" /> Studying competitors…
                </span>
              </div>
              <div className="rounded-xl bg-white p-4 border border-black/[0.06]">
                <div className="text-sm font-semibold">CloudScale B2B SaaS</div>
                <p className="mt-1 text-xs text-[#808080]">Automated DevOps &amp; cloud cost optimization for mid-market engineering teams.</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {['aws-finops.io', 'kubecost.com', 'vantage.sh', 'spot.io'].map((c) => (
                    <span key={c} className="rounded-md bg-[#f6f5f3] px-2.5 py-1 font-mono text-[11px]">{c}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Card 2 */}
          <div className="plaque-card sticky top-28 grid gap-8 p-7 sm:p-10 md:grid-cols-12 items-center">
            <div className="md:col-span-5">
              <span className="font-mono text-xs uppercase tracking-wider text-[#059669]">02 / ICP &amp; Scoring</span>
              <h3 className="mt-2 text-[26px] sm:text-[32px] font-normal leading-tight tracking-[-0.02em]">
                Figures out who buys it
              </h3>
              <p className="mt-3 text-[15px] text-[#808080] leading-relaxed">
                Generates your Ideal Customer Profile and scores every discovered company from 0 to 100 with transparent reasons.
              </p>
            </div>
            <div className="md:col-span-7 chip-tile p-5 bleed-fade-bottom">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[#808080] uppercase tracking-wider border-b border-black/[0.06]">
                    <th className="pb-2 font-medium">Target Segment</th>
                    <th className="pb-2 font-medium">Decision Maker</th>
                    <th className="pb-2 text-right font-medium">Fit Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] text-[13px]">
                  {[
                    ['Series A–B SaaS (20-200)', 'VP Engineering', '94%'],
                    ['Cloud-native FinTech', 'CTO / Co-founder', '89%'],
                    ['E-commerce Platforms', 'Head of Infrastructure', '84%'],
                    ['Digital Product Agencies', 'Operations Director', '78%'],
                  ].map(([seg, dm, sc]) => (
                    <tr key={seg}>
                      <td className="py-2.5 font-medium">{seg}</td>
                      <td className="py-2.5 text-[#808080]">{dm}</td>
                      <td className="py-2.5 text-right font-mono font-semibold text-[#059669]">{sc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Card 3 */}
          <div className="plaque-card sticky top-32 grid gap-8 p-7 sm:p-10 md:grid-cols-12 items-center">
            <div className="md:col-span-5">
              <span className="font-mono text-xs uppercase tracking-wider text-[#059669]">03 / Real Lead Discovery</span>
              <h3 className="mt-2 text-[26px] sm:text-[32px] font-normal leading-tight tracking-[-0.02em]">
                Finds those exact businesses
              </h3>
              <p className="mt-3 text-[15px] text-[#808080] leading-relaxed">
                Queries Google Places API, OpenStreetMap, Hunter.io, and Apollo.io to collect real websites, public emails, phones, and locations.
              </p>
            </div>
            <div className="md:col-span-7 grid grid-cols-2 gap-3">
              {[
                { name: 'Rachel Whitfield', role: 'Head of Ops • FinCore', email: 'rachel@fincore.io', score: 92 },
                { name: 'Dana Okafor', role: 'Founder • Gridline', email: 'dana@gridline.co', score: 88 },
                { name: 'Vikram Sharma', role: 'CTO • SwiftPay Labs', email: 'vikram@swiftpay.in', score: 91 },
                { name: 'Mia Castellanos', role: 'VP Sales • Verve HQ', email: 'mia@vervehq.com', score: 85 },
              ].map((p) => (
                <div key={p.name} className="rounded-xl bg-[#f8f8f8] border border-black/[0.06] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{p.name}</span>
                    <span className="rounded-full bg-[#059669]/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#059669]">
                      {p.score}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[#808080]">{p.role}</div>
                  <div className="mt-2 font-mono text-[11px] text-[#0b0b0b]/70 truncate">{p.email}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Card 4 */}
          <div className="plaque-card sticky top-36 grid gap-8 p-7 sm:p-10 md:grid-cols-12 items-center">
            <div className="md:col-span-5">
              <span className="font-mono text-xs uppercase tracking-wider text-[#059669]">04 / AI Personalization</span>
              <h3 className="mt-2 text-[26px] sm:text-[32px] font-normal leading-tight tracking-[-0.02em]">
                Writes each a personal outreach
              </h3>
              <p className="mt-3 text-[15px] text-[#808080] leading-relaxed">
                Generates custom cold emails, subject lines, WhatsApp messages, follow-ups, and 30-second calling scripts for every lead.
              </p>
            </div>
            <div className="md:col-span-7 rounded-xl border border-black/[0.08] bg-white p-5 shadow-sm">
              <div className="text-xs text-[#808080] pb-2 border-b border-black/[0.06]">
                Subject: <span className="text-[#0b0b0b] font-medium">Quick FinOps idea for FinCore&apos;s AWS stack</span>
              </div>
              <p className="mt-3 text-[13.5px] leading-relaxed text-[#0b0b0b]/85">
                Hi Rachel,
                <br /><br />
                <span className="rounded bg-[#059669]/12 px-1 text-[#047857]">
                  Noticed FinCore expanded its engineering team across Bengaluru and London this quarter.
                </span>{' '}
                We help fast-scaling FinTechs cut idle cloud spend by 28% in 14 days without touching production pipelines.
                <br /><br />
                Open to a 10-minute walkthrough on Thursday?
              </p>
            </div>
          </div>

          {/* Card 5 */}
          <div className="plaque-card sticky top-40 grid gap-8 p-7 sm:p-10 md:grid-cols-12 items-center">
            <div className="md:col-span-5">
              <span className="font-mono text-xs uppercase tracking-wider text-[#059669]">05 / Replies &amp; Booking</span>
              <h3 className="mt-2 text-[26px] sm:text-[32px] font-normal leading-tight tracking-[-0.02em]">
                Handles replies and books demos
              </h3>
              <p className="mt-3 text-[15px] text-[#808080] leading-relaxed">
                Detects prospect replies, drafts AI reply suggestions with your booking link, and logs meetings directly into your CRM.
              </p>
            </div>
            <div className="md:col-span-7 chip-tile p-5 space-y-3">
              <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white p-3.5 text-sm border border-black/[0.06]">
                &ldquo;Timing is actually great — we&apos;re reviewing AWS spend next week. Can you send a link?&rdquo;
              </div>
              <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-[#161616] p-3.5 text-sm text-white">
                &ldquo;Awesome! Here&apos;s my calendar link for a quick 15-min review tailored to FinCore.&rdquo;
              </div>
              <div className="inline-flex items-center gap-2 rounded-full bg-[#059669]/12 px-3.5 py-1.5 text-xs font-semibold text-[#059669]">
                <Check className="h-3.5 w-3.5" /> Demo booked · Tue 14:00
              </div>
            </div>
          </div>

          {/* Card 6 */}
          <div className="plaque-card sticky top-44 grid gap-8 p-7 sm:p-10 md:grid-cols-12 items-center">
            <div className="md:col-span-5">
              <span className="font-mono text-xs uppercase tracking-wider text-[#059669]">06 / Campaign Optimization</span>
              <h3 className="mt-2 text-[26px] sm:text-[32px] font-normal leading-tight tracking-[-0.02em]">
                Learns what works and doubles down
              </h3>
              <p className="mt-3 text-[15px] text-[#808080] leading-relaxed">
                Real-time campaign analytics across Email &amp; WhatsApp let you scale winning segments and pause low-performing lists.
              </p>
            </div>
            <div className="md:col-span-7 chip-tile p-5">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[#808080] uppercase border-b border-black/[0.06]">
                    <th className="pb-2 font-medium">Campaign</th>
                    <th className="pb-2 font-medium">Status</th>
                    <th className="pb-2 text-right font-medium">Reply Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] text-[13px]">
                  <tr>
                    <td className="py-2.5 font-medium">FinTech CTOs — Email</td>
                    <td className="py-2.5">
                      <span className="inline-flex items-center gap-1.5 text-[#059669] font-medium">
                        <span className="h-2 w-2 rounded-full bg-[#10b981] pulse-emerald" /> Scaling
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold">14.2%</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-medium">SaaS Founders — WhatsApp</td>
                    <td className="py-2.5">
                      <span className="inline-flex items-center gap-1.5 text-[#059669] font-medium">
                        <span className="h-2 w-2 rounded-full bg-[#10b981] pulse-emerald" /> Working
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold">21.8%</td>
                  </tr>
                  <tr className="opacity-45">
                    <td className="py-2.5">Broad SMB Cold List</td>
                    <td className="py-2.5">Paused</td>
                    <td className="py-2.5 text-right font-mono">2.1%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* THREE THINGS + CORE FEATURES */}
      <section id="features" className="mx-auto max-w-[1240px] px-5 py-20 sm:px-8">
        <h2 className="text-center text-[32px] sm:text-[36px] font-normal tracking-[-0.02em]">
          Three things built into every workspace
        </h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          <div className="plaque-card p-7">
            <div className="tabular-nums text-[38px] font-semibold tracking-[-0.03em] text-[#0b0b0b]">0–100</div>
            <div className="mt-1 text-base font-medium">Transparent AI Lead Scoring</div>
            <p className="mt-2 text-sm text-[#808080]">Every lead receives an explainable score based on ICP fit, website signals, and contact reachability.</p>
          </div>
          <div className="plaque-card p-7">
            <div className="tabular-nums text-[38px] font-semibold tracking-[-0.03em] text-[#059669]">Email + WA</div>
            <div className="mt-1 text-base font-medium">Multi-Channel Automation</div>
            <p className="mt-2 text-sm text-[#808080]">Native Resend, SendGrid, and official Meta WhatsApp Cloud API outreach with scheduled follow-ups.</p>
          </div>
          <div className="plaque-card p-7">
            <div className="tabular-nums text-[38px] font-semibold tracking-[-0.03em] text-[#0b0b0b]">100% Real</div>
            <div className="mt-1 text-base font-medium">Zero Fake Lead Data</div>
            <p className="mt-2 text-sm text-[#808080]">Live Google Places, OpenStreetMap, Hunter, Apollo, and website scraping—never fabricated contacts.</p>
          </div>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { icon: Globe, title: 'Live Website Analyzer', desc: 'Extracts products, value props, competitors, and keywords directly from your URL.' },
            { icon: Target, title: 'AI Customer Research (ICP)', desc: 'Builds actionable buyer personas, pain points, buying signals, and search keywords.' },
            { icon: Users, title: 'Full B2B Lead CRM', desc: 'Statuses, notes, tags, follow-up reminders, duplicate detection, bulk actions, CSV/Excel export.' },
            { icon: Mail, title: 'AI Copywriting Suite', desc: 'Generates cold emails, subject lines, WhatsApp messages, follow-ups, and calling scripts.' },
            { icon: BarChart3, title: 'Live Campaign Analytics', desc: 'Track sent volume, reply rates, booked meetings, and credit consumption in real time.' },
            { icon: ShieldCheck, title: 'Admin & Billing Control', desc: 'Role-based admin panel with user management, configurable credit costs, Stripe & Razorpay.' },
          ].map((f) => (
            <div key={f.title} className="rounded-2xl border border-black/[0.07] bg-white/75 p-6">
              <f.icon className="h-5 w-5 text-[#059669]" />
              <h3 className="mt-3 text-base font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-[#808080] leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* PRICING SECTION — PAYG SLIDER + SUBSCRIPTION PLANS */}
      <section id="pricing" className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8">
        <div className="text-center max-w-[600px] mx-auto">
          <h2 className="text-[32px] sm:text-[38px] font-normal tracking-[-0.02em]">
            Pay as you go or scale on a plan
          </h2>
          <p className="mt-2.5 text-[#808080]">
            Start with 30 free trial credits. Top up pay-as-you-go credits or choose a predictable monthly tier.
          </p>
        </div>

        {/* Explee-style Interactive PAYG Slider Card */}
        <div className="plaque-card mx-auto mt-10 max-w-[540px] p-7 sm:p-9">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium text-[#808080]">Pay-as-you-go budget</span>
            <span className="tabular-nums text-[44px] font-semibold tracking-[-0.03em] text-[#0b0b0b]">
              ${budget}
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
            className="velora-slider mt-5 w-full"
            style={{
              background: `linear-gradient(to right, #059669 0%, #059669 ${budget}%, rgba(0,0,0,0.08) ${budget}%, rgba(0,0,0,0.08) 100%)`,
            }}
          />

          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="chip-tile p-4">
              <div className="tabular-nums text-2xl font-semibold">{emailsCount.toLocaleString()}</div>
              <div className="text-xs text-[#808080] mt-0.5">Personalized emails</div>
            </div>
            <div className="chip-tile p-4">
              <div className="tabular-nums text-2xl font-semibold text-[#059669]">
                {budget === 0 ? '0' : `~${warmMin}–${warmMax}`}
              </div>
              <div className="text-xs text-[#808080] mt-0.5">Warm leads</div>
            </div>
            <div className="chip-tile p-4">
              <div className="tabular-nums text-2xl font-semibold">{budget === 0 ? '0' : `~${meetings}`}</div>
              <div className="text-xs text-[#808080] mt-0.5">Booked meetings</div>
            </div>
            <div className="chip-tile p-4">
              <div className="tabular-nums text-2xl font-semibold">{budget === 0 ? '$0' : '$1–$20'}</div>
              <div className="text-xs text-[#808080] mt-0.5">Est. cost per lead</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(user ? '/dashboard/billing' : '/auth?mode=register')}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#161616] py-3.5 text-sm font-medium text-[#f8f8f8] hover:bg-black transition cursor-pointer"
          >
            Get 30 free credits to try it
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* Subscription Plans Grid */}
        {plans.length > 0 && (
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => (
              <div
                key={plan.slug}
                className={`plaque-card flex flex-col justify-between p-6 ${
                  plan.slug === 'growth' ? 'ring-2 ring-[#059669]' : ''
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold">{plan.name}</h3>
                    {plan.slug === 'growth' && (
                      <span className="rounded-full bg-[#059669]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#059669]">
                        Popular
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="tabular-nums text-3xl font-semibold">${plan.monthly_price_usd}</span>
                    <span className="text-xs text-[#808080]">/mo</span>
                  </div>
                  <div className="mt-1 text-xs font-mono text-[#059669]">
                    {plan.credits_included.toLocaleString()} credits included
                  </div>
                  <p className="mt-2.5 text-xs text-[#808080] leading-relaxed">{plan.description}</p>
                  <ul className="mt-4 space-y-2 text-[13px]">
                    {(plan.features || []).map((feat: string) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(user ? '/dashboard/billing' : '/auth?mode=register')}
                  className={`mt-6 w-full rounded-xl py-2.5 text-sm font-medium transition cursor-pointer ${
                    plan.slug === 'growth'
                      ? 'bg-[#059669] text-white hover:bg-[#047857]'
                      : 'bg-[#161616] text-white hover:bg-black'
                  }`}
                >
                  {plan.monthly_price_usd === 0 ? 'Start Free Trial' : `Choose ${plan.name}`}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* FAQ ACCORDION */}
      <section id="faq" className="mx-auto max-w-[760px] px-5 py-20 sm:px-8">
        <h2 className="text-center text-[32px] sm:text-[36px] font-normal tracking-[-0.02em]">
          Common questions
        </h2>
        <div className="mt-10 divide-y divide-black/[0.08] border-y border-black/[0.08]">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className="py-5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 text-left text-[16px] font-medium text-[#0b0b0b] cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#808080] transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-3 text-[15px] leading-relaxed text-[#808080]">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* BOTTOM CTA WITH INVERTED PARTICLE CANVAS */}
      <section className="relative overflow-hidden py-28 px-5 text-center">
        <NetworkCanvas inverted />
        <div className="relative z-10 mx-auto max-w-[640px]">
          <h2 className="text-[36px] sm:text-[48px] font-normal tracking-[-0.03em] leading-tight">
            You&apos;ve heard it all before.
            <br />
            <span className="text-[#059669]">Test it on your own URL.</span>
          </h2>
          <button
            type="button"
            onClick={scrollToHero}
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#161616] px-6 py-3.5 text-[15px] font-medium text-[#f8f8f8] hover:bg-black transition cursor-pointer"
          >
            Get 30 free credits to try it
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-black/[0.08] bg-[#f6f5f3]">
        <div className="mx-auto max-w-[1240px] px-5 py-14 sm:px-8">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <VeloraLogo />
              <p className="mt-3 text-sm text-[#808080] max-w-[240px]">
                Autonomous B2B lead generation, AI customer research, and multi-channel outbound.
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#808080]">Product</div>
              <ul className="mt-3 space-y-2 text-sm">
                <li><a href="#pipeline" className="hover:text-[#059669]">Website Analysis</a></li>
                <li><a href="#pipeline" className="hover:text-[#059669]">AI ICP Research</a></li>
                <li><a href="#features" className="hover:text-[#059669]">Lead Discovery &amp; CRM</a></li>
                <li><a href="#pricing" className="hover:text-[#059669]">Pricing</a></li>
              </ul>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#808080]">Integrations</div>
              <ul className="mt-3 space-y-2 text-sm text-[#0b0b0b]/80">
                <li>Groq AI (Llama 3.3 70B)</li>
                <li>Google Places &amp; OpenStreetMap</li>
                <li>Resend, SendGrid &amp; Meta WhatsApp</li>
                <li>Stripe &amp; Razorpay Billing</li>
              </ul>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#808080]">Workspace</div>
              <ul className="mt-3 space-y-2 text-sm">
                <li><Link to="/auth?mode=register" className="hover:text-[#059669]">Create Free Account</Link></li>
                <li><Link to="/auth?mode=login" className="hover:text-[#059669]">Sign In</Link></li>
                <li><Link to="/dashboard" className="hover:text-[#059669]">User Dashboard</Link></li>
                <li><Link to="/admin" className="hover:text-[#059669]">Admin Panel</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-black/[0.06] pt-6 text-xs text-[#808080]">
            <div>© {new Date().getFullYear()} Velora AI Inc. All rights reserved.</div>
            <div className="flex gap-5">
              <span>Privacy Policy</span>
              <span>Terms of Service</span>
              <span>GDPR &amp; Compliance</span>
            </div>
          </div>
        </div>
      </footer>

      {/* "I DON'T HAVE A WEBSITE" MODAL */}
      {noSiteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="plaque-card w-full max-w-[480px] p-6 sm:p-7">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Tell us about your business</h3>
              <button
                type="button"
                onClick={() => setNoSiteOpen(false)}
                className="rounded-lg p-1.5 hover:bg-black/[0.05] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-sm text-[#808080]">
              We&apos;ll generate your Ideal Customer Profile and first outreach campaign without a URL.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sessionStorage.setItem(
                  'velora_onboarding_brief',
                  JSON.stringify({ bizSell, bizBuyer, bizGeo })
                );
                setNoSiteOpen(false);
                navigate(user ? '/dashboard/ai-research' : '/auth?mode=register');
              }}
              className="mt-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-[#0b0b0b]/80">What do you sell or want to build?</label>
                <textarea
                  required
                  rows={2}
                  value={bizSell}
                  onChange={(e) => setBizSell(e.target.value)}
                  placeholder="e.g., Fractional CFO services for SaaS startups"
                  className="mt-1.5 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2.5 text-sm focus:border-[#161616] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0b0b0b]/80">Who is your ideal customer?</label>
                <input
                  required
                  value={bizBuyer}
                  onChange={(e) => setBizBuyer(e.target.value)}
                  placeholder="e.g., Seed & Series A founders, 10-100 employees"
                  className="mt-1.5 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2.5 text-sm focus:border-[#161616] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0b0b0b]/80">Which markets or geography?</label>
                <input
                  required
                  value={bizGeo}
                  onChange={(e) => setBizGeo(e.target.value)}
                  placeholder="e.g., India, United States, United Kingdom"
                  className="mt-1.5 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2.5 text-sm focus:border-[#161616] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={!bizSell.trim() || !bizBuyer.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#161616] py-3 text-sm font-medium text-white hover:bg-black disabled:opacity-40 cursor-pointer"
              >
                Generate my ICP &amp; campaigns
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* FLOATING SUPPORT CHAT WIDGET */}
      <div className="fixed bottom-5 right-5 z-40">
        {chatOpen && (
          <div className="plaque-card mb-3 flex h-[400px] w-[330px] flex-col overflow-hidden">
            <div className="flex items-center justify-between bg-[#161616] px-4 py-3 text-white">
              <div className="flex items-center gap-2 text-sm font-medium">
                <span className="h-2 w-2 rounded-full bg-[#10b981]" />
                Velora Support • Online
              </div>
              <button type="button" onClick={() => setChatOpen(false)} className="cursor-pointer">
                <X className="h-4 w-4 opacity-80 hover:opacity-100" />
              </button>
            </div>
            <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5 text-sm bg-[#f6f5f3]">
              {chatMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={`max-w-[88%] rounded-xl px-3.5 py-2.5 ${
                    m.role === 'user'
                      ? 'ml-auto bg-[#161616] text-white'
                      : 'bg-white border border-black/[0.06] text-[#0b0b0b]'
                  }`}
                >
                  {m.text}
                </div>
              ))}
            </div>
            <form onSubmit={handleSupportSend} className="flex items-center gap-2 border-t border-black/[0.08] bg-white p-2.5">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 text-sm px-2 py-1.5 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#16a34a] p-2 text-white hover:bg-[#15803d] cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}
        <button
          type="button"
          onClick={() => setChatOpen((o) => !o)}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-[#16a34a] text-white shadow-lg hover:bg-[#15803d] transition cursor-pointer"
          aria-label="Open support chat"
        >
          {chatOpen ? <X className="h-5 w-5" /> : <MessageSquare className="h-5 w-5" />}
        </button>
      </div>
    </div>
  );
}
