"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { PublicUser } from "@/domain/types";
import { authService } from "./auth.service";

interface AuthContextValue {
  user: PublicUser | null;
  isLoading: boolean;
  dbError: string | null;
  login: (email: string, password: string) => Promise<PublicUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  const bootstrap = useCallback(async () => {
    setIsLoading(true);
    setDbError(null);
    try {
      await authService.initializeClientStorage();
      const restored = await authService.restoreSession();
      setUser(restored);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to initialize browser database (IndexedDB).";
      setDbError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const login = useCallback(async (email: string, password: string) => {
    const loggedIn = await authService.login(email, password);
    setUser(loggedIn);
    return loggedIn;
  }, []);

  const logout = useCallback(async () => {
    await authService.logout(user?.id);
    setUser(null);
  }, [user?.id]);

  const refreshUser = useCallback(async () => {
    const restored = await authService.restoreSession();
    setUser(restored);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, isLoading, dbError, login, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
