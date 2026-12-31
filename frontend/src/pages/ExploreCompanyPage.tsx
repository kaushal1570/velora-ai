import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Search,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { VeloraLogo } from '../components/BrandVisuals';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

const AGENT_STEPS = [
  'Reading live website pages & metadata',
  'Studying products, positioning & competitors',
  'Building Ideal Customer Profile (ICP) & fit scores',
  'Drafting personalized cold email, WhatsApp & call script',
];

export default function ExploreCompanyPage() {
  const { domain = '' } = useParams();
  const decodedDomain = decodeURIComponent(domain);
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [stepIdx, setStepIdx] = useState(0);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'company' | 'icp' | 'leads' | 'outreach'>('company');
  const [copiedKey, setCopiedKey] = useState('');
  const [newDomain, setNewDomain] = useState(decodedDomain);

  // Live real leads discovery inside /explore/:domain (no login required)
  const [leadQuery, setLeadQuery] = useState('');
  const [leadLocation, setLeadLocation] = useState('');
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [discoveredLeads, setDiscoveredLeads] = useState<any[]>([]);
  const [leadsProvider, setLeadsProvider] = useState('');

  const runExploreLeads = async (q: string, loc: string) => {
    if (!q.trim()) return;
    setLeadsLoading(true);
    try {
      const res = await apiRequest('/api/ai/explore-leads', {
        method: 'POST',
        body: JSON.stringify({ query: q.trim(), location: loc.trim(), max_results: 8 }),
      });
      setDiscoveredLeads(res.leads || []);
      setLeadsProvider(res.provider || 'openstreetmap');
    } catch {
      setDiscoveredLeads([]);
    } finally {
      setLeadsLoading(false);
    }
  };

  useEffect(() => {
    setNewDomain(decodedDomain);
    setLoading(true);
    setError('');
    setStepIdx(0);
    setDiscoveredLeads([]);

    const interval = setInterval(() => {
      setStepIdx((s) => (s < AGENT_STEPS.length - 1 ? s + 1 : s));
    }, 850);

    apiRequest('/api/ai/explore', {
      method: 'POST',
      body: JSON.stringify({ url: decodedDomain }),
    })
      .then((res) => {
        setData(res);
        setStepIdx(AGENT_STEPS.length);
        const defaultQuery = (res.icp?.business_categories?.[0] || res.keywords?.[0] || 'software').toString();
        const defaultLoc = (res.icp?.locations?.[0] || 'India').toString();
        setLeadQuery(defaultQuery);
        setLeadLocation(defaultLoc);
        runExploreLeads(defaultQuery, defaultLoc);
      })
      .catch((err) => setError(err.message || 'Could not explore this domain'))
      .finally(() => {
        clearInterval(interval);
        setLoading(false);
      });

    return () => clearInterval(interval);
  }, [decodedDomain]);

  const handleCopy = (label: string, text: string) => {
    navigator.clipboard.writeText(text || '');
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const handleSwitchDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newDomain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    if (cleaned) navigate(`/explore/${encodeURIComponent(cleaned)}`);
  };

  const handleContinueToCampaign = () => {
    if (data) {
      sessionStorage.setItem(
        'velora_onboarding_brief',
        JSON.stringify({
          bizSell: data.summary || data.company_name,
          bizBuyer: (data.icp?.industries || []).join(', '),
          bizGeo: (data.icp?.locations || []).join(', '),
        })
      );
    }
    navigate(user ? '/dashboard/find-leads' : `/auth?mode=register&website=${encodeURIComponent(decodedDomain)}`);
  };

  return (
    <div className="min-h-screen bg-[#f6f5f3] text-[#0b0b0b]">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-40 h-16 border-b border-black/[0.06] bg-[#f6f5f3]/85 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-4">
            <Link to="/">
              <VeloraLogo size={22} />
            </Link>
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1 text-xs text-[#808080] hover:text-[#0b0b0b]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Link>
          </div>

          <form onSubmit={handleSwitchDomain} className="hidden md:flex items-center gap-2 rounded-xl border border-black/10 bg-white px-3 py-1.5 w-80">
            <Globe className="h-3.5 w-3.5 text-[#808080]" />
            <input
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              placeholder="Analyze another domain..."
              className="flex-1 bg-transparent text-xs focus:outline-none"
            />
            <button type="submit" className="rounded-lg bg-[#161616] px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer">
              Explore
            </button>
          </form>

          <button
            type="button"
            onClick={() => setActiveTab('leads')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-[#047857] transition cursor-pointer"
          >
            View Real Leads ({discoveredLeads.length}) <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1140px] px-5 py-10 sm:px-8">
        {/* LOADING AGENT PROGRESS VIEW */}
        {loading && (
          <div className="plaque-card mx-auto max-w-[560px] p-8 sm:p-10 text-center space-y-6">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#059669]/10">
              <Loader2 className="h-7 w-7 animate-spin text-[#059669]" />
            </div>
            <div>
              <div className="font-mono text-xs uppercase tracking-wider text-[#059669]">
                Velora Agent Working
              </div>
              <h1 className="mt-2 text-2xl font-normal tracking-[-0.02em]">
                Analyzing <span className="font-semibold">{decodedDomain}</span>
              </h1>
            </div>

            <div className="space-y-2.5 text-left">
              {AGENT_STEPS.map((label, idx) => {
                const done = idx < stepIdx;
                const active = idx === stepIdx;
                return (
                  <div
                    key={label}
                    className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition ${
                      done
                        ? 'bg-[#059669]/10 text-[#047857]'
                        : active
                        ? 'bg-white border border-black/10 text-[#0b0b0b] font-medium'
                        : 'bg-black/[0.03] text-[#808080]'
                    }`}
                  >
                    {done ? (
                      <Check className="h-4 w-4 shrink-0 text-[#059669]" />
                    ) : active ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#059669]" />
                    ) : (
                      <span className="h-2 w-2 rounded-full bg-black/20 ml-1" />
                    )}
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {error && !loading && (
          <div className="plaque-card mx-auto max-w-[560px] p-8 text-center space-y-4">
            <div className="text-red-600 font-semibold">{error}</div>
            <Link to="/" className="inline-flex items-center gap-1.5 rounded-xl bg-[#161616] px-4 py-2 text-sm text-white">
              Try another website
            </Link>
          </div>
        )}

        {/* EXPLORE RESULTS WORKSPACE */}
        {data && !loading && (
          <div className="space-y-6">
            {/* Company Identity Header Card */}
            <div className="plaque-card p-6 sm:p-7 flex flex-wrap items-start justify-between gap-5">
              <div className="flex items-start gap-4 max-w-[700px]">
                <img
                  src={data.favicon}
                  alt=""
                  className="h-12 w-12 rounded-xl border border-black/[0.08] bg-white p-1.5 shrink-0"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-2xl font-semibold tracking-[-0.02em]">{data.company_name}</h1>
                    <a
                      href={data.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-black/[0.04] px-2.5 py-0.5 font-mono text-xs text-[#808080] hover:text-[#0b0b0b]"
                    >
                      {data.domain} <ExternalLink className="h-3 w-3" />
                    </a>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#059669]/12 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#047857]">
                      <Sparkles className="h-3 w-3" /> {data.ai_provider}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#0b0b0b]/80">{data.summary}</p>
                </div>
              </div>

              <div className="flex flex-col gap-2 min-w-[210px]">
                <button
                  type="button"
                  onClick={handleContinueToCampaign}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#161616] px-5 py-3 text-sm font-medium text-white hover:bg-black transition cursor-pointer"
                >
                  Launch with 30 Free Credits
                  <ArrowRight className="h-4 w-4" />
                </button>
                <span className="text-center text-[11px] text-[#808080]">
                  Save ICP • Discover real leads • Start outreach
                </span>
              </div>
            </div>

            {/* Step Navigation Tabs */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'company', label: '01. What You Sell', icon: Globe },
                { id: 'icp', label: '02. Who Buys It (ICP)', icon: Target },
                { id: 'leads', label: `03. Real Leads Found (${discoveredLeads.length})`, icon: Search },
                { id: 'outreach', label: '04. Personalized Email & WhatsApp', icon: Mail },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id as any)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition cursor-pointer ${
                    activeTab === t.id
                      ? 'bg-[#161616] text-white'
                      : 'bg-white border border-black/[0.08] text-[#0b0b0b]/80 hover:bg-black/[0.03]'
                  }`}
                >
                  <t.icon className="h-4 w-4" />
                  {t.label}
                </button>
              ))}
            </div>

            {/* TAB 1: COMPANY & COMPETITORS */}
            {activeTab === 'company' && (
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="plaque-card p-6 lg:col-span-7 space-y-5">
                  <div>
                    <div className="text-xs font-mono uppercase tracking-wider text-[#808080]">Products &amp; Services Extracted</div>
                    <ul className="mt-3 space-y-2 text-sm">
                      {(data.products_services || []).map((p: string, i: number) => (
                        <li key={i} className="chip-tile flex items-start gap-2.5 px-4 py-3">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <div className="text-xs font-mono uppercase tracking-wider text-[#808080]">Value Proposition &amp; Positioning</div>
                    <div className="mt-2 chip-tile p-4 text-sm leading-relaxed text-[#0b0b0b]/85">
                      {data.value_proposition}
                    </div>
                  </div>
                </div>

                <div className="plaque-card p-6 lg:col-span-5 space-y-5">
                  <div>
                    <div className="text-xs font-mono uppercase tracking-wider text-[#808080]">Search Keywords for Lead Discovery</div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(data.keywords || []).map((k: string) => (
                        <span key={k} className="rounded-lg bg-[#f6f5f3] border border-black/[0.07] px-3 py-1.5 text-xs font-medium">
                          {k}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-mono uppercase tracking-wider text-[#808080]">Public Signals Detected</div>
                    <div className="mt-3 space-y-2 text-xs">
                      <div className="chip-tile p-3 flex justify-between">
                        <span className="text-[#808080]">Live Website Reachable</span>
                        <span className="font-mono font-semibold text-[#059669]">
                          {data.raw_metadata?.reachable ? 'Yes (HTTP 200)' : 'Limited / Blocked'}
                        </span>
                      </div>
                      <div className="chip-tile p-3 flex justify-between">
                        <span className="text-[#808080]">Public Emails on Site</span>
                        <span className="font-mono">
                          {(data.raw_metadata?.emails_found || []).join(', ') || 'None detected'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('icp')}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#059669] py-3 text-sm font-medium text-white hover:bg-[#047857] cursor-pointer"
                  >
                    Next: View Ideal Customer Profile <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: ICP & FIT SCORE TABLE */}
            {activeTab === 'icp' && (
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="plaque-card p-6 lg:col-span-7">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-semibold">Target Buyer Segments &amp; Fit Scores</h2>
                      <p className="text-xs text-[#808080] mt-0.5">Ranked by alignment with {data.company_name}&apos;s offering</p>
                    </div>
                    <Users className="h-5 w-5 text-[#059669]" />
                  </div>
                  <table className="mt-5 w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-black/[0.08] text-xs uppercase text-[#808080]">
                        <th className="pb-2.5 font-medium">Target Segment</th>
                        <th className="pb-2.5 font-medium">Decision Maker</th>
                        <th className="pb-2.5 font-medium">Size</th>
                        <th className="pb-2.5 text-right font-medium">Fit Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05]">
                      {(data.segments || []).map((seg: any) => (
                        <tr key={seg.segment}>
                          <td className="py-3 font-medium">{seg.segment}</td>
                          <td className="py-3 text-[#808080] text-xs">{seg.decision_maker}</td>
                          <td className="py-3 text-[#808080] text-xs">{seg.company_size}</td>
                          <td className="py-3 text-right font-mono font-semibold text-[#059669]">{seg.fit_score}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="plaque-card p-6 lg:col-span-5 space-y-4">
                  <h3 className="text-base font-semibold">Pain Points &amp; Buying Signals</h3>
                  <div className="chip-tile p-4 space-y-2 text-xs">
                    <div className="font-mono uppercase text-[10px] text-[#808080]">Buyer Pain Points</div>
                    {(data.icp?.pain_points || []).map((p: string) => (
                      <div key={p} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                        <span>{p}</span>
                      </div>
                    ))}
                  </div>
                  <div className="chip-tile p-4 space-y-2 text-xs">
                    <div className="font-mono uppercase text-[10px] text-[#808080]">Buying Triggers</div>
                    {(data.icp?.buying_signals || []).map((s: string) => (
                      <div key={s} className="flex items-start gap-2">
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                        <span>{s}</span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('leads')}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#059669] py-3 text-sm font-medium text-white hover:bg-[#047857] cursor-pointer"
                  >
                    Next: View Real Leads Found ({discoveredLeads.length}) <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* TAB 3: LIVE REAL LEADS DISCOVERY (NO SIGN-IN REQUIRED) */}
            {activeTab === 'leads' && (
              <div className="plaque-card p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">Real Businesses Matching Your ICP</h2>
                    <p className="text-xs text-[#808080] mt-0.5">
                      Live public directory discovery ({leadsProvider || 'openstreetmap'}) — zero fake leads, scored 0–100 automatically.
                    </p>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runExploreLeads(leadQuery, leadLocation);
                    }}
                    className="flex flex-wrap gap-2"
                  >
                    <input
                      value={leadQuery}
                      onChange={(e) => setLeadQuery(e.target.value)}
                      placeholder="Category / keyword"
                      className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-xs"
                    />
                    <input
                      value={leadLocation}
                      onChange={(e) => setLeadLocation(e.target.value)}
                      placeholder="City / country"
                      className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={leadsLoading}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#161616] px-4 py-2 text-xs font-medium text-white cursor-pointer"
                    >
                      {leadsLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                      Search
                    </button>
                  </form>
                </div>

                {leadsLoading ? (
                  <div className="py-12 text-center text-sm text-[#808080] flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-[#059669]" />
                    Searching real businesses for &ldquo;{leadQuery}&rdquo; in {leadLocation || 'global'}…
                  </div>
                ) : discoveredLeads.length === 0 ? (
                  <div className="chip-tile p-8 text-center text-sm text-[#808080]">
                    No businesses returned for this exact query. Try a broader category + city (e.g., &ldquo;school&rdquo; in &ldquo;Delhi&rdquo; or &ldquo;hostel&rdquo; in &ldquo;Karol Bagh&rdquo;).
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {discoveredLeads.map((lead: any, idx: number) => (
                      <div key={idx} className="rounded-xl border border-black/[0.08] bg-[#f8f8f8] p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-sm text-[#0b0b0b]">{lead.business_name}</div>
                          <span className="rounded-full bg-[#059669]/12 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#047857] shrink-0">
                            {lead.score}/100
                          </span>
                        </div>
                        <div className="text-xs text-[#808080] line-clamp-2">{lead.location || '—'}</div>
                        <div className="flex flex-wrap gap-3 text-xs pt-1">
                          {lead.website && (
                            <a href={lead.website} target="_blank" rel="noreferrer" className="text-[#059669] hover:underline truncate max-w-[200px]">
                              {lead.website}
                            </a>
                          )}
                          {lead.phone && <span className="font-mono text-[#0b0b0b]/75">{lead.phone}</span>}
                          {lead.email && <span className="font-mono text-[#059669]">{lead.email}</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveTab('outreach')}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#047857] cursor-pointer"
                  >
                    Next: Preview Personalized Outreach <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: PERSONALIZED OUTREACH PREVIEW */}
            {activeTab === 'outreach' && (
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="plaque-card p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-semibold text-sm">
                      <Mail className="h-4 w-4 text-[#059669]" /> Personalized Cold Email Draft
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy('email', `${data.sample_outreach?.subject_line}\n\n${data.sample_outreach?.cold_email}`)}
                      className="inline-flex items-center gap-1 text-xs text-[#059669] cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" /> {copiedKey === 'email' ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                  <div className="rounded-xl border border-black/[0.08] bg-[#f8f8f8] p-4 space-y-3">
                    <div className="border-b border-black/[0.06] pb-2 text-xs text-[#808080]">
                      Subject: <span className="font-medium text-[#0b0b0b]">{data.sample_outreach?.subject_line}</span>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#0b0b0b]/85">
                      {data.sample_outreach?.cold_email}
                    </pre>
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="plaque-card p-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-sm">
                        <MessageCircle className="h-4 w-4 text-[#059669]" /> WhatsApp Outreach Message
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy('wa', data.sample_outreach?.whatsapp_message)}
                        className="inline-flex items-center gap-1 text-xs text-[#059669] cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" /> {copiedKey === 'wa' ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                    <div className="chip-tile p-4 text-sm leading-relaxed">
                      {data.sample_outreach?.whatsapp_message}
                    </div>
                  </div>

                  <div className="plaque-card p-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-sm">
                        <Phone className="h-4 w-4 text-[#059669]" /> 30-Second Calling Script
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy('call', data.sample_outreach?.calling_script)}
                        className="inline-flex items-center gap-1 text-xs text-[#059669] cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" /> {copiedKey === 'call' ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                    <pre className="chip-tile p-4 whitespace-pre-wrap font-sans text-xs leading-relaxed">
                      {data.sample_outreach?.calling_script}
                    </pre>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Action Banner */}
            <div className="plaque-card p-6 flex flex-wrap items-center justify-between gap-4 bg-[#161616] text-white">
              <div>
                <div className="text-base font-semibold">Ready to discover real businesses for {data.company_name}?</div>
                <div className="text-xs text-white/70 mt-0.5">
                  Find verified leads via Google Places / OpenStreetMap, score 0–100, and launch automated Email &amp; WhatsApp outreach.
                </div>
              </div>
              <button
                type="button"
                onClick={handleContinueToCampaign}
                className="inline-flex items-center gap-2 rounded-xl bg-[#059669] px-5 py-3 text-sm font-medium text-white hover:bg-[#10b981] transition cursor-pointer"
              >
                <Search className="h-4 w-4" /> Find Real Leads Now
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
