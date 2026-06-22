import { createContext, useContext, useEffect, useState, ReactNode } from 'react';

interface DemoUser { name: string; email: string; }
interface AuthCtx { user: DemoUser | null; signedIn: boolean; signIn: (u?: Partial<DemoUser>) => void; signOut: () => void; }

const KEY = 'idverify.demo.session';
const DEFAULTS: DemoUser = { name: 'Demo Reviewer', email: 'demo@idverify.io' };

export const AuthContext = createContext<AuthCtx>({ user: null, signedIn: false, signIn: () => {}, signOut: () => {} });
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<DemoUser | null>(() => {
    try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch { return null; }
  });

  useEffect(() => {
    const handler = () => {
      try { const s = localStorage.getItem(KEY); setUser(s ? JSON.parse(s) : null); } catch { setUser(null); }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }, []);

  const signIn = (partial?: Partial<DemoUser>) => {
    const u = { ...DEFAULTS, ...partial };
    localStorage.setItem(KEY, JSON.stringify(u));
    setUser(u);
  };
  const signOut = () => {
    localStorage.removeItem(KEY);
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, signedIn: !!user, signIn, signOut }}>{children}</AuthContext.Provider>;
}
