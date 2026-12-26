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
        } else if (!localStorage.getItem(DEMO_SESSION_KEY)) {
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
    if (!isSupabaseConfigured || !supabase) {
      localStorage.setItem(DEMO_SESSION_KEY, '1');
      setUser({
        ...DEMO_USER,
        email,
        name: email.split('@')[0],
      });
      return { error: null };
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? error.message : null };
  };

  const signUp = async (email: string, password: string) => {
    if (!isSupabaseConfigured || !supabase) {
      return signIn(email, password);
    }
    const { error } = await supabase.auth.signUp({ email, password });
    return { error: error ? error.message : null };
  };

  const signInDemo = () => {
    localStorage.setItem(DEMO_SESSION_KEY, '1');
    setUser(DEMO_USER);
  };

  const signOut = async () => {
    localStorage.removeItem(DEMO_SESSION_KEY);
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
