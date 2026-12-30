import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Coins, CreditCard, Plug, Save, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

export function BillingPage() {
  const [plansData, setPlansData] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const [paygCredits, setPaygCredits] = useState(100);
  const [provider, setProvider] = useState<'stripe' | 'razorpay'>('stripe');
  const [checkoutNotice, setCheckoutNotice] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest('/api/billing/plans'),
      apiRequest('/api/billing/summary'),
    ]).then(([p, s]) => {
      setPlansData(p);
      setSummary(s);
    });
  }, []);

  const handleCheckout = async (opts: { plan_slug?: string; payg_credits?: number }) => {
    setCheckoutNotice('');
    try {
      const res = await apiRequest('/api/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({ provider, ...opts }),
      });
      if (res.checkout_url) {
        window.open(res.checkout_url, '_blank');
      } else if (res.order_id) {
        setCheckoutNotice(`Razorpay Order created: ${res.order_id} (INR ₹${(res.amount / 100).toFixed(2)})`);
      } else {
        setCheckoutNotice(res.error || 'Payment gateway keys are not configured in .env yet.');
      }
    } catch (err: any) {
      setCheckoutNotice(err.message);
    }
  };

  const paygRate = plansData?.payg_price_per_credit_usd ?? 0.2;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Credits &amp; Billing</h1>
          <p className="mt-1 text-sm text-[#808080]">Manage subscription plans, pay-as-you-go credits, and payment history.</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-white p-1 border border-black/[0.08]">
          <button
            type="button"
            onClick={() => setProvider('stripe')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${provider === 'stripe' ? 'bg-[#161616] text-white' : 'text-[#808080]'}`}
          >
            Stripe (USD)
          </button>
          <button
            type="button"
            onClick={() => setProvider('razorpay')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${provider === 'razorpay' ? 'bg-[#161616] text-white' : 'text-[#808080]'}`}
          >
            Razorpay (INR)
          </button>
        </div>
      </div>

      {checkoutNotice && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {checkoutNotice}
        </div>
      )}

      {/* Balance + PAYG Top-up */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="plaque-card p-6 lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#808080]">
              <Coins className="h-4 w-4 text-[#059669]" /> Available Credits
            </div>
            <div className="mt-2 tabular-nums text-4xl font-semibold">{summary?.credits_balance ?? 0}</div>
            <div className="mt-1 text-xs font-mono uppercase text-[#059669]">
              Active Plan: {(summary?.plan_tier || 'free_trial').replace('_', ' ')}
            </div>
          </div>
          <div className="mt-5 chip-tile p-3.5 text-xs space-y-1">
            <div className="font-semibold">Credit Usage Schedule</div>
            {plansData?.credit_costs &&
              Object.entries(plansData.credit_costs).map(([k, v]) => (
                <div key={k} className="flex justify-between text-[#808080]">
                  <span>{k.replace('credit_cost_', '').replace(/_/g, ' ')}</span>
                  <span className="font-mono text-[#0b0b0b]">{String(v)} cr</span>
                </div>
              ))}
          </div>
        </div>

        <div className="plaque-card p-6 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Pay-As-You-Go Credit Pack</h2>
              <p className="text-xs text-[#808080]">${paygRate.toFixed(2)} per credit • Never expires</p>
            </div>
            <div className="text-right">
              <div className="tabular-nums text-2xl font-semibold">${(paygCredits * paygRate).toFixed(2)}</div>
              <div className="text-xs font-mono text-[#059669]">{paygCredits} credits</div>
            </div>
          </div>
          <input
            type="range"
            min={50}
            max={2000}
            step={50}
            value={paygCredits}
            onChange={(e) => setPaygCredits(Number(e.target.value))}
            className="velora-slider w-full"
            style={{
              background: `linear-gradient(to right, #059669 0%, #059669 ${((paygCredits - 50) / 1950) * 100}%, rgba(0,0,0,0.08) ${((paygCredits - 50) / 1950) * 100}%, rgba(0,0,0,0.08) 100%)`,
            }}
          />
          <button
            type="button"
            onClick={() => handleCheckout({ payg_credits: paygCredits })}
            className="inline-flex items-center gap-2 rounded-xl bg-[#161616] px-5 py-2.5 text-sm font-medium text-white hover:bg-black cursor-pointer"
          >
            <CreditCard className="h-4 w-4" /> Buy {paygCredits} Credits via {provider === 'stripe' ? 'Stripe' : 'Razorpay'}
          </button>
        </div>
      </div>

      {/* Plans */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(plansData?.plans || []).map((p: any) => (
          <div key={p.slug} className="plaque-card p-5 flex flex-col justify-between">
            <div>
              <div className="font-semibold text-base">{p.name}</div>
              <div className="mt-2 text-2xl font-semibold tabular-nums">
                {provider === 'stripe' ? `$${p.monthly_price_usd}` : `₹${p.monthly_price_inr.toLocaleString()}`}
                <span className="text-xs font-normal text-[#808080]">/mo</span>
              </div>
              <div className="text-xs font-mono text-[#059669] mt-0.5">{p.credits_included} credits/mo</div>
              <ul className="mt-3 space-y-1.5 text-xs text-[#0b0b0b]/80">
                {(p.features || []).map((f: string) => (
                  <li key={f} className="flex items-start gap-1.5">
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#059669]" /> {f}
                  </li>
                ))}
              </ul>
            </div>
            {p.monthly_price_usd > 0 && (
              <button
                type="button"
                onClick={() => handleCheckout({ plan_slug: p.slug })}
                className="mt-5 w-full rounded-xl bg-[#059669] py-2 text-xs font-medium text-white hover:bg-[#047857] cursor-pointer"
              >
                Upgrade to {p.name}
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Transaction History */}
      <div className="plaque-card p-6">
        <h2 className="text-base font-semibold">Credit &amp; Payment History</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-black/[0.08] uppercase text-[#808080]">
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Type</th>
                <th className="py-2 pr-4">Description</th>
                <th className="py-2 pr-4">Provider</th>
                <th className="py-2 text-right">Credits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {(summary?.transactions || []).map((t: any) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-4 text-[#808080]">{new Date(t.created_at).toLocaleString()}</td>
                  <td className="py-2.5 pr-4 capitalize">{t.transaction_type.replace('_', ' ')}</td>
                  <td className="py-2.5 pr-4">{t.description}</td>
                  <td className="py-2.5 pr-4 font-mono">{t.payment_provider}</td>
                  <td className={`py-2.5 text-right font-mono font-semibold ${t.amount >= 0 ? 'text-[#059669]' : 'text-[#0b0b0b]'}`}>
                    {t.amount >= 0 ? `+${t.amount}` : t.amount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function IntegrationsPage() {
  const [providers, setProviders] = useState<any[]>([]);
  const [savedMsg, setSavedMsg] = useState('');

  const load = () => {
    apiRequest<{ providers: any[] }>('/api/integrations/status')
      .then((d) => setProviders(d.providers || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const toggleProvider = async (p: any) => {
    await apiRequest('/api/integrations/save', {
      method: 'POST',
      body: JSON.stringify({
        provider: p.id,
        is_enabled: !p.user_config?.is_enabled,
        config_json: p.user_config?.config_json || {},
      }),
    });
    setSavedMsg(`Updated preference for ${p.name}.`);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] flex items-center gap-2">
          <Plug className="h-6 w-6 text-[#059669]" /> API Integrations
        </h1>
        <p className="mt-1 text-sm text-[#808080]">
          Live environment status for AI, business discovery, enrichment, email, WhatsApp, and payment APIs.
        </p>
      </div>

      {savedMsg && <div className="rounded-xl bg-[#161616] px-4 py-2.5 text-xs text-white">{savedMsg}</div>}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {providers.map((p) => (
          <div key={p.id} className="plaque-card p-5 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#808080]">{p.category}</span>
                  <h3 className="text-base font-semibold">{p.name}</h3>
                </div>
                {p.configured ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#059669]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Connected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    <ShieldAlert className="h-3.5 w-3.5" /> Key Required
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs text-[#808080] leading-relaxed">{p.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(p.env_vars || []).map((v: string) => (
                  <code key={v} className="rounded bg-[#f6f5f3] px-2 py-0.5 font-mono text-[10px] text-[#0b0b0b]">
                    {v}
                  </code>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggleProvider(p)}
              className="w-full rounded-xl border border-black/10 bg-white py-2 text-xs font-medium hover:bg-black/[0.03] cursor-pointer"
            >
              {p.user_config?.is_enabled ? 'Enabled in Workspace' : 'Enable in Workspace'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    company_name: user?.company_name || '',
    website_url: user?.website_url || '',
    calendar_booking_url: user?.calendar_booking_url || '',
  });
  const [pw, setPw] = useState({ current_password: '', new_password: '' });
  const [msg, setMsg] = useState('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/auth/profile', { method: 'PATCH', body: JSON.stringify(form) });
    await refreshUser();
    setMsg('Profile settings saved.');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/change-password', { method: 'POST', body: JSON.stringify(pw) });
      setPw({ current_password: '', new_password: '' });
      setMsg('Password updated successfully.');
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  return (
    <div className="space-y-6 max-w-[760px]">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Workspace Settings</h1>
        <p className="mt-1 text-sm text-[#808080]">Configure your business profile, calendar booking link, and security.</p>
      </div>

      {msg && <div className="rounded-xl bg-[#059669]/12 px-4 py-2.5 text-sm text-[#047857]">{msg}</div>}

      <form onSubmit={handleSaveProfile} className="plaque-card p-6 space-y-4">
        <h2 className="text-base font-semibold">Business Profile</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs text-[#808080]">Full Name</label>
            <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs text-[#808080]">Company Name</label>
            <input value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs text-[#808080]">Website URL</label>
            <input value={form.website_url} onChange={(e) => setForm({ ...form, website_url: e.target.value })} className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs text-[#808080]">Meeting Booking URL (Calendly / Cal.com)</label>
            <input value={form.calendar_booking_url} onChange={(e) => setForm({ ...form, calendar_booking_url: e.target.value })} placeholder="https://cal.com/you/15min" className="mt-1 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
          </div>
        </div>
        <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-[#161616] px-4 py-2 text-sm font-medium text-white cursor-pointer">
          <Save className="h-4 w-4" /> Save Profile
        </button>
      </form>

      <form onSubmit={handleChangePassword} className="plaque-card p-6 space-y-4">
        <h2 className="text-base font-semibold">Change Password</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <input type="password" required placeholder="Current Password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
          <input type="password" required minLength={6} placeholder="New Password (min 6 chars)" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} className="rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm" />
        </div>
        <button type="submit" className="rounded-xl bg-[#059669] px-4 py-2 text-sm font-medium text-white cursor-pointer">
          Update Password
        </button>
      </form>
    </div>
  );
}
