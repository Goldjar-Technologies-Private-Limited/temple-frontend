export type CashfreeSdkMode = "sandbox" | "production";
export type CashfreeBackendEnvironment = "SANDBOX" | "PRODUCTION";

export interface CashfreeConfig {
  appEnv: string;
  sdkMode: CashfreeSdkMode;
  expectedBackendEnvironment: CashfreeBackendEnvironment;
}

/**
 * Resolve and strictly validate Cashfree payment mode from NEXT_PUBLIC_CASHFREE_MODE.
 * Never silently falls back to production or another mode when missing/invalid.
 */
export function resolveCashfreeConfig(
  rawMode: string | undefined = process.env.NEXT_PUBLIC_CASHFREE_MODE,
  appEnv: string = process.env.NEXT_PUBLIC_ENV || "development",
): CashfreeConfig {
  const normalized =
    typeof rawMode === "string" ? rawMode.trim().toLowerCase() : "";

  if (normalized !== "sandbox" && normalized !== "production") {
    throw new Error(
      `Invalid or missing NEXT_PUBLIC_CASHFREE_MODE ("${rawMode ?? ""}") for "${appEnv}" environment. Expected "sandbox" or "production".`,
    );
  }

  return {
    appEnv,
    sdkMode: normalized,
    expectedBackendEnvironment:
      normalized === "production" ? "PRODUCTION" : "SANDBOX",
  };
}

export function getCashfreeConfig(): CashfreeConfig {
  return resolveCashfreeConfig(
    process.env.NEXT_PUBLIC_CASHFREE_MODE,
    process.env.NEXT_PUBLIC_ENV || "development",
  );
}
