import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest, downloadFile } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

const STATUSES = ['new', 'contacted', 'replied', 'qualified', 'meeting_booked', 'won', 'lost'];

export function CrmLeadsPage() {
  const { refreshUser } = useAuth();
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [minScore, setMinScore] = useState(0);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [duplicatesCount, setDuplicatesCount] = useState(0);

  // Lead detail drawer
  const [activeLead, setActiveLead] = useState<any>(null);
  const [noteInput, setNoteInput] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [personalization, setPersonalization] = useState<any>(null);
  const [busyAction, setBusyAction] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const fetchLeads = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('q', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      if (minScore > 0) qs.set('min_score', String(minScore));
      const [list, dup] = await Promise.all([
        apiRequest<any[]>(`/api/leads?${qs.toString()}`),
        apiRequest<{ total_duplicate_groups: number }>('/api/leads/duplicates'),
      ]);
      setLeads(list);
      setDuplicatesCount(dup.total_duplicate_groups || 0);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, [statusFilter, minScore]);

  const openLeadDetail = async (id: number) => {
    setPersonalization(null);
    const detail = await apiRequest(`/api/leads/${id}`);
    setActiveLead(detail);
    setFollowUpDate(detail.follow_up_at ? detail.follow_up_at.slice(0, 16) : '');
  };

  const handleBulkAction = async (action: string, value = '') => {
    if (selectedIds.length === 0) return;
    await apiRequest('/api/leads/bulk-action', {
      method: 'POST',
      body: JSON.stringify({ lead_ids: selectedIds, action, value }),
    });
    setSelectedIds([]);
    showToast(`Bulk action '${action}' completed.`);
    fetchLeads();
  };

  const handleUpdateLead = async (patch: Record<string, any>) => {
    if (!activeLead) return;
    const updated = await apiRequest(`/api/leads/${activeLead.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setActiveLead({ ...activeLead, ...updated });
    fetchLeads();
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead || !noteInput.trim()) return;
    const note = await apiRequest(`/api/leads/${activeLead.id}/notes`, {
      method: 'POST',
      body: JSON.stringify({ content: noteInput.trim() }),
    });
    setActiveLead({ ...activeLead, notes: [note, ...(activeLead.notes || [])] });
    setNoteInput('');
  };

  const handleAddTag = async () => {
    if (!activeLead || !tagInput.trim()) return;
    const next = Array.from(new Set([...(activeLead.tags || []), tagInput.trim()]));
    await handleUpdateLead({ tags: next });
    setTagInput('');
  };

  const handlePersonalize = async () => {
    if (!activeLead) return;
    setBusyAction('personalize');
    try {
      const res = await apiRequest(`/api/ai/personalize/${activeLead.id}`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setPersonalization(res);
      refreshUser();
    } catch (err: any) {
      showToast(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleEnrich = async () => {
    if (!activeLead) return;
    setBusyAction('enrich');
    try {
      const res = await apiRequest(`/api/leads/${activeLead.id}/enrich`, { method: 'POST' });
      setActiveLead({ ...activeLead, ...res.lead });
      showToast(`Enriched via: ${res.enriched_sources?.join(', ') || 'checked'}`);
      fetchLeads();
    } catch (err: any) {
      showToast(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleVerifyEmail = async () => {
    if (!activeLead) return;
    setBusyAction('verify');
    try {
      const res = await apiRequest(`/api/leads/${activeLead.id}/verify-email`, { method: 'POST' });
      setActiveLead({ ...activeLead, email_verified: res.status });
      showToast(`Email verification: ${res.status} (${res.provider})`);
      fetchLeads();
    } catch (err: any) {
      showToast(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleRescore = async () => {
    if (!activeLead) return;
    setBusyAction('score');
    try {
      const res = await apiRequest(`/api/leads/${activeLead.id}/score`, { method: 'POST' });
      setActiveLead({ ...activeLead, ...res });
      refreshUser();
      fetchLeads();
    } catch (err: any) {
      showToast(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">My Leads (CRM)</h1>
          <p className="mt-1 text-sm text-[#808080]">
            Manage lead profiles, scores, notes, tags, follow-ups, duplicate detection, and CSV/Excel exports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadFile('/api/leads/export/csv', 'velora_leads.csv')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3.5 py-2 text-xs font-medium hover:bg-black/[0.03] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => downloadFile('/api/leads/export/xlsx', 'velora_leads.xlsx')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3.5 py-2 text-xs font-medium hover:bg-black/[0.03] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Excel (.xlsx)
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl bg-[#161616] px-4 py-2.5 text-xs text-white">{toast}</div>
      )}

      {duplicatesCount > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          Duplicate Detector: Found {duplicatesCount} potential duplicate business name group(s). Review and merge/delete below.
        </div>
      )}

      {/* Search & Filters */}
      <div className="plaque-card p-4 flex flex-wrap items-center gap-3">
        <form
          onSubmit={(e) => { e.preventDefault(); fetchLeads(); }}
          className="flex flex-1 min-w-[220px] items-center gap-2 rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2"
        >
          <Search className="h-4 w-4 text-[#808080]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search business, email, website, location..."
            className="w-full bg-transparent text-sm focus:outline-none"
          />
        </form>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s.replace('_', ' ')}</option>
          ))}
        </select>
        <select
          value={minScore}
          onChange={(e) => setMinScore(Number(e.target.value))}
          className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm"
        >
          <option value={0}>Any Score</option>
          <option value={50}>Score 50+</option>
          <option value={75}>Hot Leads (75+)</option>
          <option value={85}>Top Fit (85+)</option>
        </select>
        <button
          type="button"
          onClick={fetchLeads}
          className="rounded-xl bg-[#161616] px-4 py-2 text-sm font-medium text-white cursor-pointer"
        >
          Apply
        </button>
      </div>

      {/* Bulk Actions Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl bg-[#161616] px-4 py-2.5 text-xs text-white">
          <span className="font-semibold">{selectedIds.length} selected</span>
          <button type="button" onClick={() => handleBulkAction('update_status', 'qualified')} className="rounded-lg bg-white/15 px-2.5 py-1 hover:bg-white/25 cursor-pointer">
            Mark Qualified
          </button>
          <button type="button" onClick={() => handleBulkAction('update_status', 'contacted')} className="rounded-lg bg-white/15 px-2.5 py-1 hover:bg-white/25 cursor-pointer">
            Mark Contacted
          </button>
          <button type="button" onClick={() => handleBulkAction('rescore')} className="rounded-lg bg-white/15 px-2.5 py-1 hover:bg-white/25 cursor-pointer">
            Re-score All
          </button>
          <button type="button" onClick={() => handleBulkAction('delete')} className="ml-auto rounded-lg bg-red-600 px-2.5 py-1 hover:bg-red-700 cursor-pointer">
            Delete Selected
          </button>
        </div>
      )}

      {/* Leads Table */}
      <div className="plaque-card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-black/[0.08] text-xs uppercase text-[#808080]">
              <th className="p-4 w-10">
                <input
                  type="checkbox"
                  checked={leads.length > 0 && selectedIds.length === leads.length}
                  onChange={(e) => setSelectedIds(e.target.checked ? leads.map((l) => l.id) : [])}
                />
              </th>
              <th className="py-3.5 pr-4">Business</th>
              <th className="py-3.5 pr-4">Contact</th>
              <th className="py-3.5 pr-4">Status</th>
              <th className="py-3.5 pr-4">Score</th>
              <th className="py-3.5 pr-4">Source</th>
              <th className="py-3.5 pr-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[0.05]">
            {loading ? (
              <tr><td colSpan={7} className="p-8 text-center text-[#808080]">Loading CRM leads…</td></tr>
            ) : leads.length === 0 ? (
              <tr><td colSpan={7} className="p-8 text-center text-[#808080]">No leads found. Use Find Leads or Import CSV to populate your CRM.</td></tr>
            ) : (
              leads.map((l) => (
                <tr key={l.id} className="hover:bg-black/[0.02] transition">
                  <td className="p-4">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(l.id)}
                      onChange={() => toggleSelect(l.id)}
                    />
                  </td>
                  <td className="py-3.5 pr-4">
                    <button
                      type="button"
                      onClick={() => openLeadDetail(l.id)}
                      className="text-left font-semibold hover:text-[#059669] cursor-pointer"
                    >
                      {l.business_name}
                    </button>
                    <div className="text-xs text-[#808080]">{l.location || l.industry || '—'}</div>
                  </td>
                  <td className="py-3.5 pr-4 text-xs">
                    <div className="font-mono text-[#0b0b0b]">{l.email || 'No email'}</div>
                    <div className="text-[#808080]">{l.phone || l.website || '—'}</div>
                  </td>
                  <td className="py-3.5 pr-4">
                    <span className="rounded-full bg-black/[0.05] px-2.5 py-1 text-xs font-medium capitalize">
                      {l.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-3.5 pr-4">
                    <span
                      className={`rounded-full px-2.5 py-1 font-mono text-xs font-semibold ${
                        l.score >= 75
                          ? 'bg-[#059669]/15 text-[#047857]'
                          : l.score >= 50
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-black/[0.06] text-[#808080]'
                      }`}
                    >
                      {l.score}/100
                    </span>
                  </td>
                  <td className="py-3.5 pr-4 text-xs font-mono text-[#808080]">{l.source}</td>
                  <td className="py-3.5 pr-4 text-right">
                    <button
                      type="button"
                      onClick={() => openLeadDetail(l.id)}
                      className="rounded-lg border border-black/10 bg-white px-3 py-1.5 text-xs font-medium hover:bg-black/[0.04] cursor-pointer"
                    >
                      Open Profile
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* SLIDE-OVER LEAD PROFILE DRAWER */}
      {activeLead && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-xs">
          <div className="h-full w-full max-w-[600px] overflow-y-auto bg-[#f6f5f3] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">{activeLead.business_name}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#808080]">
                  {activeLead.website && (
                    <a href={activeLead.website.startsWith('http') ? activeLead.website : `https://${activeLead.website}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#059669] hover:underline">
                      {activeLead.website} <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <span>{activeLead.location}</span>
                </div>
              </div>
              <button type="button" onClick={() => setActiveLead(null)} className="rounded-lg p-1.5 hover:bg-black/[0.06] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Score & Quick Actions */}
            <div className="plaque-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-[#808080]">AI Lead Score</div>
                  <div className="text-2xl font-semibold text-[#059669] tabular-nums">{activeLead.score}/100</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={handleRescore} disabled={!!busyAction} className="rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-black/[0.03] cursor-pointer">
                    <RefreshCw className="inline h-3.5 w-3.5 mr-1" /> Re-score
                  </button>
                  <button type="button" onClick={handleEnrich} disabled={!!busyAction} className="rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-black/[0.03] cursor-pointer">
                    Enrich Domain
                  </button>
                  {activeLead.email && (
                    <button type="button" onClick={handleVerifyEmail} disabled={!!busyAction} className="rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-black/[0.03] cursor-pointer">
                      <CheckCircle2 className="inline h-3.5 w-3.5 mr-1 text-[#059669]" /> Verify Email
                    </button>
                  )}
                </div>
              </div>
              <ul className="space-y-1 text-xs text-[#0b0b0b]/80">
                {(activeLead.score_reasons || []).map((r: string, i: number) => (
                  <li key={i}>• {r}</li>
                ))}
              </ul>
            </div>

            {/* Contact & Status Controls */}
            <div className="plaque-card p-4 grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <div className="text-[#808080]">Email ({activeLead.email_verified})</div>
                <div className="mt-0.5 font-mono font-medium flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#059669]" /> {activeLead.email || '—'}
                </div>
              </div>
              <div>
                <div className="text-[#808080]">Phone / WhatsApp</div>
                <div className="mt-0.5 font-mono font-medium flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#059669]" /> {activeLead.phone || '—'}
                </div>
              </div>
              <div>
                <label className="block text-[#808080]">Lead Status</label>
                <select
                  value={activeLead.status}
                  onChange={(e) => handleUpdateLead({ status: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-black/10 bg-[#f8f8f8] px-2.5 py-1.5 text-xs"
                >
                  {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[#808080]">Follow-up Reminder</label>
                <input
                  type="datetime-local"
                  value={followUpDate}
                  onChange={(e) => {
                    setFollowUpDate(e.target.value);
                    if (e.target.value) handleUpdateLead({ follow_up_at: new Date(e.target.value).toISOString() });
                  }}
                  className="mt-1 w-full rounded-lg border border-black/10 bg-[#f8f8f8] px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            {/* AI Personalization Suite */}
            <div className="plaque-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold">AI Outreach Personalization</div>
                <button
                  type="button"
                  onClick={handlePersonalize}
                  disabled={busyAction === 'personalize'}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#047857] cursor-pointer"
                >
                  {busyAction === 'personalize' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  Generate All Copy (1 credit)
                </button>
              </div>
              {personalization && (
                <div className="space-y-3 text-xs">
                  {[
                    ['Subject Line', personalization.subject_line],
                    ['Cold Email', personalization.cold_email],
                    ['WhatsApp Message', personalization.whatsapp_message],
                    ['Follow-Up Email', personalization.follow_up_email],
                    ['30s Calling Script', personalization.calling_script],
                  ].map(([label, content]) => (
                    <div key={label} className="chip-tile p-3">
                      <div className="flex items-center justify-between font-semibold text-[#808080] uppercase text-[10px]">
                        <span>{label}</span>
                        <button
                          type="button"
                          onClick={() => { navigator.clipboard.writeText(content || ''); showToast(`Copied ${label}`); }}
                          className="inline-flex items-center gap-1 text-[#059669] cursor-pointer"
                        >
                          <Copy className="h-3 w-3" /> Copy
                        </button>
                      </div>
                      <pre className="mt-1.5 whitespace-pre-wrap font-sans text-xs text-[#0b0b0b]">{content}</pre>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Tags & Notes */}
            <div className="plaque-card p-4 space-y-3">
              <div className="text-sm font-semibold">Tags &amp; Notes</div>
              <div className="flex flex-wrap gap-1.5">
                {(activeLead.tags || []).map((t: string) => (
                  <span key={t} className="inline-flex items-center gap-1 rounded-full bg-[#059669]/12 px-2.5 py-0.5 text-xs text-[#047857]">
                    <Tag className="h-3 w-3" /> {t}
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  placeholder="Add tag (e.g., VIP, Q1)"
                  className="flex-1 rounded-lg border border-black/10 bg-[#f8f8f8] px-3 py-1.5 text-xs"
                />
                <button type="button" onClick={handleAddTag} className="rounded-lg bg-[#161616] px-3 py-1.5 text-xs text-white cursor-pointer">
                  Add Tag
                </button>
              </div>

              <form onSubmit={handleAddNote} className="flex gap-2 pt-2 border-t border-black/[0.06]">
                <input
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Write a CRM note..."
                  className="flex-1 rounded-lg border border-black/10 bg-[#f8f8f8] px-3 py-1.5 text-xs"
                />
                <button type="submit" className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs text-white cursor-pointer">
                  Save Note
                </button>
              </form>
              <div className="space-y-2">
                {(activeLead.notes || []).map((n: any) => (
                  <div key={n.id} className="chip-tile p-2.5 text-xs">
                    <div>{n.content}</div>
                    <div className="mt-1 text-[10px] text-[#808080]">{new Date(n.created_at).toLocaleString()}</div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/api/leads/${activeLead.id}`, { method: 'DELETE' });
                  setActiveLead(null);
                  fetchLeads();
                }}
                className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline cursor-pointer pt-2"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete lead permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
