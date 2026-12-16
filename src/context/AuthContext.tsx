import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiRequest, setAuthToken, setUnauthorizedHandler } from "../api/client";

type User = {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
};

type AuthContextType = {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (data: Record<string, string>) => Promise<void>;
  // Phone sign-in (login.tsx → otp.tsx)
  // devCode is only sent while the server is in test mode (OTP_DEV_MODE=true).
  requestOtp: (phone: string) => Promise<{ devCode?: string }>;
  verifyOtp: (phone: string, code: string, name?: string) => Promise<void>;
  // Email recovery sign-in (email-recovery.tsx → email-otp.tsx)
  requestEmailCode: (email: string) => Promise<void>;
  verifyEmailCode: (email: string, code: string) => Promise<void>;
  logout: () => void;
};

// The sign-in is saved on the phone, so customers stay signed in when the app
// closes (e.g. to come back and track an order).
const SESSION_KEY = "vendu_session";

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [restoring, setRestoring] = useState(true);

  // On app start: put back the saved sign-in, if there is one.
  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(SESSION_KEY);
        if (saved) {
          const { token, user: savedUser } = JSON.parse(saved);
          if (token && savedUser) {
            setAuthToken(token);
            setUser(savedUser);
          }
        }
      } catch {
        // unreadable: start signed out
      } finally {
        setRestoring(false);
      }
    })();
  }, []);

  // The server rejected the saved sign-in (expired): sign out.
  useEffect(() => {
    setUnauthorizedHandler(() => logout());
    return () => setUnauthorizedHandler(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Every sign-in route answers with { token, user }.
  function signIn(data: { token: string; user: User }) {
    setAuthToken(data.token);
    setUser(data.user);
    AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ token: data.token, user: data.user })).catch(() => {});
  }

  async function login(email: string, password: string) {
    const data = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    signIn(data);
  }

  async function register(fields: Record<string, string>) {
    const data = await apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify(fields),
    });
    signIn(data);
  }

  // Sends a code by SMS. The backend answers 429 if asked again too soon.
  // In test mode no SMS goes out; the server returns the code as devCode instead.
  async function requestOtp(phone: string) {
    const data = await apiRequest("/auth/customer/request-otp", {
      method: "POST",
      body: JSON.stringify({ phone }),
    });
    return { devCode: data?.devCode ? String(data.devCode) : undefined };
  }

  // Checks the SMS code. A new phone number creates the customer account.
  async function verifyOtp(phone: string, code: string, name?: string) {
    const data = await apiRequest("/auth/customer/verify-otp", {
      method: "POST",
      body: JSON.stringify({ phone, code, ...(name ? { name } : {}) }),
    });
    signIn(data);
  }

  // Sends a code to an existing customer's email (404 if no account has it).
  async function requestEmailCode(email: string) {
    await apiRequest("/auth/customer/request-email-code", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  }

  async function verifyEmailCode(email: string, code: string) {
    const data = await apiRequest("/auth/customer/verify-email-code", {
      method: "POST",
      body: JSON.stringify({ email, code }),
    });
    signIn(data);
  }

  function logout() {
    setAuthToken(null);
    setUser(null);
    AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
  }

  // Wait for the saved sign-in before showing any screen (the splash screen covers
  // this), so pages never flash "Log in" for a customer who is signed in.
  if (restoring) return null;

  return (
    <AuthContext.Provider
      value={{ user, login, register, requestOtp, verifyOtp, requestEmailCode, verifyEmailCode, logout }}>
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