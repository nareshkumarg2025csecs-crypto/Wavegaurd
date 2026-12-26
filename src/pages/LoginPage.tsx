import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Lock, Mail, Waves } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { dataService } from '../services/dataService';

export const LoginPage: React.FC = () => {
  const { user, signIn, signUp, signInDemo } = useAuth();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = isSignUp ? await signUp(email, password) : await signIn(email, password);
      if (res.error) {
        setError(res.error);
      } else if (isSignUp) {
        setInfo('Account created. If email confirmation is enabled, check your inbox or sign in.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-surface border border-border shadow-soft p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-11 w-11 rounded-xl bg-primary flex items-center justify-center text-white shadow-sm">
            <Waves size={24} strokeWidth={1.8} />
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold text-heading leading-none">
              WaveGuard
            </h1>
            <p className="text-xs text-muted mt-1">Monitor • Protect • Sustain</p>
          </div>
        </div>

        <h2 className="font-heading text-lg font-semibold text-heading">
          {isSignUp ? 'Create operator account' : 'Sign in to dashboard'}
        </h2>
        <p className="text-xs text-body mt-1">
          Access real-time Wave Energy Converter telemetry and protection controls.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-danger/30 bg-danger-light px-3.5 py-2.5 text-xs font-medium text-danger">
            {error}
          </div>
        )}

        {info && (
          <div className="mt-4 rounded-xl border border-success/30 bg-success-light px-3.5 py-2.5 text-xs font-medium text-success">
            {info}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-heading mb-1.5">Email</label>
            <div className="relative">
              <Mail
                size={16}
                strokeWidth={1.8}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="engineer@waveguard.io"
                className="w-full rounded-xl border border-border bg-bg pl-10 pr-3.5 py-2.5 text-sm text-heading placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-heading mb-1.5">Password</label>
            <div className="relative">
              <Lock
                size={16}
                strokeWidth={1.8}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-border bg-bg pl-10 pr-3.5 py-2.5 text-sm text-heading placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Please wait...' : isSignUp ? 'Create Account' : 'Sign In'}
          </button>
        </form>

        {dataService.getMode() === 'mock' && (
          <div className="mt-4 pt-4 border-t border-border">
            <button
              type="button"
              onClick={signInDemo}
              className="w-full rounded-xl border border-border bg-bg py-2.5 text-xs font-semibold text-heading hover:bg-slate-100 transition-colors"
            >
              Continue with Demo Session (Mock Mode)
            </button>
          </div>
        )}

        <p className="mt-5 text-center text-xs text-body">
          {isSignUp ? 'Already have an account?' : 'Need an operator account?'}{' '}
          <button
            type="button"
            onClick={() => {
              setIsSignUp((v) => !v);
              setError(null);
              setInfo(null);
            }}
            className="font-semibold text-primary hover:underline"
          >
            {isSignUp ? 'Sign in' : 'Sign up'}
          </button>
        </p>
      </div>
    </div>
  );
};
