import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { dataService } from '../services/dataService';
import type { UserProfile } from '../types/waveguard';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signInDemo: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DEMO_SESSION_KEY = 'waveguard_demo_user';
const MYSQL_TOKEN_KEY = 'waveguard_mysql_token';
const AUTH_API_BASE =
  (import.meta.env.VITE_POSITIONING_API_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:8000';

const DEMO_USER: UserProfile = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'engineer@waveguard.io',
  name: 'Lab Engineer',
  role: 'WEC Operator',
};

function mapSession(session: Session | null): UserProfile | null {
  if (!session?.user) return null;
  const email = session.user.email ?? 'user@waveguard.io';
  const namePart = email.split('@')[0].replace(/[._-]/g, ' ');
  return {
    id: session.user.id,
    email,
    name:
      (session.user.user_metadata?.full_name as string | undefined) ||
      namePart.replace(/\b\w/g, (c) => c.toUpperCase()),
    role: 'Research Engineer',
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function init() {
      // 1. Try restoring MySQL FastAPI bearer session first
      const savedToken = localStorage.getItem(MYSQL_TOKEN_KEY);
      if (savedToken) {
        try {
          const resp = await fetch(`${AUTH_API_BASE}/api/v1/auth/me`, {
            headers: { Authorization: `Bearer ${savedToken}` },
          });
          if (resp.ok) {
            const json = await resp.json();
            if (mounted && json.user) {
              setUser(json.user as UserProfile);
              setLoading(false);
              return;
            }
          } else {
            localStorage.removeItem(MYSQL_TOKEN_KEY);
          }
        } catch {
          // Backend unreachable; fall through to Supabase / demo check
        }
      }

      // 2. Fallback to Supabase session if configured
      if (isSupabaseConfigured && supabase) {
        const { data } = await supabase.auth.getSession();
        if (mounted) {
          const mapped = mapSession(data.session);
          if (mapped) {
            setUser(mapped);
          } else if (dataService.getMode() === 'mock' && localStorage.getItem(DEMO_SESSION_KEY)) {
            setUser(DEMO_USER);
          }
          setLoading(false);
        }
      } else {
        if (mounted) {
          if (localStorage.getItem(DEMO_SESSION_KEY)) {
            setUser(DEMO_USER);
          }
          setLoading(false);
        }
      }
    }

    init();

    if (isSupabaseConfigured && supabase) {
      const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!mounted) return;
        const mapped = mapSession(session);
        if (mapped) {
          localStorage.removeItem(DEMO_SESSION_KEY);
          setUser(mapped);
        } else if (!localStorage.getItem(DEMO_SESSION_KEY) && !localStorage.getItem(MYSQL_TOKEN_KEY)) {
          setUser(null);
        }
      });
      return () => {
        mounted = false;
        listener.subscription.unsubscribe();
      };
    }

    return () => {
      mounted = false;
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    // Primary: MySQL FastAPI authentication
    try {
      const resp = await fetch(`${AUTH_API_BASE}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await resp.json();
      if (resp.ok && json.access_token && json.user) {
        localStorage.removeItem(DEMO_SESSION_KEY);
        localStorage.setItem(MYSQL_TOKEN_KEY, json.access_token);
        setUser(json.user as UserProfile);
        return { error: null };
      }
      return { error: json.detail || 'Invalid email or password.' };
    } catch {
      return {
        error: `Cannot reach MySQL auth backend at ${AUTH_API_BASE}. Start FastAPI with: uvicorn backend.main:app --port 8000`,
      };
    }
  };

  const signUp = async (email: string, password: string) => {
    try {
      const resp = await fetch(`${AUTH_API_BASE}/api/v1/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await resp.json();
      if (resp.ok && json.access_token && json.user) {
        localStorage.removeItem(DEMO_SESSION_KEY);
        localStorage.setItem(MYSQL_TOKEN_KEY, json.access_token);
        setUser(json.user as UserProfile);
        return { error: null };
      }
      return { error: json.detail || 'Could not create account.' };
    } catch {
      return {
        error: `Cannot reach MySQL auth backend at ${AUTH_API_BASE}. Start FastAPI with: uvicorn backend.main:app --port 8000`,
      };
    }
  };

  const signInDemo = () => {
    localStorage.removeItem(MYSQL_TOKEN_KEY);
    localStorage.setItem(DEMO_SESSION_KEY, '1');
    setUser(DEMO_USER);
  };

  const signOut = async () => {
    localStorage.removeItem(DEMO_SESSION_KEY);
    localStorage.removeItem(MYSQL_TOKEN_KEY);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signUp, signInDemo, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
