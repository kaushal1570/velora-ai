import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  Globe,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

export function AIResearchPage() {
  const { refreshUser } = useAuth();
  const [url, setUrl] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analyses, setAnalyses] = useState<any[]>([]);
  const [icps, setIcps] = useState<any[]>([]);
  const [error, setError] = useState('');

  // ICP form
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<number | ''>('');
  const [bizDesc, setBizDesc] = useState('');
  const [idealHint, setIdealHint] = useState('');
  const [geo, setGeo] = useState('');
  const [genIcpLoading, setGenIcpLoading] = useState(false);

  const loadData = async () => {
    try {
      const [a, i] = await Promise.all([
        apiRequest<any[]>('/api/ai/analyses'),
        apiRequest<any[]>('/api/ai/icps'),
      ]);
      setAnalyses(a);
      setIcps(i);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
    const brief = sessionStorage.getItem('velora_onboarding_brief');
    if (brief) {
      try {
        const parsed = JSON.parse(brief);
        setBizDesc(parsed.bizSell || '');
        setIdealHint(parsed.bizBuyer || '');
        setGeo(parsed.bizGeo || '');
        sessionStorage.removeItem('velora_onboarding_brief');
      } catch {
        // ignore
      }
    }
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setAnalyzing(true);
    setError('');
    try {
      const res = await apiRequest('/api/ai/analyze-website', {
        method: 'POST',
        body: JSON.stringify({ url: url.trim() }),
      });
      setAnalyses((prev) => [res, ...prev]);
      setSelectedAnalysisId(res.id);
      setUrl('');
      refreshUser();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGenerateICP = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenIcpLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/ai/generate-icp', {
        method: 'POST',
        body: JSON.stringify({
          analysis_id: selectedAnalysisId || null,
          business_description: bizDesc,
          ideal_customer_hint: idealHint,
          geography: geo,
        }),
      });
      setIcps((prev) => [res, ...prev]);
      refreshUser();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGenIcpLoading(false);
    }
  };

  const handleDeleteIcp = async (id: number) => {
    await apiRequest(`/api/ai/icps/${id}`, { method: 'DELETE' });
    setIcps((prev) => prev.filter((x) => x.id !== id));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">AI Website Analysis &amp; Customer Research</h1>
        <p className="mt-1 text-sm text-[#808080]">
          Analyze any website to extract positioning &amp; competitors, then generate Ideal Customer Profiles (ICPs).
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Website Analysis Form */}
        <div className="plaque-card p-6">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Globe className="h-4 w-4 text-[#059669]" />
            A. Website Analysis (2 credits)
          </div>
          <p className="mt-1 text-xs text-[#808080]">
            Scrapes live pages and analyzes products, services, target market, competitors &amp; positioning.
          </p>
          <form onSubmit={handleAnalyze} className="mt-4 flex gap-2">
            <input
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="e.g., stripe.com or https://yourdomain.com"
              className="flex-1 rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2.5 text-sm focus:border-[#161616] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#161616] px-4 py-2.5 text-sm font-medium text-white hover:bg-black disabled:opacity-50 cursor-pointer"
            >
              {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Analyze
            </button>
          </form>

          {analyses.length > 0 && (
            <div className="mt-5 space-y-3 max-h-[380px] overflow-y-auto pr-1">
              {analyses.map((a) => (
                <div key={a.id} className="chip-tile p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-sm">{a.company_name || a.url}</div>
                    <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] text-[#059669] border border-black/[0.06]">
                      {a.ai_provider}
                    </span>
                  </div>
                  <p className="text-xs text-[#0b0b0b]/80 leading-relaxed">{a.summary}</p>
                  {(a.products_services || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {a.products_services.slice(0, 4).map((p: string, i: number) => (
                        <span key={i} className="rounded-md bg-white px-2 py-0.5 text-[11px] border border-black/[0.06]">
                          {p}
                        </span>
                      ))}
                    </div>
                  )}
                  {(a.competitors || []).length > 0 && (
                    <div className="text-[11px] text-[#808080]">
                      Competitors: <span className="text-[#0b0b0b]">{a.competitors.join(', ')}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ICP Generator Form */}
        <div className="plaque-card p-6">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Target className="h-4 w-4 text-[#059669]" />
            B. Generate Ideal Customer Profile (2 credits)
          </div>
          <form onSubmit={handleGenerateICP} className="mt-4 space-y-3">
            {analyses.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-[#808080]">Based on Website Analysis (optional)</label>
                <select
                  value={selectedAnalysisId}
                  onChange={(e) => setSelectedAnalysisId(e.target.value ? Number(e.target.value) : '')}
                  className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm"
                >
                  <option value="">— Use custom description below —</option>
                  {analyses.map((a) => (
                    <option key={a.id} value={a.id}>{a.company_name || a.url}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#808080]">Business / Offer Description</label>
              <textarea
                rows={2}
                value={bizDesc}
                onChange={(e) => setBizDesc(e.target.value)}
                placeholder="What products or services do you offer?"
                className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm focus:bg-white focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#808080]">Target Buyer Hint</label>
                <input
                  value={idealHint}
                  onChange={(e) => setIdealHint(e.target.value)}
                  placeholder="e.g., SaaS Founders, Clinics"
                  className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#808080]">Target Geography</label>
                <input
                  value={geo}
                  onChange={(e) => setGeo(e.target.value)}
                  placeholder="e.g., Bengaluru, London, USA"
                  className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm focus:bg-white focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={genIcpLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#059669] py-2.5 text-sm font-medium text-white hover:bg-[#047857] disabled:opacity-50 cursor-pointer"
            >
              {genIcpLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Generate ICP Profile
            </button>
          </form>
        </div>
      </div>

      {/* Saved ICP Profiles */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Saved Ideal Customer Profiles ({icps.length})</h2>
        {icps.length === 0 ? (
          <div className="plaque-card p-8 text-center text-sm text-[#808080]">
            No ICP profiles generated yet. Analyze a website or fill out the form above.
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {icps.map((icp) => (
              <div key={icp.id} className="plaque-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-base">{icp.title}</h3>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {(icp.industries || []).map((ind: string) => (
                        <span key={ind} className="rounded-full bg-[#059669]/10 px-2.5 py-0.5 text-xs font-medium text-[#047857]">
                          {ind}
                        </span>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteIcp(icp.id)}
                    className="rounded-lg p-1.5 text-[#808080] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="chip-tile p-3">
                    <div className="font-semibold text-[#808080] uppercase text-[10px]">Decision Makers</div>
                    <ul className="mt-1.5 space-y-1">
                      {(icp.decision_makers || []).map((d: string) => <li key={d}>• {d}</li>)}
                    </ul>
                  </div>
                  <div className="chip-tile p-3">
                    <div className="font-semibold text-[#808080] uppercase text-[10px]">Locations &amp; Size</div>
                    <div className="mt-1.5">{(icp.locations || []).join(', ')}</div>
                    <div className="mt-1 text-[#808080]">{(icp.company_sizes || []).join(' · ')}</div>
                  </div>
                </div>

                <div className="chip-tile p-3 text-xs">
                  <div className="font-semibold text-[#808080] uppercase text-[10px]">Pain Points &amp; Buying Signals</div>
                  <ul className="mt-1.5 space-y-1">
                    {(icp.pain_points || []).slice(0, 3).map((p: string) => (
                      <li key={p} className="flex items-start gap-1.5">
                        <Check className="mt-0.5 h-3 w-3 shrink-0 text-[#059669]" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to="/dashboard/find-leads"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669] hover:underline"
                >
                  Use this ICP to Find Real Leads →
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function FindLeadsPage() {
  const { refreshUser } = useAuth();
  const [form, setForm] = useState({
    industry: '',
    business_category: '',
    location: '',
    company_size: '',
    keywords: '',
    website: '',
    decision_maker_role: '',
    source: 'google_places',
    max_results: 10,
    enrich_websites: true,
  });
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  // Manual Lead Add
  const [manualOpen, setManualOpen] = useState(false);
  const [manual, setManual] = useState({
    business_name: '',
    website: '',
    email: '',
    phone: '',
    location: '',
    industry: '',
    decision_maker_name: '',
    decision_maker_role: '',
  });
  const [manualMsg, setManualMsg] = useState('');

  const handleDiscover = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    setError('');
    setResult(null);
    try {
      const data = await apiRequest('/api/leads/discover', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setResult(data);
      refreshUser();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSearching(false);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualMsg('');
    try {
      await apiRequest('/api/leads', {
        method: 'POST',
        body: JSON.stringify(manual),
      });
      setManualMsg('Lead saved and scored in your CRM!');
      setManual({
        business_name: '',
        website: '',
        email: '',
        phone: '',
        location: '',
        industry: '',
        decision_maker_name: '',
        decision_maker_role: '',
      });
    } catch (err: any) {
      setManualMsg(err.message);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    setError('');
    try {
      const res = await apiRequest('/api/leads/import-csv', { method: 'POST', body: fd });
      setResult({
        configured: true,
        provider: 'csv_import',
        saved_count: res.imported,
        skipped_duplicates: res.duplicates_skipped,
        leads: [],
        message: `Imported ${res.imported} leads from CSV (${res.duplicates_skipped} duplicates skipped). View them in My Leads (CRM).`,
      });
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Find Real B2B Leads</h1>
          <p className="mt-1 text-sm text-[#808080]">
            Discover real businesses via Google Places API, OpenStreetMap, direct website lookup, or CSV import. Zero fake leads.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-4 py-2 text-sm font-medium hover:bg-black/[0.03] cursor-pointer">
            <Upload className="h-4 w-4" />
            Import CSV
            <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() => setManualOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#161616] px-4 py-2 text-sm font-medium text-white hover:bg-black cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Lead Manually
          </button>
        </div>
      </div>

      {manualOpen && (
        <form onSubmit={handleManualAdd} className="plaque-card p-6 space-y-4">
          <h2 className="text-base font-semibold">Add Real Lead to CRM</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input required placeholder="Business Name *" value={manual.business_name} onChange={(e) => setManual({ ...manual, business_name: e.target.value })} className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
            <input placeholder="Website (e.g. acme.com)" value={manual.website} onChange={(e) => setManual({ ...manual, website: e.target.value })} className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
            <input type="email" placeholder="Public Email" value={manual.email} onChange={(e) => setManual({ ...manual, email: e.target.value })} className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
            <input placeholder="Phone / WhatsApp" value={manual.phone} onChange={(e) => setManual({ ...manual, phone: e.target.value })} className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
            <input placeholder="Location" value={manual.location} onChange={(e) => setManual({ ...manual, location: e.target.value })} className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
            <input placeholder="Industry" value={manual.industry} onChange={(e) => setManual({ ...manual, industry: e.target.value })} className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
            <input placeholder="Decision Maker Name" value={manual.decision_maker_name} onChange={(e) => setManual({ ...manual, decision_maker_name: e.target.value })} className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
            <input placeholder="Decision Maker Role" value={manual.decision_maker_role} onChange={(e) => setManual({ ...manual, decision_maker_role: e.target.value })} className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" className="rounded-xl bg-[#059669] px-4 py-2 text-sm font-medium text-white cursor-pointer">
              Save &amp; Score Lead
            </button>
            {manualMsg && <span className="text-sm text-[#059669]">{manualMsg}</span>}
          </div>
        </form>
      )}

      {/* Discovery Filter Form */}
      <form onSubmit={handleDiscover} className="plaque-card p-6 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-[#808080]">Industry</label>
            <input
              value={form.industry}
              onChange={(e) => setForm({ ...form, industry: e.target.value })}
              placeholder="e.g., SaaS, Dental, Real Estate"
              className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#808080]">Business Category</label>
            <input
              value={form.business_category}
              onChange={(e) => setForm({ ...form, business_category: e.target.value })}
              placeholder="e.g., Digital Marketing Agency"
              className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#808080]">Location</label>
            <input
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="e.g., Bengaluru, New York, London"
              className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#808080]">Company Size</label>
            <select
              value={form.company_size}
              onChange={(e) => setForm({ ...form, company_size: e.target.value })}
              className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm"
            >
              <option value="">Any size</option>
              <option value="1-10">1–10 employees</option>
              <option value="11-50">11–50 employees</option>
              <option value="51-200">51–200 employees</option>
              <option value="200+">200+ employees</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#808080]">Keywords</label>
            <input
              value={form.keywords}
              onChange={(e) => setForm({ ...form, keywords: e.target.value })}
              placeholder="e.g., B2B, software, clinic"
              className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#808080]">Specific Website Lookup</label>
            <input
              value={form.website}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
              placeholder="e.g., company.com"
              className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#808080]">Target Decision Maker</label>
            <input
              value={form.decision_maker_role}
              onChange={(e) => setForm({ ...form, decision_maker_role: e.target.value })}
              placeholder="e.g., Founder, VP Sales, CTO"
              className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#808080]">Discovery Data Source</label>
            <select
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
              className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm"
            >
              <option value="google_places">Google Places API (Requires Key)</option>
              <option value="openstreetmap">OpenStreetMap (Free Public Directory)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-black/[0.06]">
          <label className="inline-flex items-center gap-2 text-xs text-[#0b0b0b]/80 cursor-pointer">
            <input
              type="checkbox"
              checked={form.enrich_websites}
              onChange={(e) => setForm({ ...form, enrich_websites: e.target.checked })}
              className="rounded accent-[#059669]"
            />
            Automatically scrape discovered websites for public email addresses
          </label>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center gap-2 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#047857] disabled:opacity-50 cursor-pointer"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Discover Real Businesses
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {result && (
        <div className="plaque-card p-6 space-y-4">
          <div className={`flex items-start gap-3 rounded-xl p-4 text-sm ${result.configured ? 'bg-[#059669]/10 text-[#047857]' : 'bg-amber-50 border border-amber-200 text-amber-800'}`}>
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                {result.configured
                  ? `Saved ${result.saved_count} new leads (${result.skipped_duplicates} duplicates skipped)`
                  : 'API Key Required for Google Places Discovery'}
              </div>
              <p className="mt-0.5 text-xs opacity-90">{result.message}</p>
            </div>
          </div>

          {(result.leads || []).length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-black/[0.08] text-xs uppercase text-[#808080]">
                    <th className="py-2.5 pr-4">Business</th>
                    <th className="py-2.5 pr-4">Website / Email</th>
                    <th className="py-2.5 pr-4">Phone</th>
                    <th className="py-2.5 pr-4">Location</th>
                    <th className="py-2.5 text-right">AI Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05]">
                  {result.leads.map((l: any) => (
                    <tr key={l.id}>
                      <td className="py-3 pr-4 font-medium">{l.business_name}</td>
                      <td className="py-3 pr-4 text-xs">
                        <div>{l.website || '—'}</div>
                        <div className="font-mono text-[#059669]">{l.email || 'No public email'}</div>
                      </td>
                      <td className="py-3 pr-4 text-xs font-mono">{l.phone || '—'}</td>
                      <td className="py-3 pr-4 text-xs text-[#808080] max-w-[220px] truncate">{l.location || '—'}</td>
                      <td className="py-3 text-right">
                        <span className="rounded-full bg-[#059669]/12 px-2.5 py-1 font-mono text-xs font-semibold text-[#059669]">
                          {l.score}/100
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4">
                <Link to="/dashboard/leads" className="text-sm font-medium text-[#059669] hover:underline">
                  Open all leads in CRM →
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
