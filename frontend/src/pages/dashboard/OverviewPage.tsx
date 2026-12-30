import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Flame, Mail, Rocket, Sparkles, TrendingUp, Users } from 'lucide-react';
import { apiRequest } from '../../lib/api';

const PIE_COLORS = ['#059669', '#10b981', '#161616', '#808080', '#f59e0b', '#ef4444'];

export function OverviewPage({ mode = 'overview' }: { mode?: 'overview' | 'analytics' }) {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest('/api/analytics/overview')
      .then(setStats)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="py-12 text-sm text-[#808080]">Loading workspace metrics…</div>;
  }

  const kpis = [
    { label: 'Total Leads', value: stats?.total_leads ?? 0, icon: Users, accent: 'text-[#0b0b0b]' },
    { label: 'Hot Leads (75+)', value: stats?.hot_leads ?? 0, icon: Flame, accent: 'text-[#059669]' },
    { label: 'Avg Lead Score', value: `${stats?.avg_lead_score ?? 0}/100`, icon: TrendingUp, accent: 'text-[#0b0b0b]' },
    { label: 'Active Campaigns', value: stats?.active_campaigns ?? 0, icon: Rocket, accent: 'text-[#0b0b0b]' },
    { label: 'Messages Sent', value: stats?.total_sent ?? 0, icon: Mail, accent: 'text-[#0b0b0b]' },
    { label: 'Reply Rate', value: `${stats?.reply_rate_pct ?? 0}%`, icon: Sparkles, accent: 'text-[#059669]' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">
            {mode === 'analytics' ? 'Pipeline & Campaign Analytics' : 'Workspace Overview'}
          </h1>
          <p className="mt-1 text-sm text-[#808080]">
            Real-time metrics synced directly from your PostgreSQL CRM and outreach logs.
          </p>
        </div>
        <div className="flex gap-2.5">
          <Link
            to="/dashboard/ai-research"
            className="rounded-xl border border-black/10 bg-white px-4 py-2 text-sm font-medium hover:bg-black/[0.03]"
          >
            Analyze Website
          </Link>
          <Link
            to="/dashboard/find-leads"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#161616] px-4 py-2 text-sm font-medium text-white hover:bg-black"
          >
            Find Real Leads <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((k) => (
          <div key={k.label} className="plaque-card p-5">
            <div className="flex items-center justify-between text-xs text-[#808080]">
              <span>{k.label}</span>
              <k.icon className="h-4 w-4 text-[#059669]" />
            </div>
            <div className={`mt-2 tabular-nums text-3xl font-semibold tracking-[-0.02em] ${k.accent}`}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="plaque-card p-6 lg:col-span-7">
          <h2 className="text-base font-semibold">Campaign Performance</h2>
          <p className="text-xs text-[#808080] mt-0.5">Sent, replied, and booked meetings per campaign</p>
          <div className="mt-5 h-64">
            {(stats?.campaign_performance || []).length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.campaign_performance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.06)" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="sent" fill="#161616" radius={[6, 6, 0, 0]} name="Sent" />
                  <Bar dataKey="replied" fill="#059669" radius={[6, 6, 0, 0]} name="Replied" />
                  <Bar dataKey="meetings" fill="#10b981" radius={[6, 6, 0, 0]} name="Meetings" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl bg-[#f6f5f3] text-sm text-[#808080]">
                Launch your first campaign to see performance charts.
              </div>
            )}
          </div>
        </div>

        <div className="plaque-card p-6 lg:col-span-5">
          <h2 className="text-base font-semibold">CRM Lead Status Breakdown</h2>
          <p className="text-xs text-[#808080] mt-0.5">Distribution across funnel stages</p>
          <div className="mt-5 h-64">
            {(stats?.status_breakdown || []).length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.status_breakdown}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {stats.status_breakdown.map((_: any, i: number) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl bg-[#f6f5f3] text-sm text-[#808080]">
                No leads in CRM yet. Use Find Leads or import CSV.
              </div>
            )}
          </div>
        </div>
      </div>

      {mode === 'overview' && (
        <div className="plaque-card p-6">
          <h2 className="text-base font-semibold">Quick Workflow Checklist</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { step: '01', title: 'Analyze Your Website', to: '/dashboard/ai-research', desc: 'Extract products, competitors & ICP' },
              { step: '02', title: 'Discover Real Leads', to: '/dashboard/find-leads', desc: 'Google Places, OpenStreetMap or CSV' },
              { step: '03', title: 'Personalize & Launch', to: '/dashboard/campaigns', desc: 'AI cold emails & WhatsApp sequences' },
              { step: '04', title: 'Connect API Keys', to: '/dashboard/integrations', desc: 'Groq, Places, Resend, WhatsApp, Stripe' },
            ].map((item) => (
              <Link key={item.step} to={item.to} className="chip-tile p-4 hover:bg-black/[0.06] transition">
                <div className="font-mono text-xs text-[#059669]">{item.step}</div>
                <div className="mt-1 text-sm font-semibold">{item.title}</div>
                <div className="mt-1 text-xs text-[#808080]">{item.desc}</div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
