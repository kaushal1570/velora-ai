import React, { useEffect, useState } from 'react';
import {
  Bot,
  Calendar,
  Loader2,
  Mail,
  MessageCircle,
  Play,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

export function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [activeCampaign, setActiveCampaign] = useState<any>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    channel: 'email',
    subject_template: '',
    body_template: '',
    whatsapp_template: '',
    daily_limit: 50,
  });
  const [selectedLeadIds, setSelectedLeadIds] = useState<number[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [statusBanner, setStatusBanner] = useState('');

  const loadAll = async () => {
    const [c, l] = await Promise.all([
      apiRequest<any[]>('/api/campaigns'),
      apiRequest<any[]>('/api/leads'),
    ]);
    setCampaigns(c);
    setLeads(l);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openCampaign = async (id: number) => {
    const detail = await apiRequest(`/api/campaigns/${id}`);
    setActiveCampaign(detail);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await apiRequest('/api/campaigns', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    setCreateOpen(false);
    setForm({ name: '', channel: 'email', subject_template: '', body_template: '', whatsapp_template: '', daily_limit: 50 });
    await loadAll();
    openCampaign(created.id);
  };

  const handleAddLeads = async () => {
    if (!activeCampaign || selectedLeadIds.length === 0) return;
    setStatusBanner('Generating AI personalization and attaching leads…');
    const res = await apiRequest(`/api/campaigns/${activeCampaign.id}/add-leads`, {
      method: 'POST',
      body: JSON.stringify({ lead_ids: selectedLeadIds, auto_personalize: true }),
    });
    setSelectedLeadIds([]);
    setStatusBanner(`Attached ${res.added} leads with AI personalized copy.`);
    openCampaign(activeCampaign.id);
    loadAll();
  };

  const handleLaunch = async () => {
    if (!activeCampaign) return;
    const res = await apiRequest(`/api/campaigns/${activeCampaign.id}/launch`, { method: 'POST' });
    setStatusBanner(
      res.launched
        ? `Campaign launched! Sent: ${res.sent}, Failed: ${res.failed}`
        : res.message || 'Configure email/WhatsApp API keys in .env to launch live sends.'
    );
    openCampaign(activeCampaign.id);
    loadAll();
  };

  const handleRecordReply = async (clId: number) => {
    const text = replyDrafts[clId];
    if (!text?.trim() || !activeCampaign) return;
    const res = await apiRequest(`/api/campaigns/${activeCampaign.id}/leads/${clId}/record-reply`, {
      method: 'POST',
      body: JSON.stringify({ reply_text: text }),
    });
    setStatusBanner(`Reply detected (${res.intent}). AI reply suggestion generated!`);
    setReplyDrafts((prev) => ({ ...prev, [clId]: '' }));
    openCampaign(activeCampaign.id);
    loadAll();
  };

  const handleBookMeeting = async (clId: number) => {
    if (!activeCampaign) return;
    const nextDay = new Date(Date.now() + 86400000 * 2).toISOString();
    await apiRequest(`/api/campaigns/${activeCampaign.id}/leads/${clId}/book-meeting`, {
      method: 'POST',
      body: JSON.stringify({ meeting_time: nextDay }),
    });
    setStatusBanner('Meeting booked and synced to campaign analytics & CRM!');
    openCampaign(activeCampaign.id);
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Sales Automation Campaigns</h1>
          <p className="mt-1 text-sm text-[#808080]">
            Run Email, WhatsApp, or Multi-channel campaigns with AI personalization, reply detection, and meeting booking.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#161616] px-4 py-2 text-sm font-medium text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" /> New Campaign
        </button>
      </div>

      {statusBanner && (
        <div className="rounded-xl border border-[#059669]/25 bg-[#059669]/10 px-4 py-3 text-sm text-[#047857]">
          {statusBanner}
        </div>
      )}

      {createOpen && (
        <form onSubmit={handleCreate} className="plaque-card p-6 space-y-4">
          <h2 className="text-base font-semibold">Create Outreach Campaign</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <input required placeholder="Campaign Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
            <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm">
              <option value="email">Email Sequence</option>
              <option value="whatsapp">WhatsApp Cloud API</option>
              <option value="multi">Multi-Channel (Email + WA)</option>
            </select>
            <input type="number" min={1} max={500} value={form.daily_limit} onChange={(e) => setForm({ ...form, daily_limit: Number(e.target.value) })} placeholder="Daily limit" className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
          </div>
          <input placeholder="Default Subject Template (leave blank for AI per-lead subject)" value={form.subject_template} onChange={(e) => setForm({ ...form, subject_template: e.target.value })} className="w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
          <textarea rows={2} placeholder="Default Email / WhatsApp Body (leave blank for automatic AI personalization per lead)" value={form.body_template} onChange={(e) => setForm({ ...form, body_template: e.target.value })} className="w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
          <button type="submit" className="rounded-xl bg-[#059669] px-5 py-2 text-sm font-medium text-white cursor-pointer">
            Create Campaign
          </button>
        </form>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Campaign List */}
        <div className="lg:col-span-4 space-y-3">
          {campaigns.length === 0 ? (
            <div className="plaque-card p-6 text-sm text-[#808080]">No campaigns yet. Click &ldquo;New Campaign&rdquo; to start.</div>
          ) : (
            campaigns.map((c) => (
              <div
                key={c.id}
                onClick={() => openCampaign(c.id)}
                className={`plaque-card p-4 cursor-pointer transition ${activeCampaign?.id === c.id ? 'ring-2 ring-[#059669]' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{c.name}</span>
                  <span className="rounded-full bg-[#059669]/12 px-2 py-0.5 text-[11px] font-medium text-[#047857] capitalize">
                    {c.status}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="chip-tile p-2">
                    <div className="font-semibold">{c.sent_count}</div>
                    <div className="text-[10px] text-[#808080]">Sent</div>
                  </div>
                  <div className="chip-tile p-2">
                    <div className="font-semibold text-[#059669]">{c.replied_count}</div>
                    <div className="text-[10px] text-[#808080]">Replies</div>
                  </div>
                  <div className="chip-tile p-2">
                    <div className="font-semibold">{c.meetings_booked}</div>
                    <div className="text-[10px] text-[#808080]">Meetings</div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Campaign Detail Workspace */}
        <div className="lg:col-span-8">
          {!activeCampaign ? (
            <div className="plaque-card p-10 text-center text-sm text-[#808080]">
              Select a campaign on the left to attach CRM leads, launch outreach, handle replies, and book meetings.
            </div>
          ) : (
            <div className="plaque-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] pb-4">
                <div>
                  <h2 className="text-lg font-semibold">{activeCampaign.name}</h2>
                  <div className="text-xs text-[#808080] uppercase font-mono">
                    Channel: {activeCampaign.channel} • Daily limit: {activeCampaign.daily_limit}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleLaunch}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-medium text-white hover:bg-[#047857] cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" /> Launch Batch
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/campaigns/${activeCampaign.id}`, { method: 'DELETE' });
                      setActiveCampaign(null);
                      loadAll();
                    }}
                    className="rounded-xl border border-red-200 px-3 py-2 text-xs text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Attach Leads */}
              <div className="chip-tile p-4 space-y-2.5">
                <div className="text-xs font-semibold">Attach CRM Leads (auto-generates personalized copy)</div>
                <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                  {leads.map((l) => (
                    <label key={l.id} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs border border-black/[0.06] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedLeadIds.includes(l.id)}
                        onChange={() =>
                          setSelectedLeadIds((p) => (p.includes(l.id) ? p.filter((x) => x !== l.id) : [...p, l.id]))
                        }
                      />
                      {l.business_name}
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={selectedLeadIds.length === 0}
                  onClick={handleAddLeads}
                  className="rounded-lg bg-[#161616] px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
                >
                  Add {selectedLeadIds.length} Lead(s) &amp; Personalize
                </button>
              </div>

              {/* Campaign Leads & Reply Handling */}
              <div className="space-y-3">
                <div className="text-sm font-semibold">Enrolled Leads ({(activeCampaign.leads || []).length})</div>
                {(activeCampaign.leads || []).map((cl: any) => (
                  <div key={cl.campaign_lead_id} className="rounded-xl border border-black/[0.08] bg-white p-4 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-sm">{cl.business_name}</span>
                        <span className="ml-2 font-mono text-[#808080]">{cl.email || cl.phone}</span>
                      </div>
                      <span className="rounded-full bg-[#059669]/12 px-2.5 py-0.5 font-medium text-[#047857] capitalize">
                        {cl.status}
                      </span>
                    </div>
                    {cl.personalized_subject && (
                      <div className="text-[#808080]">Subject: <span className="text-[#0b0b0b]">{cl.personalized_subject}</span></div>
                    )}
                    {cl.personalized_email && (
                      <pre className="rounded-lg bg-[#f8f8f8] p-2.5 whitespace-pre-wrap font-sans text-xs text-[#0b0b0b]/85">
                        {cl.personalized_email}
                      </pre>
                    )}

                    {/* Reply Detection & AI Suggestion */}
                    {cl.reply_text && (
                      <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 space-y-1.5">
                        <div className="font-semibold text-emerald-900">Prospect Reply:</div>
                        <div>&ldquo;{cl.reply_text}&rdquo;</div>
                        <div className="font-semibold text-emerald-900 pt-1">AI Suggested Reply:</div>
                        <div>{cl.ai_reply_suggestion}</div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <input
                        value={replyDrafts[cl.campaign_lead_id] || ''}
                        onChange={(e) => setReplyDrafts({ ...replyDrafts, [cl.campaign_lead_id]: e.target.value })}
                        placeholder="Log prospect reply to get AI reply suggestion..."
                        className="flex-1 min-w-[200px] rounded-lg border border-black/10 bg-[#f8f8f8] px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleRecordReply(cl.campaign_lead_id)}
                        className="rounded-lg bg-[#161616] px-3 py-1.5 text-xs text-white cursor-pointer"
                      >
                        Log Reply + AI Suggest
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBookMeeting(cl.campaign_lead_id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#059669] px-3 py-1.5 text-xs text-white cursor-pointer"
                      >
                        <Calendar className="h-3.5 w-3.5" /> Book Meeting
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function DirectOutreachPage({ channel }: { channel: 'email' | 'whatsapp' }) {
  const { refreshUser } = useAuth();
  const [leads, setLeads] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [leadId, setLeadId] = useState<number | ''>('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [notice, setNotice] = useState('');

  const loadData = async () => {
    const [l, m] = await Promise.all([
      apiRequest<any[]>('/api/leads'),
      apiRequest<any[]>(`/api/outreach/messages?channel=${channel}`),
    ]);
    setLeads(l);
    setMessages(m);
  };

  useEffect(() => {
    loadData();
  }, [channel]);

  const handleAiDraft = async () => {
    if (!leadId) return;
    setDrafting(true);
    try {
      const res = await apiRequest(`/api/ai/personalize/${leadId}`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (channel === 'email') {
        setSubject(res.subject_line || '');
        setBody(res.cold_email || '');
      } else {
        setBody(res.whatsapp_message || '');
      }
      refreshUser();
    } catch (err: any) {
      setNotice(err.message);
    } finally {
      setDrafting(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadId || !body.trim()) return;
    setSending(true);
    setNotice('');
    try {
      const endpoint = channel === 'email' ? '/api/outreach/send-email' : '/api/outreach/send-whatsapp';
      const payload = channel === 'email' ? { lead_id: leadId, subject, body } : { lead_id: leadId, body };
      const res = await apiRequest(endpoint, { method: 'POST', body: JSON.stringify(payload) });
      setNotice(res.success ? `Sent via ${res.provider}!` : res.error || 'Provider not configured.');
      loadData();
      refreshUser();
    } catch (err: any) {
      setNotice(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] flex items-center gap-2">
          {channel === 'email' ? <Mail className="h-6 w-6 text-[#059669]" /> : <MessageCircle className="h-6 w-6 text-[#059669]" />}
          {channel === 'email' ? 'Email Outreach (Resend / SendGrid)' : 'WhatsApp Outreach (Meta Cloud API)'}
        </h1>
        <p className="mt-1 text-sm text-[#808080]">
          Compose AI-personalized 1-to-1 outreach and track real delivery logs.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {notice}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <form onSubmit={handleSend} className="plaque-card p-6 lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-[#808080]">Select Recipient Lead</label>
            <button
              type="button"
              disabled={!leadId || drafting}
              onClick={handleAiDraft}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] disabled:opacity-40 cursor-pointer"
            >
              {drafting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Draft with AI
            </button>
          </div>
          <select
            required
            value={leadId}
            onChange={(e) => setLeadId(e.target.value ? Number(e.target.value) : '')}
            className="w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2.5 text-sm"
          >
            <option value="">— Choose a lead from CRM —</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.business_name} ({channel === 'email' ? l.email || 'no email' : l.phone || 'no phone'})
              </option>
            ))}
          </select>

          {channel === 'email' && (
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Email Subject"
              className="w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2.5 text-sm"
            />
          )}

          <textarea
            required
            rows={7}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={channel === 'email' ? 'Write personalized cold email...' : 'Write WhatsApp message...'}
            className="w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2.5 text-sm"
          />

          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-2 rounded-xl bg-[#161616] px-5 py-2.5 text-sm font-medium text-white hover:bg-black disabled:opacity-50 cursor-pointer"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Send {channel === 'email' ? 'Email' : 'WhatsApp Message'}
          </button>
        </form>

        <div className="plaque-card p-6 lg:col-span-6 space-y-3">
          <h2 className="text-base font-semibold">Recent {channel === 'email' ? 'Email' : 'WhatsApp'} Activity</h2>
          <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
            {messages.length === 0 ? (
              <div className="text-sm text-[#808080] py-8 text-center">No messages sent yet.</div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="chip-tile p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{m.lead_name}</span>
                    <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${m.status === 'sent' ? 'bg-[#059669]/15 text-[#047857]' : 'bg-red-100 text-red-700'}`}>
                      {m.status} ({m.provider})
                    </span>
                  </div>
                  {m.subject && <div className="font-medium">{m.subject}</div>}
                  <div className="text-[#0b0b0b]/80 line-clamp-3">{m.body}</div>
                  {m.error_message && <div className="text-red-600">{m.error_message}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AIAssistantPage() {
  const { refreshUser } = useAuth();
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([
    {
      role: 'assistant',
      content: 'Hi! I am your Velora AI Sales Strategist. Ask me to refine your ICP, write high-converting cold emails, handle objections, or design a WhatsApp follow-up sequence.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    const next = [...messages, { role: 'user', content: input.trim() }];
    setMessages(next);
    setInput('');
    setLoading(true);
    try {
      const res = await apiRequest<{ reply: string }>('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({ messages: next }),
      });
      setMessages([...next, { role: 'assistant', content: res.reply }]);
      refreshUser();
    } catch (err: any) {
      setMessages([...next, { role: 'assistant', content: `Error: ${err.message}` }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-140px)] flex-col plaque-card overflow-hidden">
      <div className="flex items-center gap-2.5 border-b border-black/[0.06] px-6 py-4">
        <Bot className="h-5 w-5 text-[#059669]" />
        <div>
          <h1 className="text-base font-semibold">Velora AI Sales Assistant</h1>
          <p className="text-xs text-[#808080]">Powered by Groq Llama 3.3 70B • Context-aware of your CRM</p>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-6 bg-[#f6f5f3]">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
              m.role === 'user'
                ? 'ml-auto bg-[#161616] text-white'
                : 'bg-white border border-black/[0.06] text-[#0b0b0b]'
            }`}
          >
            {m.content}
          </div>
        ))}
        {loading && (
          <div className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-xs text-[#808080]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking…
          </div>
        )}
      </div>

      <form onSubmit={sendMessage} className="flex gap-2.5 border-t border-black/[0.06] bg-white p-4">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask for a cold email angle, objection response, or ICP strategy..."
          className="flex-1 rounded-xl border border-black/10 bg-[#f8f8f8] px-4 py-2.5 text-sm focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#047857] disabled:opacity-45 cursor-pointer"
        >
          <Send className="h-4 w-4" /> Send
        </button>
      </form>
    </div>
  );
}
