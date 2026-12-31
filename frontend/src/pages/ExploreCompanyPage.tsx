import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Building2,
  Check,
  Copy,
  Gift,
  Globe,
  Loader2,
  Mail,
  Plus,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import { VeloraLogo } from '../components/BrandVisuals';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

type Phase =
  | 'preparing'
  | 'research_company'
  | 'explore_competitors'
  | 'define_campaigns'
  | 'find_customers'
  | 'find_people'
  | 'write_emails';

const PHASE_ORDER: Phase[] = [
  'preparing',
  'research_company',
  'explore_competitors',
  'define_campaigns',
  'find_customers',
  'find_people',
  'write_emails',
];

export default function ExploreCompanyPage() {
  const { domain = '' } = useParams();
  const decodedDomain = decodeURIComponent(domain);
  const { user } = useAuth();
  const navigate = useNavigate();

  const [phase, setPhase] = useState<Phase>('preparing');
  const [maxReachedIdx, setMaxReachedIdx] = useState(0);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  // Campaign segments & selected campaign
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [selectedCampaignIdx, setSelectedCampaignIdx] = useState(0);
  const [newCampaignOpen, setNewCampaignOpen] = useState(false);
  const [newCampaignName, setNewCampaignName] = useState('');

  // Real discovered businesses
  const [leads, setLeads] = useState<any[]>([]);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [leadsProvider, setLeadsProvider] = useState('');
  const [selectedLeadIdx, setSelectedLeadIdx] = useState(0);

  // "Wrong company or country?" modal
  const [editContextOpen, setEditContextOpen] = useState(false);
  const [customLocation, setCustomLocation] = useState('');
  const [customDomain, setCustomDomain] = useState(decodedDomain);

  // Active sub-tab for Phases 4-6 (Companies | People | Emails)
  const [outreachTab, setOutreachTab] = useState<'companies' | 'people' | 'emails'>('companies');
  const [copied, setCopied] = useState(false);

  const reachPhase = (p: Phase) => {
    const idx = PHASE_ORDER.indexOf(p);
    setPhase(p);
    setMaxReachedIdx((prev) => Math.max(prev, idx));
  };

  const fetchRealLeadsForSegment = async (query: string, location: string) => {
    setLeadsLoading(true);
    try {
      const res = await apiRequest('/api/ai/explore-leads', {
        method: 'POST',
        body: JSON.stringify({ query, location, max_results: 10 }),
      });
      setLeads(res.leads || []);
      setLeadsProvider(res.provider || 'openstreetmap');
      setSelectedLeadIdx(0);
    } catch {
      setLeads([]);
    } finally {
      setLeadsLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setPhase('preparing');
    setMaxReachedIdx(0);
    setError('');
    setData(null);
    setLeads([]);
    setCustomDomain(decodedDomain);

    const runPipeline = async () => {
      try {
        const res = await apiRequest('/api/ai/explore', {
          method: 'POST',
          body: JSON.stringify({ url: decodedDomain }),
        });
        if (cancelled) return;
        setData(res);

        // Build Explee-style campaign segment cards from real ICP output
        const cats: string[] =
          res.icp?.business_categories?.length > 0
            ? res.icp.business_categories
            : res.icp?.industries || ['Target B2B Companies'];
        const dms: string[] = res.icp?.decision_makers || ['Founder / CEO', 'Operations Director'];
        const pains: string[] = res.icp?.pain_points || ['Manual customer acquisition and high lead cost'];
        const signals: string[] = res.icp?.buying_signals || ['Actively growing team', 'Strong online presence'];
        const loc = (res.icp?.locations?.[0] || 'India').toString();
        setCustomLocation(loc);

        const builtCampaigns = cats.slice(0, 6).map((cat: string, idx: number) => ({
          name: cat,
          fit: Math.max(74, 94 - idx * 3),
          pitch: `Partner with ${cat.toLowerCase()} in ${loc} using ${res.company_name}'s core offering.`,
          pain: pains[idx % pains.length],
          criteria: [
            `Active ${cat} operating in ${loc}`,
            signals[idx % signals.length],
            `Decision maker: ${dms[idx % dms.length]}`,
          ],
          roles: dms.slice(0, 3),
          query: cat,
        }));
        setCampaigns(builtCampaigns);
        setSelectedCampaignIdx(0);

        // Smooth sequential Explee phase progression (matching explee.mp4)
        reachPhase('research_company');
        await new Promise((r) => setTimeout(r, 1100));
        if (cancelled) return;

        reachPhase('explore_competitors');
        await new Promise((r) => setTimeout(r, 1000));
        if (cancelled) return;

        reachPhase('define_campaigns');
        await new Promise((r) => setTimeout(r, 1100));
        if (cancelled) return;

        reachPhase('find_customers');
        setOutreachTab('companies');
        await fetchRealLeadsForSegment(builtCampaigns[0]?.query || res.keywords?.[0] || 'business', loc);
        if (cancelled) return;

        reachPhase('find_people');
        await new Promise((r) => setTimeout(r, 700));
        if (cancelled) return;

        reachPhase('write_emails');
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'Could not analyze this website');
      }
    };

    runPipeline();
    return () => {
      cancelled = true;
    };
  }, [decodedDomain]);

  const handleSelectCampaign = (idx: number) => {
    setSelectedCampaignIdx(idx);
    const camp = campaigns[idx];
    if (camp) {
      fetchRealLeadsForSegment(camp.query, customLocation);
    }
  };

  const handleAddCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCampaignName.trim()) return;
    const item = {
      name: newCampaignName.trim(),
      fit: 90,
      pitch: `Custom outbound segment targeting ${newCampaignName.trim()} in ${customLocation || 'your region'}.`,
      pain: 'Looking for reliable partners and faster growth.',
      criteria: [`Active ${newCampaignName.trim()}`, `Located in ${customLocation || 'Target region'}`],
      roles: ['Founder', 'Director', 'Head of Operations'],
      query: newCampaignName.trim(),
    };
    const next = [...campaigns, item];
    setCampaigns(next);
    setSelectedCampaignIdx(next.length - 1);
    setNewCampaignName('');
    setNewCampaignOpen(false);
    reachPhase('find_customers');
    setOutreachTab('companies');
    fetchRealLeadsForSegment(item.query, customLocation);
  };

  const handleStartOutreach = () => {
    if (data) {
      sessionStorage.setItem(
        'velora_onboarding_brief',
        JSON.stringify({
          bizSell: data.summary || data.company_name,
          bizBuyer: campaigns[selectedCampaignIdx]?.name || '',
          bizGeo: customLocation,
        })
      );
    }
    navigate(user ? '/dashboard/find-leads' : `/auth?mode=register&website=${encodeURIComponent(decodedDomain)}`);
  };

  const activeLead = leads[selectedLeadIdx] || null;
  const activeCampaign = campaigns[selectedCampaignIdx] || null;

  const buildPersonalizedEmail = (lead: any) => {
    if (!lead || !data) {
      return {
        to: 'contact@prospect.com',
        subject: data?.sample_outreach?.subject_line || `Quick partnership idea from ${data?.company_name || decodedDomain}`,
        body: data?.sample_outreach?.cold_email || '',
      };
    }
    const domainGuess = lead.website
      ? lead.website.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0]
      : '';
    return {
      to: lead.email || (domainGuess ? `team@${domainGuess}` : 'Public email pending enrichment'),
      subject: `Quick idea for ${lead.business_name}`,
      body:
        `Hi ${lead.decision_maker_name || `${lead.business_name} team`},\n\n` +
        `I came across ${lead.business_name} in ${lead.location || customLocation} and noticed your focus in ${lead.business_category || activeCampaign?.name || 'your space'}.\n\n` +
        `I'm reaching out from ${data.company_name} (${data.domain}) — ${data.value_proposition || data.summary}\n\n` +
        `Would you be open to a quick 10-minute chat this week to explore how we can work together?\n\n` +
        `Best,\n${data.company_name}`,
    };
  };

  const emailPreview = buildPersonalizedEmail(activeLead);

  // PHASE 0: EXACT EXPLEE "Preparing a demo for <domain>" SCREEN
  if (phase === 'preparing' && !error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f6f5f3] text-[#0b0b0b] px-4">
        <div className="h-3.5 w-3.5 rounded-[3px] bg-[#16a34a] pulse-emerald mb-4" />
        <div className="text-center text-[15px] leading-snug text-[#0b0b0b]/80">
          Preparing a demo
          <br />
          for <span className="font-medium text-[#0b0b0b]">{decodedDomain}</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f6f5f3] px-4">
        <div className="plaque-card max-w-md p-8 text-center space-y-4">
          <div className="text-red-600 font-semibold">{error}</div>
          <Link to="/" className="inline-block rounded-xl bg-[#161616] px-5 py-2.5 text-sm text-white">
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const isStepDone = (p: Phase) => maxReachedIdx > PHASE_ORDER.indexOf(p);
  const isStepActive = (p: Phase) => phase === p;

  return (
    <div className="flex min-h-screen bg-[#f6f5f3] text-[#0b0b0b]">
      {/* LEFT FIXED EXPLEE PROGRESS SIDEBAR */}
      <aside className="hidden lg:flex w-[300px] shrink-0 flex-col border-r border-black/[0.08] bg-[#f6f5f3] p-5 space-y-4 overflow-y-auto">
        <Link to="/" className="inline-block">
          <VeloraLogo size={20} />
        </Link>

        {/* Company Mini Header */}
        <div className="flex items-center gap-2 pt-1">
          {data?.favicon && (
            <img
              src={data.favicon}
              alt=""
              className="h-5 w-5 rounded-[4px] shrink-0"
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
            />
          )}
          <span className="truncate text-sm font-semibold">{data?.company_name || decodedDomain}</span>
          <span className="ml-auto rounded bg-black/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-[#808080]">
            Demo
          </span>
        </div>

        {/* STEP 1: Research your company */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => setPhase('research_company')}
            className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium cursor-pointer ${
              isStepActive('research_company') ? 'bg-black/[0.06] text-[#0b0b0b]' : 'text-[#0b0b0b]/80 hover:bg-black/[0.04]'
            }`}
          >
            <span className="flex h-4 w-4 items-center justify-center rounded-[4px] bg-[#16a34a]/15 text-[#16a34a]">
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
            1. Research your company
          </button>

          <p className="px-2 text-xs leading-relaxed text-[#0b0b0b]/75 line-clamp-3">
            {data?.summary}
          </p>

          <div className="space-y-1 px-2 text-[11.5px]">
            <div className="flex justify-between">
              <span className="text-[#808080]">Location</span>
              <span className="font-medium">{customLocation || 'Global'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#808080]">Domain</span>
              <span className="font-mono text-[11px]">{data?.domain}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#808080]">AI Engine</span>
              <span className="font-mono text-[11px] text-[#059669]">{data?.ai_provider}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditContextOpen(true)}
            className="w-full rounded-lg bg-[#27272a] py-2 text-xs font-medium text-white hover:bg-[#161616] transition cursor-pointer"
          >
            Wrong company or country?
          </button>
        </div>

        {/* STEP 2: Explore competitors */}
        <div className="pt-1 border-t border-black/[0.06]">
          <button
            type="button"
            onClick={() => maxReachedIdx >= 2 && setPhase('explore_competitors')}
            className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium cursor-pointer ${
              isStepActive('explore_competitors') ? 'bg-black/[0.06] text-[#0b0b0b]' : 'text-[#0b0b0b]/80 hover:bg-black/[0.04]'
            }`}
          >
            {isStepDone('explore_competitors') || maxReachedIdx >= 2 ? (
              <span className="flex h-4 w-4 items-center justify-center rounded-[4px] bg-[#16a34a]/15 text-[#16a34a]">
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
            ) : (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#059669]" />
            )}
            2. Explore competitors
          </button>
          {isStepActive('explore_competitors') && (
            <div className="mt-1.5 pl-6 space-y-1 font-mono text-[10.5px] text-[#808080]">
              <div>✓ listing {data?.domain} products…</div>
              <div>✓ mapping positioning &amp; alternatives…</div>
              <div>› identifying closest segments…</div>
            </div>
          )}
        </div>

        {/* STEP 3: Define campaigns + clickable segment list */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => maxReachedIdx >= 3 && setPhase('define_campaigns')}
            className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium cursor-pointer ${
              isStepActive('define_campaigns') ? 'bg-black/[0.06] text-[#0b0b0b]' : 'text-[#0b0b0b]/80 hover:bg-black/[0.04]'
            }`}
          >
            {maxReachedIdx >= 3 ? (
              <span className="flex h-4 w-4 items-center justify-center rounded-[4px] bg-[#16a34a]/15 text-[#16a34a]">
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
            ) : (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#059669]" />
            )}
            3. Define campaigns
          </button>

          {maxReachedIdx >= 3 && (
            <div className="space-y-1 pl-2">
              {campaigns.map((c, idx) => (
                <button
                  key={c.name + idx}
                  type="button"
                  onClick={() => handleSelectCampaign(idx)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition cursor-pointer ${
                    selectedCampaignIdx === idx
                      ? 'bg-white shadow-xs font-semibold text-[#0b0b0b]'
                      : 'text-[#0b0b0b]/75 hover:bg-black/[0.04]'
                  }`}
                >
                  <span className="truncate pr-2">{c.name}</span>
                  <span className="font-mono text-[10.5px] text-[#059669]">{c.fit}%</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setNewCampaignOpen(true)}
                className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-[#808080] hover:text-[#0b0b0b] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> New campaign
              </button>
            </div>
          )}
        </div>

        {/* STEPS 4, 5, 6 */}
        <div className="space-y-1 pt-1 border-t border-black/[0.06]">
          {[
            { p: 'find_customers' as Phase, label: '4. Find potential customers', tab: 'companies' as const, min: 4 },
            { p: 'find_people' as Phase, label: '5. Find decision makers', tab: 'people' as const, min: 5 },
            { p: 'write_emails' as Phase, label: '6. Write emails', tab: 'emails' as const, min: 6 },
          ].map((st) => (
            <button
              key={st.p}
              type="button"
              disabled={maxReachedIdx < st.min}
              onClick={() => {
                setPhase(st.p);
                setOutreachTab(st.tab);
              }}
              className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition cursor-pointer disabled:opacity-40 ${
                phase === st.p ? 'bg-black/[0.06] text-[#0b0b0b]' : 'text-[#0b0b0b]/80 hover:bg-black/[0.04]'
              }`}
            >
              {maxReachedIdx >= st.min ? (
                <span className="flex h-4 w-4 items-center justify-center rounded-[4px] bg-[#16a34a]/15 text-[#16a34a]">
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
              ) : (
                <span className="h-3.5 w-3.5 rounded-full border border-black/20" />
              )}
              {st.label}
            </button>
          ))}
        </div>
      </aside>

      {/* RIGHT MAIN WORKSPACE */}
      <main className="flex-1 min-w-0 p-5 sm:p-8 space-y-6 overflow-y-auto">
        {/* Top Explee Promotional CTA Banner */}
        <div className="plaque-card flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#16a34a]/12 text-[#16a34a]">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#0b0b0b]">Get new clients with 30 free credits</div>
              <div className="text-xs text-[#808080]">No upfront charge · Real businesses · Start outbound in 60s</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleStartOutreach}
            className="rounded-lg bg-[#22c55e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#16a34a] transition cursor-pointer"
          >
            Start outreach
          </button>
        </div>

        {/* PHASE 1: RESEARCH YOUR COMPANY */}
        {phase === 'research_company' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-normal tracking-[-0.02em]">Research your company</h1>
            <div className="plaque-card p-6 sm:p-8 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold">{data?.company_name}</h2>
                  <p className="mt-1.5 text-sm text-[#0b0b0b]/80 max-w-2xl leading-relaxed">{data?.summary}</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md bg-[#16a34a]/15 px-2.5 py-1 text-xs font-semibold text-[#15803d]">
                  <Check className="h-3.5 w-3.5" /> Found
                </span>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-lg bg-[#f6f5f3] px-3 py-1.5 font-medium">{customLocation || 'Global'}</span>
                <span className="rounded-lg bg-[#f6f5f3] px-3 py-1.5 font-mono">{data?.domain}</span>
                {data?.raw_metadata?.reachable && (
                  <span className="rounded-lg bg-[#16a34a]/10 px-3 py-1.5 text-[#15803d] font-medium">Live Website Verified</span>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-black/[0.06]">
                {(data?.keywords || []).map((k: string) => (
                  <span key={k} className="rounded-md bg-[#f6f5f3] px-2.5 py-1 text-xs text-[#0b0b0b]/75">
                    {k}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* PHASE 2: EXPLORE COMPETITORS (EXACT MATCH TO d_02) */}
        {phase === 'explore_competitors' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-normal tracking-[-0.02em]">Explore competitors</h1>
            <div className="plaque-card p-6 sm:p-8 space-y-6">
              <div>
                <h2 className="text-base font-semibold text-[#0b0b0b]">
                  {data?.positioning || `${data?.company_name}, ${customLocation}`}
                </h2>
                <ul className="mt-2.5 space-y-1.5 text-sm text-[#0b0b0b]/75">
                  {((data?.highlights && data.highlights.length > 0)
                    ? data.highlights
                    : (data?.products_services || []).slice(0, 3)
                  ).map((h: string, i: number) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-2 h-1 w-1 rounded-full bg-[#808080] shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* SEARCH QUERY CHIPS */}
              <div className="space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#808080]">Search</div>
                <div className="flex flex-wrap gap-2">
                  {(data?.competitor_search_queries || data?.keywords?.slice(0, 3) || []).map((q: string) => (
                    <span
                      key={q}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.08] bg-[#f8f8f8] px-3 py-1.5 text-xs text-[#0b0b0b]/85"
                    >
                      <Search className="h-3 w-3 text-[#808080]" />
                      {q}
                    </span>
                  ))}
                </div>
              </div>

              {/* COMPETITOR DOMAIN GRID WITH LIVE FAVICONS */}
              <div className="space-y-3 pt-2 border-t border-black/[0.06]">
                <span className="inline-flex items-center gap-1 rounded-md bg-[#16a34a]/15 px-2.5 py-0.5 text-xs font-semibold text-[#15803d]">
                  <Check className="h-3.5 w-3.5" /> {(data?.competitors || []).length} found
                </span>

                {(data?.competitors || []).length > 0 ? (
                  <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                    {(data.competitors || []).map((comp: string) => {
                      const cleanDom = String(comp).replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0].trim();
                      const fav = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanDom)}&sz=64`;
                      return (
                        <a
                          key={cleanDom}
                          href={`https://${cleanDom}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-2.5 rounded-xl border border-black/[0.07] bg-[#f8f8f8] px-3.5 py-2.5 text-xs font-medium text-[#0b0b0b] hover:bg-white hover:shadow-xs transition"
                        >
                          <img
                            src={fav}
                            alt=""
                            className="h-4 w-4 rounded-[3px] shrink-0"
                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                          />
                          <span className="truncate font-mono">{cleanDom}</span>
                        </a>
                      );
                    })}
                  </div>
                ) : (
                  <div className="chip-tile p-4 text-xs text-[#808080]">
                    Save your Groq API key in Admin Panel → API Keys to discover live competitor domains automatically.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* PHASE 3: DEFINE CAMPAIGNS (EXACT 2-COLUMN SEGMENT CARDS) */}
        {phase === 'define_campaigns' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-normal tracking-[-0.02em]">Define campaigns</h1>
            <div className="grid gap-4 md:grid-cols-2">
              {campaigns.map((c, idx) => (
                <div
                  key={c.name + idx}
                  onClick={() => {
                    handleSelectCampaign(idx);
                    reachPhase('find_customers');
                    setOutreachTab('companies');
                  }}
                  className={`plaque-card p-6 space-y-3.5 cursor-pointer transition hover:shadow-md ${
                    selectedCampaignIdx === idx ? 'ring-2 ring-[#16a34a]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-semibold text-base">
                      <Building2 className="h-4 w-4 text-[#808080]" />
                      {c.name}
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#16a34a]">{c.fit}% fit</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-black/[0.06] overflow-hidden">
                    <div className="h-full rounded-full bg-[#22c55e]" style={{ width: `${c.fit}%` }} />
                  </div>
                  <p className="text-xs leading-relaxed text-[#0b0b0b]/80">{c.pitch}</p>
                  <div className="rounded-lg bg-[#f6f5f3] p-3 text-xs">
                    <div className="font-mono text-[10px] uppercase text-[#808080]">Pain</div>
                    <div className="mt-0.5 text-[#0b0b0b]/85">{c.pain}</div>
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="font-mono text-[10px] uppercase text-[#808080]">Criteria</div>
                    {c.criteria.map((cr: string) => (
                      <div key={cr} className="flex items-center gap-1.5 text-[#0b0b0b]/80">
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#16a34a]" />
                        <span>{cr}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PHASES 4, 5, 6: COMPANIES | PEOPLE | EMAILS WORKSPACE (MATCHING EXPLEE FRAMES 8–12 & d_06) */}
        {(phase === 'find_customers' || phase === 'find_people' || phase === 'write_emails') && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-normal tracking-[-0.02em]">
                {outreachTab === 'companies'
                  ? 'Find potential customers'
                  : outreachTab === 'people'
                  ? 'Find decision makers'
                  : 'Write emails'}
              </h1>

              {/* Segment Search Refiner */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchRealLeadsForSegment(activeCampaign?.query || data?.keywords?.[0] || 'business', customLocation);
                }}
                className="flex items-center gap-2"
              >
                <input
                  value={customLocation}
                  onChange={(e) => setCustomLocation(e.target.value)}
                  placeholder="City / Country"
                  className="w-36 rounded-lg border border-black/10 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#161616] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                >
                  <Search className="h-3.5 w-3.5" /> Refresh
                </button>
              </form>
            </div>

            {/* 3-TAB SWITCHER: Companies | People | Emails */}
            <div className="inline-flex rounded-xl bg-black/[0.04] p-1 gap-1">
              {[
                { id: 'companies', label: `Companies (${leads.length})`, icon: Building2, p: 'find_customers' as Phase },
                { id: 'people', label: `People (${leads.length})`, icon: Users, p: 'find_people' as Phase },
                { id: 'emails', label: 'Emails', icon: Mail, p: 'write_emails' as Phase },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setOutreachTab(t.id as any);
                    setPhase(t.p);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                    outreachTab === t.id ? 'bg-white text-[#0b0b0b] shadow-xs' : 'text-[#808080] hover:text-[#0b0b0b]'
                  }`}
                >
                  <t.icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              ))}
            </div>

            {/* TAB A: COMPANIES TABLE WITH FAVICONS (Frame 8) */}
            {outreachTab === 'companies' && (
              <div className="plaque-card overflow-x-auto">
                {leadsLoading ? (
                  <div className="py-14 px-6 flex flex-col items-center justify-center space-y-5">
                    <div className="plaque-card max-w-md w-full p-6 text-left space-y-2 border border-black/[0.06]">
                      <div className="tabular-nums text-3xl font-semibold text-[#0b0b0b]">0–100 AI Fit</div>
                      <div className="text-xs text-[#808080]">Finding &amp; scoring real businesses for &ldquo;{activeCampaign?.name}&rdquo; in {customLocation}</div>
                      <div className="flex items-center gap-2 pt-2 text-xs text-[#059669]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Querying live directory…
                      </div>
                    </div>
                  </div>
                ) : leads.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#808080]">
                    No real businesses returned for &ldquo;{activeCampaign?.name}&rdquo; in {customLocation}. Click <b>+ New campaign</b> in the left sidebar or update the location above.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.08] uppercase text-[#808080]">
                        <th className="p-4">Company</th>
                        <th className="py-3.5 pr-4">Description</th>
                        <th className="py-3.5 pr-4">Location</th>
                        <th className="py-3.5 pr-4 text-right">AI Fit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05]">
                      {leads.map((l, idx) => {
                        const initials = (l.business_name || 'B').slice(0, 2).toUpperCase();
                        return (
                          <tr
                            key={idx}
                            onClick={() => {
                              setSelectedLeadIdx(idx);
                              setOutreachTab('emails');
                              setPhase('write_emails');
                            }}
                            className="hover:bg-black/[0.02] cursor-pointer"
                          >
                            <td className="p-4">
                              <div className="flex items-center gap-3">
                                {l.favicon ? (
                                  <img
                                    src={l.favicon}
                                    alt=""
                                    className="h-6 w-6 rounded-md border border-black/[0.06] bg-white p-0.5 shrink-0"
                                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                  />
                                ) : (
                                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#059669]/12 text-[10px] font-semibold text-[#047857] shrink-0">
                                    {initials}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="font-semibold text-sm text-[#0b0b0b] truncate">{l.business_name}</div>
                                  <div className="font-mono text-[11px] text-[#808080] truncate">{l.domain || l.website || leadsProvider}</div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 pr-4 text-[#0b0b0b]/75 max-w-[280px] truncate">
                              {l.company_info || l.business_category || activeCampaign?.name}
                            </td>
                            <td className="py-3.5 pr-4 text-[#808080] max-w-[220px] truncate">{l.location || '—'}</td>
                            <td className="py-3.5 pr-4 text-right">
                              <span className="rounded-full bg-[#16a34a]/12 px-2.5 py-0.5 font-mono font-semibold text-[#15803d]">
                                {l.score}/100
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* TAB B: PEOPLE / DECISION MAKERS 4-COLUMN TABLE WITH AVATARS & FAVICONS (EXACT d_06) */}
            {outreachTab === 'people' && (
              <div className="plaque-card overflow-x-auto">
                {leads.length === 0 ? (
                  <div className="p-10 text-sm text-[#808080] text-center">
                    Discover companies in the Companies tab first to identify decision makers.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.08] uppercase text-[#808080]">
                        <th className="p-4">Decision Maker</th>
                        <th className="py-3.5 pr-4">Job Title</th>
                        <th className="py-3.5 pr-4">Company</th>
                        <th className="py-3.5 pr-4">Geo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05]">
                      {leads.map((l, idx) => {
                        const role = l.decision_maker_role || (activeCampaign?.roles || ['Founder', 'Director', 'Operations Head'])[idx % 3] || 'Decision Maker';
                        const displayName = l.decision_maker_name || `${role} at ${l.business_name}`;
                        const avatarUrl = `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=059669,161616,047857,3f3f46&textColor=ffffff`;
                        return (
                          <tr
                            key={idx}
                            onClick={() => {
                              setSelectedLeadIdx(idx);
                              setOutreachTab('emails');
                              setPhase('write_emails');
                            }}
                            className="hover:bg-black/[0.02] cursor-pointer"
                          >
                            <td className="p-4">
                              <div className="flex items-center gap-3">
                                <img
                                  src={avatarUrl}
                                  alt={displayName}
                                  className="h-8 w-8 rounded-full border border-black/[0.08] shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="font-semibold text-sm text-[#0b0b0b] truncate">{displayName}</div>
                                  <div className="font-mono text-[10.5px] text-[#059669] truncate">
                                    {l.email || l.phone || 'Enrich via Hunter/Apollo'}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 pr-4 font-medium text-[#0b0b0b]/80">{role}</td>
                            <td className="py-3.5 pr-4">
                              <div className="inline-flex items-center gap-2">
                                {l.favicon && (
                                  <img
                                    src={l.favicon}
                                    alt=""
                                    className="h-4 w-4 rounded-[3px] shrink-0"
                                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                  />
                                )}
                                <span className="font-mono text-[#0b0b0b]/80">{l.domain || l.business_name}</span>
                              </div>
                            </td>
                            <td className="py-3.5 pr-4 text-[#808080]">{(l.location || customLocation).split(',').slice(-2).join(', ')}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* TAB C: 2-COLUMN SPLIT EMAIL STUDIO WITH AVATARS (EXACT MATCH TO FRAMES 10–12) */}
            {outreachTab === 'emails' && (
              <div className="plaque-card grid lg:grid-cols-12 overflow-hidden min-h-[440px]">
                {/* Left Lead List */}
                <div className="lg:col-span-4 border-r border-black/[0.08] divide-y divide-black/[0.05] max-h-[520px] overflow-y-auto">
                  {leads.length === 0 ? (
                    <div className="p-5 text-xs text-[#808080]">
                      Sample prospect preview (no directory matches for this filter).
                    </div>
                  ) : (
                    leads.map((l, idx) => {
                      const role = l.decision_maker_role || (activeCampaign?.roles || ['Founder', 'Director', 'Operations Head'])[idx % 3];
                      const avatarUrl = `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(l.business_name)}&backgroundColor=059669,161616,047857,3f3f46&textColor=ffffff`;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedLeadIdx(idx)}
                          className={`flex w-full items-start gap-3 p-4 text-left transition cursor-pointer ${
                            selectedLeadIdx === idx
                              ? 'bg-white ring-1 ring-inset ring-[#161616]'
                              : 'bg-[#f8f8f8]/60 hover:bg-white'
                          }`}
                        >
                          <img
                            src={l.favicon || avatarUrl}
                            alt=""
                            className="mt-0.5 h-8 w-8 rounded-full border border-black/[0.08] bg-white object-cover shrink-0"
                            onError={(e) => { (e.target as HTMLImageElement).src = avatarUrl; }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-sm truncate">{l.decision_maker_name || l.business_name}</div>
                            <div className="text-xs text-[#808080] truncate">
                              {role} · {l.domain || l.business_name}
                            </div>
                            <div className="mt-1 font-mono text-[11px] text-[#808080] truncate">
                              {l.email || l.phone || 'Ready for outreach'}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Right Live Personalized Email Composer */}
                <div className="lg:col-span-8 p-6 flex flex-col justify-between bg-white space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-black/[0.06] pb-2.5 text-xs">
                      <div>
                        <span className="text-[#808080]">To: </span>
                        <span className="font-mono font-medium">{emailPreview.to}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(`Subject: ${emailPreview.subject}\n\n${emailPreview.body}`);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 text-[#059669] cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                    <div className="border-b border-black/[0.06] pb-2.5 text-xs">
                      <span className="text-[#808080]">Subj: </span>
                      <span className="font-medium text-[#0b0b0b]">{emailPreview.subject}</span>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#0b0b0b]/85 pt-1">
                      {emailPreview.body}
                    </pre>
                  </div>

                  <div className="pt-4 border-t border-black/[0.06] flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleStartOutreach}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#22c55e] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#16a34a] transition cursor-pointer"
                    >
                      <Send className="h-4 w-4" /> Claim 30 free credits &amp; send
                    </button>
                    <span className="text-xs text-[#808080]">
                      Saves leads to CRM &amp; enables automated Email + WhatsApp follow-ups
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* "Wrong company or country?" Modal */}
      {editContextOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="plaque-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Change Company or Target Location</h3>
              <button type="button" onClick={() => setEditContextOpen(false)} className="cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setEditContextOpen(false);
                const clean = customDomain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
                if (clean && clean !== decodedDomain) {
                  navigate(`/explore/${encodeURIComponent(clean)}`);
                } else {
                  fetchRealLeadsForSegment(activeCampaign?.query || 'business', customLocation);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs text-[#808080]">Website Domain</label>
                <input
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#808080]">Target City / Country</label>
                <input
                  value={customLocation}
                  onChange={(e) => setCustomLocation(e.target.value)}
                  placeholder="e.g., Delhi, Mumbai, London, USA"
                  className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm"
                />
              </div>
              <button type="submit" className="w-full rounded-xl bg-[#161616] py-2.5 text-sm font-medium text-white cursor-pointer">
                Update &amp; Refresh Leads
              </button>
            </form>
          </div>
        </div>
      )}

      {/* "+ New campaign" Modal */}
      {newCampaignOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="plaque-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Add Custom Target Campaign</h3>
              <button type="button" onClick={() => setNewCampaignOpen(false)} className="cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddCampaign} className="space-y-3">
              <input
                required
                value={newCampaignName}
                onChange={(e) => setNewCampaignName(e.target.value)}
                placeholder="e.g., Coaching Institutes, Private Schools, Dental Clinics"
                className="w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2.5 text-sm"
              />
              <button type="submit" className="w-full rounded-xl bg-[#059669] py-2.5 text-sm font-medium text-white cursor-pointer">
                Create Campaign &amp; Find Leads
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
