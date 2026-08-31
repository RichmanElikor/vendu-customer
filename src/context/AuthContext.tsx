import { createContext, useContext, useState, ReactNode } from "react";
import { apiRequest, setAuthToken } from "../api/client";

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
};

type AuthContextType = {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (data: Record<string, string>) => Promise<void>;
  logout: () => void;
};

// createContext needs a default value — this one is only ever used if a
// screen tries to read the context OUTSIDE the Provider, which shouldn't
// happen once we wrap the whole app correctly in the next step.
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  async function login(email: string, password: string) {
    const data = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(data.token);
    setUser(data.user);
  }

  async function register(fields: Record<string, string>) {
    const data = await apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify(fields),
    });
    setAuthToken(data.token);
    setUser(data.user);
  }

  function logout() {
    setAuthToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// A small helper so every screen writes `const { user } = useAuth()`
// instead of repeating `useContext(AuthContext)` everywhere, and gets a
// clear error if someone forgets to wrap the app in AuthProvider.
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return context;
}