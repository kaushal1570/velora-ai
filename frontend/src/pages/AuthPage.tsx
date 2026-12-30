import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Gift, Loader2 } from 'lucide-react';
import { VeloraLogo } from '../components/BrandVisuals';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const [params] = useSearchParams();
  const initialMode = params.get('mode') === 'register' ? 'register' : 'login';
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState(params.get('website') || '');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const u = await login(email, password);
        navigate(u.role === 'admin' ? '/admin' : '/dashboard');
      } else {
        await register({
          email,
          password,
          full_name: fullName,
          company_name: companyName,
          website_url: websiteUrl,
        });
        navigate('/dashboard');
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f6f5f3] px-4 py-12">
      <Link to="/" className="mb-8">
        <VeloraLogo size={28} />
      </Link>

      <div className="plaque-card w-full max-w-[440px] p-7 sm:p-8">
        <div className="flex rounded-xl bg-black/[0.04] p-1">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); }}
            className={`flex-1 rounded-lg py-2 text-sm font-medium transition cursor-pointer ${
              mode === 'login' ? 'bg-white text-[#0b0b0b] shadow-xs' : 'text-[#808080]'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            className={`flex-1 rounded-lg py-2 text-sm font-medium transition cursor-pointer ${
              mode === 'register' ? 'bg-white text-[#0b0b0b] shadow-xs' : 'text-[#808080]'
            }`}
          >
            Create account
          </button>
        </div>

        {mode === 'register' && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#059669]/10 px-3.5 py-2.5 text-xs font-medium text-[#047857]">
            <Gift className="h-4 w-4 shrink-0" />
            Includes 30 free trial credits immediately upon signup
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-[#0b0b0b]/80">Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Sharma"
                  className="mt-1.5 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2.5 text-sm focus:border-[#161616] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0b0b0b]/80">Company</label>
                  <input
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Acme Labs"
                    className="mt-1.5 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2.5 text-sm focus:border-[#161616] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0b0b0b]/80">Website URL</label>
                  <input
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="acme.com"
                    className="mt-1.5 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2.5 text-sm focus:border-[#161616] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[#0b0b0b]/80">Work Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="mt-1.5 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2.5 text-sm focus:border-[#161616] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#0b0b0b]/80">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3.5 py-2.5 text-sm focus:border-[#161616] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#161616] py-3 text-sm font-medium text-white hover:bg-black disabled:opacity-50 transition cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                {mode === 'login' ? 'Sign in to Workspace' : 'Create Free Account'}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-5 rounded-xl bg-black/[0.03] p-3 text-xs text-[#808080]">
          Default Admin Demo Login: <span className="font-mono text-[#0b0b0b]">admin@velora.ai</span> /{' '}
          <span className="font-mono text-[#0b0b0b]">Admin@Velora2026!</span>
        </div>
      </div>
    </div>
  );
}
