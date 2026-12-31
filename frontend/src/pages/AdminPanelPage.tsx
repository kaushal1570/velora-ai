import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Coins,
  DollarSign,
  ExternalLink,
  KeyRound,
  Rocket,
  Save,
  Settings,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { VeloraLogo } from '../components/BrandVisuals';
import { apiRequest } from '../lib/api';

type AdminTab = 'overview' | 'api_keys' | 'users' | 'plans' | 'api_usage' | 'campaigns' | 'settings';

export default function AdminPanelPage() {
  const [tab, setTab] = useState<AdminTab>('api_keys');
  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [apiLogs, setApiLogs] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [revenue, setRevenue] = useState<any>(null);
  const [settingsList, setSettingsList] = useState<any[]>([]);
  const [settingsEdits, setSettingsEdits] = useState<Record<string, string>>({});
  const [apiKeysList, setApiKeysList] = useState<any[]>([]);
  const [apiKeyDrafts, setApiKeyDrafts] = useState<Record<string, string>>({});
  const [toast, setToast] = useState('');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadAll = async () => {
    const [ov, u, p, logs, camp, rev, sett, keysRes] = await Promise.all([
      apiRequest('/api/admin/overview'),
      apiRequest<any[]>('/api/admin/users'),
      apiRequest<any[]>('/api/admin/plans'),
      apiRequest<any[]>('/api/admin/api-usage'),
      apiRequest<any[]>('/api/admin/campaigns'),
      apiRequest('/api/admin/revenue'),
      apiRequest<any[]>('/api/admin/settings'),
      apiRequest<{ keys: any[] }>('/api/admin/api-keys'),
    ]);
    setOverview(ov);
    setUsers(u);
    setPlans(p);
    setApiLogs(logs);
    setCampaigns(camp);
    setRevenue(rev);
    setSettingsList(sett);
    setApiKeysList(keysRes.keys || []);
    const map: Record<string, string> = {};
    sett.forEach((s: any) => { map[s.key] = s.value; });
    setSettingsEdits(map);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const handleSaveApiKeys = async (e: React.FormEvent) => {
    e.preventDefault();
    const toSend: Record<string, string> = {};
    Object.entries(apiKeyDrafts).forEach(([k, v]) => {
      if (v && v.trim()) toSend[k] = v.trim();
    });
    if (Object.keys(toSend).length === 0) {
      notify('Enter at least one API key before saving.');
      return;
    }
    const res = await apiRequest('/api/admin/api-keys', {
      method: 'PUT',
      body: JSON.stringify({ keys: toSend }),
    });
    setApiKeyDrafts({});
    notify(res.message || 'API keys saved and activated!');
    loadAll();
  };

  const handleClearApiKey = async (keyName: string) => {
    await apiRequest('/api/admin/api-keys', {
      method: 'PUT',
      body: JSON.stringify({ keys: { [keyName]: '__CLEAR__' } }),
    });
    notify(`Cleared ${keyName}`);
    loadAll();
  };

  const handleAdjustCredits = async (userId: number, delta: number) => {
    await apiRequest(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        credit_adjustment: delta,
        adjustment_reason: delta > 0 ? 'Admin bonus credits' : 'Admin credit deduction',
      }),
    });
    notify(`Adjusted credits by ${delta > 0 ? `+${delta}` : delta}`);
    loadAll();
  };

  const handleChangePlan = async (userId: number, planTier: string) => {
    await apiRequest(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ plan_tier: planTier }),
    });
    notify('Updated user subscription tier');
    loadAll();
  };

  const handleToggleActive = async (u: any) => {
    await apiRequest(`/api/admin/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: !u.is_active }),
    });
    notify(`User ${u.is_active ? 'suspended' : 'reactivated'}`);
    loadAll();
  };

  const handleUpdatePlan = async (plan: any) => {
    await apiRequest(`/api/admin/plans/${plan.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        monthly_price_usd: Number(plan.monthly_price_usd),
        monthly_price_inr: Number(plan.monthly_price_inr),
        credits_included: Number(plan.credits_included),
        is_active: plan.is_active,
      }),
    });
    notify(`Saved pricing for ${plan.name}`);
    loadAll();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings: settingsEdits }),
    });
    notify('System settings & credit costs updated');
    loadAll();
  };

  return (
    <div className="min-h-screen bg-[#f6f5f3] text-[#0b0b0b]">
      <header className="sticky top-0 z-30 border-b border-black/[0.08] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-4">
            <VeloraLogo size={22} />
            <span className="inline-flex items-center gap-1 rounded-full bg-[#059669]/12 px-2.5 py-0.5 text-xs font-semibold text-[#047857]">
              <Shield className="h-3.5 w-3.5" /> Admin Panel
            </span>
          </div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3.5 py-2 text-xs font-medium hover:bg-black/[0.03]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to User Dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1320px] px-5 py-7 sm:px-8 space-y-6">
        {toast && <div className="rounded-xl bg-[#161616] px-4 py-2.5 text-xs text-white">{toast}</div>}

        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'api_keys', label: 'API Keys (Live)', icon: KeyRound },
            { id: 'overview', label: 'Revenue & Overview', icon: DollarSign },
            { id: 'users', label: 'Users, Plans & Credits', icon: Users },
            { id: 'plans', label: 'Configure Pricing', icon: Coins },
            { id: 'api_usage', label: 'API Usage Monitor', icon: Activity },
            { id: 'campaigns', label: 'All Campaigns', icon: Rocket },
            { id: 'settings', label: 'System Settings', icon: Settings },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as AdminTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium transition cursor-pointer ${
                tab === t.id ? 'bg-[#161616] text-white' : 'bg-white border border-black/[0.08] text-[#0b0b0b]/80 hover:bg-black/[0.03]'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>

        {/* API KEYS LIVE MANAGER */}
        {tab === 'api_keys' && (
          <form onSubmit={handleSaveApiKeys} className="space-y-5">
            <div className="plaque-card p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold">Manage API Keys Directly (No Cloud Console Needed)</h2>
                <p className="text-xs text-[#808080] mt-0.5">
                  Paste your keys below and click Save — Groq AI, Google Places, Resend, WhatsApp, and Stripe/Razorpay activate immediately.
                </p>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#047857] cursor-pointer"
              >
                <Save className="h-4 w-4" /> Save &amp; Activate Keys
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {apiKeysList.map((item) => (
                <div key={item.key} className="plaque-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] uppercase text-[#808080]">{item.category}</span>
                      <div className="text-sm font-semibold">{item.label}</div>
                      <code className="text-[11px] font-mono text-[#808080]">{item.key}</code>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.configured ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#059669]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Active
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          Not Set
                        </span>
                      )}
                      {item.docs_url && (
                        <a
                          href={item.docs_url}
                          target="_blank"
                          rel="noreferrer"
                          title="Get API key"
                          className="rounded-lg p-1 text-[#808080] hover:bg-black/[0.05] hover:text-[#0b0b0b]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  {item.configured && (
                    <div className="flex items-center justify-between rounded-lg bg-[#f6f5f3] px-3 py-1.5 text-xs">
                      <span className="font-mono text-[#0b0b0b]/75">Saved: {item.masked_value}</span>
                      <button
                        type="button"
                        onClick={() => handleClearApiKey(item.key)}
                        className="inline-flex items-center gap-1 text-red-600 hover:underline cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> Clear
                      </button>
                    </div>
                  )}

                  <input
                    type={item.secret ? 'password' : 'text'}
                    autoComplete="off"
                    value={apiKeyDrafts[item.key] || ''}
                    onChange={(e) => setApiKeyDrafts({ ...apiKeyDrafts, [item.key]: e.target.value })}
                    placeholder={item.configured ? 'Paste new key to replace…' : item.placeholder}
                    className="w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2 text-sm focus:border-[#161616] focus:bg-white focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </form>
        )}

        {/* OVERVIEW & REVENUE */}
        {tab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['Total Users', overview.total_users],
                ['Total Revenue (USD)', `$${overview.total_revenue_usd}`],
                ['Total Leads Discovered', overview.total_leads],
                ['Total API Calls', overview.total_api_calls],
                ['Credits Consumed', overview.total_credits_consumed],
                ['Active Campaigns', overview.active_campaigns],
                ['Total Campaigns', overview.total_campaigns],
                ['Active Users', overview.active_users],
              ].map(([label, val]) => (
                <div key={String(label)} className="plaque-card p-5">
                  <div className="text-xs text-[#808080]">{label}</div>
                  <div className="mt-1.5 tabular-nums text-2xl font-semibold">{val}</div>
                </div>
              ))}
            </div>

            <div className="plaque-card p-6">
              <h2 className="text-base font-semibold">Recent Credit &amp; Revenue Ledger</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.08] uppercase text-[#808080]">
                      <th className="py-2 pr-4">User</th>
                      <th className="py-2 pr-4">Type</th>
                      <th className="py-2 pr-4">Description</th>
                      <th className="py-2 pr-4">Credits</th>
                      <th className="py-2 text-right">USD</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05]">
                    {(revenue?.transactions || []).slice(0, 20).map((t: any) => (
                      <tr key={t.id}>
                        <td className="py-2.5 pr-4 font-mono">{t.user_email}</td>
                        <td className="py-2.5 pr-4 capitalize">{t.transaction_type.replace('_', ' ')}</td>
                        <td className="py-2.5 pr-4">{t.description}</td>
                        <td className="py-2.5 pr-4 font-mono">{t.amount > 0 ? `+${t.amount}` : t.amount}</td>
                        <td className="py-2.5 text-right font-mono">${(t.amount_usd || 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* USERS MANAGEMENT */}
        {tab === 'users' && (
          <div className="plaque-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/[0.08] uppercase text-[#808080]">
                  <th className="p-4">User</th>
                  <th className="py-3.5 pr-4">Role</th>
                  <th className="py-3.5 pr-4">Subscription Plan</th>
                  <th className="py-3.5 pr-4">Credits</th>
                  <th className="py-3.5 pr-4">Status</th>
                  <th className="py-3.5 pr-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="p-4">
                      <div className="font-semibold text-sm">{u.full_name}</div>
                      <div className="font-mono text-[#808080]">{u.email}</div>
                    </td>
                    <td className="py-3.5 pr-4 uppercase font-mono">{u.role}</td>
                    <td className="py-3.5 pr-4">
                      <select
                        value={u.plan_tier}
                        onChange={(e) => handleChangePlan(u.id, e.target.value)}
                        className="rounded-lg border border-black/10 bg-[#f8f8f8] px-2 py-1 text-xs"
                      >
                        <option value="free_trial">Free Trial</option>
                        <option value="starter">Starter</option>
                        <option value="growth">Growth</option>
                        <option value="pro">Pro</option>
                      </select>
                    </td>
                    <td className="py-3.5 pr-4 font-mono font-semibold text-sm">{u.credits_balance}</td>
                    <td className="py-3.5 pr-4">
                      <span className={`rounded-full px-2.5 py-0.5 font-medium ${u.is_active ? 'bg-[#059669]/12 text-[#047857]' : 'bg-red-100 text-red-700'}`}>
                        {u.is_active ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 text-right space-x-1.5">
                      <button type="button" onClick={() => handleAdjustCredits(u.id, 100)} className="rounded-lg bg-[#059669] px-2.5 py-1 text-white cursor-pointer">
                        +100 cr
                      </button>
                      <button type="button" onClick={() => handleAdjustCredits(u.id, -50)} className="rounded-lg border border-black/10 bg-white px-2.5 py-1 cursor-pointer">
                        -50 cr
                      </button>
                      <button type="button" onClick={() => handleToggleActive(u)} className="rounded-lg border border-black/10 bg-white px-2.5 py-1 cursor-pointer">
                        {u.is_active ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* PRICING PLANS */}
        {tab === 'plans' && (
          <div className="grid gap-4 md:grid-cols-2">
            {plans.map((p, idx) => (
              <div key={p.id} className="plaque-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold">{p.name} ({p.slug})</h3>
                  <label className="text-xs flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={p.is_active}
                      onChange={(e) => {
                        const copy = [...plans];
                        copy[idx] = { ...p, is_active: e.target.checked };
                        setPlans(copy);
                      }}
                    />
                    Active
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="text-[#808080]">Price (USD)</label>
                    <input
                      type="number"
                      value={p.monthly_price_usd}
                      onChange={(e) => {
                        const copy = [...plans];
                        copy[idx] = { ...p, monthly_price_usd: e.target.value };
                        setPlans(copy);
                      }}
                      className="mt-1 w-full rounded-lg border border-black/10 bg-[#f8f8f8] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="text-[#808080]">Price (INR)</label>
                    <input
                      type="number"
                      value={p.monthly_price_inr}
                      onChange={(e) => {
                        const copy = [...plans];
                        copy[idx] = { ...p, monthly_price_inr: e.target.value };
                        setPlans(copy);
                      }}
                      className="mt-1 w-full rounded-lg border border-black/10 bg-[#f8f8f8] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="text-[#808080]">Credits</label>
                    <input
                      type="number"
                      value={p.credits_included}
                      onChange={(e) => {
                        const copy = [...plans];
                        copy[idx] = { ...p, credits_included: e.target.value };
                        setPlans(copy);
                      }}
                      className="mt-1 w-full rounded-lg border border-black/10 bg-[#f8f8f8] px-2.5 py-1.5"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleUpdatePlan(plans[idx])}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#161616] px-4 py-2 text-xs font-medium text-white cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" /> Save Plan
                </button>
              </div>
            ))}
          </div>
        )}

        {/* API USAGE */}
        {tab === 'api_usage' && (
          <div className="plaque-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/[0.08] uppercase text-[#808080]">
                  <th className="p-4">Timestamp</th>
                  <th className="py-3.5 pr-4">Provider</th>
                  <th className="py-3.5 pr-4">Endpoint</th>
                  <th className="py-3.5 pr-4">Status</th>
                  <th className="py-3.5 pr-4">Latency</th>
                  <th className="py-3.5 pr-4 text-right">Credits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {apiLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="p-4 text-[#808080]">{new Date(l.created_at).toLocaleString()}</td>
                    <td className="py-3.5 pr-4 font-mono">{l.provider}</td>
                    <td className="py-3.5 pr-4 font-mono">{l.endpoint}</td>
                    <td className="py-3.5 pr-4 font-mono">{l.status_code}</td>
                    <td className="py-3.5 pr-4 font-mono">{l.latency_ms}ms</td>
                    <td className="py-3.5 pr-4 text-right font-mono">{l.credits_used}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ALL CAMPAIGNS */}
        {tab === 'campaigns' && (
          <div className="plaque-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/[0.08] uppercase text-[#808080]">
                  <th className="p-4">Campaign</th>
                  <th className="py-3.5 pr-4">Owner</th>
                  <th className="py-3.5 pr-4">Channel</th>
                  <th className="py-3.5 pr-4">Status</th>
                  <th className="py-3.5 pr-4">Sent / Replied / Meetings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {campaigns.map((c) => (
                  <tr key={c.id}>
                    <td className="p-4 font-semibold text-sm">{c.name}</td>
                    <td className="py-3.5 pr-4 font-mono">{c.user_email}</td>
                    <td className="py-3.5 pr-4 uppercase font-mono">{c.channel}</td>
                    <td className="py-3.5 pr-4 capitalize">{c.status}</td>
                    <td className="py-3.5 pr-4 font-mono">
                      {c.sent_count} / {c.replied_count} / {c.meetings_booked}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* SYSTEM SETTINGS */}
        {tab === 'settings' && (
          <form onSubmit={handleSaveSettings} className="plaque-card p-6 space-y-4 max-w-[720px]">
            <h2 className="text-base font-semibold">Configurable Credit Usage &amp; System Settings</h2>
            <div className="space-y-3">
              {settingsList.map((s) => (
                <div key={s.key} className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] pb-3">
                  <div>
                    <div className="font-mono text-xs font-semibold">{s.key}</div>
                    <div className="text-xs text-[#808080]">{s.description}</div>
                  </div>
                  <input
                    value={settingsEdits[s.key] ?? ''}
                    onChange={(e) => setSettingsEdits({ ...settingsEdits, [s.key]: e.target.value })}
                    className="w-32 rounded-lg border border-black/10 bg-[#f8f8f8] px-3 py-1.5 font-mono text-sm text-right"
                  />
                </div>
              ))}
            </div>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-medium text-white cursor-pointer">
              <Save className="h-4 w-4" /> Save System Settings
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
