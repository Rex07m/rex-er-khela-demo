import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { FullSitePayload } from "@/types/portfolio";

interface PortfolioContextValue {
  data: FullSitePayload | null;
  loading: boolean;
  error: string | null;
  refreshData: () => Promise<void>;
  setDataDirect: (next: FullSitePayload) => void;
}

const PortfolioContext = createContext<PortfolioContextValue | null>(null);

export function PortfolioProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<FullSitePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshData = useCallback(async () => {
    try {
      const res = await fetch("/api/portfolio-data", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load portfolio data.");
      const payload = (await res.json()) as FullSitePayload;
      setData(payload);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load site data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  return (
    <PortfolioContext.Provider
      value={{ data, loading, error, refreshData, setDataDirect: setData }}
    >
      {children}
    </PortfolioContext.Provider>
  );
}

export function usePortfolioData() {
  const ctx = useContext(PortfolioContext);
  if (!ctx) throw new Error("usePortfolioData must be used inside PortfolioProvider");
  return ctx;
}

export function formatIndianNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-IN").format(value);
}

export function formatCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
}

export function formatDateShort(unixSeconds: number): string {
  if (!unixSeconds) return "Not updated yet";
  return new Date(unixSeconds * 1000).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
