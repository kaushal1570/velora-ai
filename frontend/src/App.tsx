import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LandingPage from './pages/LandingPage';
import ExploreCompanyPage from './pages/ExploreCompanyPage';
import AuthPage from './pages/AuthPage';
import DashboardLayout from './components/DashboardLayout';
import { OverviewPage } from './pages/dashboard/OverviewPage';
import { AIResearchPage, FindLeadsPage } from './pages/dashboard/ResearchAndDiscoveryPage';
import { CrmLeadsPage } from './pages/dashboard/CrmLeadsPage';
import {
  AIAssistantPage,
  CampaignsPage,
  DirectOutreachPage,
} from './pages/dashboard/CampaignsOutreachPage';
import {
  BillingPage,
  IntegrationsPage,
  SettingsPage,
} from './pages/dashboard/BillingIntegrationsSettingsPage';
import AdminPanelPage from './pages/AdminPanelPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-[#f6f5f3] text-sm text-[#808080]">Loading workspace…</div>;
  }
  if (!user) return <Navigate to="/auth?mode=login" replace />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-[#f6f5f3] text-sm text-[#808080]">Loading admin panel…</div>;
  }
  if (!user) return <Navigate to="/auth?mode=login" replace />;
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/explore/:domain" element={<ExploreCompanyPage />} />
          <Route path="/auth" element={<AuthPage />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<OverviewPage mode="overview" />} />
            <Route path="find-leads" element={<FindLeadsPage />} />
            <Route path="ai-research" element={<AIResearchPage />} />
            <Route path="leads" element={<CrmLeadsPage />} />
            <Route path="campaigns" element={<CampaignsPage />} />
            <Route path="email-outreach" element={<DirectOutreachPage channel="email" />} />
            <Route path="whatsapp-outreach" element={<DirectOutreachPage channel="whatsapp" />} />
            <Route path="ai-assistant" element={<AIAssistantPage />} />
            <Route path="analytics" element={<OverviewPage mode="analytics" />} />
            <Route path="billing" element={<BillingPage />} />
            <Route path="integrations" element={<IntegrationsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminPanelPage />
              </AdminRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
