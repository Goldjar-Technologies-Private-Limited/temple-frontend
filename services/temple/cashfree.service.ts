import { load, type Cashfree } from "@cashfreepayments/cashfree-js";
import {
  getCashfreeConfig,
  type CashfreeSdkMode,
} from "@/config/cashfree.config";

let cashfreeInstance: Cashfree | null = null;
let initializedMode: CashfreeSdkMode | null = null;
let initPromise: Promise<Cashfree> | null = null;
let checkoutInFlight = false;

/**
 * Initialize Cashfree SDK using centralized environment configuration.
 * Reuses the same instance for the configured mode to avoid redundant script loads.
 */
export async function getCashfreeInstance(): Promise<Cashfree> {
  const { sdkMode } = getCashfreeConfig();

  if (cashfreeInstance && initializedMode === sdkMode) {
    return cashfreeInstance;
  }

  if (!initPromise || initializedMode !== sdkMode) {
    initializedMode = sdkMode;
    initPromise = load({ mode: sdkMode })
      .then((instance) => {
        if (!instance) {
          throw new Error(`Failed to initialize Cashfree (${sdkMode}) SDK.`);
        }
        cashfreeInstance = instance;
        return instance;
      })
      .catch((err) => {
        initPromise = null;
        initializedMode = null;
        throw err instanceof Error
          ? err
          : new Error(`Unable to load Cashfree (${sdkMode}) SDK.`);
      });
  }

  return initPromise;
}

/**
 * Open Cashfree Hosted Checkout using the configured payment mode.
 */
export async function openCashfreeCheckout(
  paymentSessionId: string,
): Promise<void> {
  if (!paymentSessionId || !paymentSessionId.trim()) {
    throw new Error("Missing payment session ID.");
  }

  if (checkoutInFlight) {
    throw new Error("Checkout is already open.");
  }

  checkoutInFlight = true;
  try {
    const cashfree = await getCashfreeInstance();
    await cashfree.checkout({
      paymentSessionId,
      redirectTarget: "_self",
    });
  } finally {
    checkoutInFlight = false;
  }
}

// Backward-compatible aliases for existing callers
export const getCashfreeSandboxInstance = getCashfreeInstance;
export const openCashfreeSandboxCheckout = openCashfreeCheckout;

/**
 * Open Cashfree Subscriptions Checkout for recurring donations (sub_session_...).
 */
export async function openCashfreeSubscriptionCheckout(
  subsSessionId: string,
): Promise<void> {
  if (!subsSessionId || !subsSessionId.trim()) {
    throw new Error("Invalid Cashfree subscription session ID.");
  }

  if (checkoutInFlight) {
    throw new Error("Checkout is already open.");
  }

  checkoutInFlight = true;
  try {
    const cashfree = await getCashfreeInstance();
    if (typeof cashfree.subscriptionsCheckout !== "function") {
      throw new Error(
        "Cashfree SDK does not support subscriptionsCheckout in this environment.",
      );
    }

    await cashfree.subscriptionsCheckout({
      subsSessionId: subsSessionId.trim(),
      redirectTarget: "_self",
    });
  } catch (err: unknown) {
    throw err instanceof Error
      ? err
      : new Error("Failed to open Cashfree Subscription Checkout.");
  } finally {
    checkoutInFlight = false;
  }
}
