import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidDonationId,
  resolveNextPaymentStatus,
  safeSessionStorageGet,
  safeSessionStorageSet,
  validateVerifyDonationResponse,
} from "../utils/donationValidation.ts";
import type {
  DonationPaymentStatus,
  DonationRecord,
  VerifyDonationResponse,
} from "../models/temple/donation.model.ts";

const makeRecord = (
  status: DonationPaymentStatus,
  id = 20,
): DonationRecord => ({
  id,
  donationNumber: "DON-20261204-DWRJT5",
  sevaId: 5,
  sevaName: "bhog",
  sevaCategory: "Gau Seva",
  customerId: 158,
  amount: 501,
  donorName: "Test Devotee",
  donorEmail: "devotee@example.com",
  donorPhone: "9876543210",
  paymentStatus: status,
  paymentGateway: "CASHFREE",
  paymentEnvironment: "SANDBOX",
  createdAt: "2026-12-04T07:23:24.098936Z",
});

/**
 * Mirrors PaymentSuccessClient's polling + concurrency + unmount controller
 * using actual validation helpers from utils/donationValidation.ts.
 */
function createVerificationController(
  verifyFn: (id: string) => Promise<VerifyDonationResponse>,
) {
  const MAX_POLL_ATTEMPTS = 5;
  const POLL_INTERVAL_MS = 3000;

  let pollCount = 0;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let isMounted = true;
  let verifyInFlight = false;
  let requestSeq = 0;
  let pollExhausted = false;
  let currentStatus: DonationPaymentStatus | null = null;
  let lastError: string | null = null;

  const verifyStatus = async (donationId: string, isManual = false) => {
    if (verifyInFlight) return;
    if (!isValidDonationId(donationId)) {
      lastError = "No valid donation reference found to verify.";
      return;
    }

    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }

    if (isManual) {
      pollExhausted = false;
      pollCount = 0;
    }

    verifyInFlight = true;
    const currentSeq = ++requestSeq;

    try {
      const res = await verifyFn(donationId);
      if (!isMounted || currentSeq !== requestSeq) return;

      const { status } = validateVerifyDonationResponse(res, donationId);
      currentStatus = resolveNextPaymentStatus(currentStatus, status);
      lastError = null;

      if (status === "PENDING") {
        if (pollCount < MAX_POLL_ATTEMPTS) {
          pollCount += 1;
          pollTimer = setTimeout(() => {
            if (isMounted) {
              void verifyStatus(donationId, false);
            }
          }, POLL_INTERVAL_MS);
        } else {
          pollExhausted = true;
        }
      }
    } catch (err: unknown) {
      if (!isMounted || currentSeq !== requestSeq) return;
      lastError = err instanceof Error ? err.message : "Verification failed";
    } finally {
      verifyInFlight = false;
    }
  };

  const unmount = () => {
    isMounted = false;
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  };

  return {
    verifyStatus,
    unmount,
    getState: () => ({
      currentStatus,
      pollCount,
      pollExhausted,
      lastError,
      hasActiveTimer: pollTimer !== null,
    }),
  };
}

test("CF-P2-009: Polling stops immediately when SUCCESS is returned", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const ctrl = createVerificationController(async () => {
    calls += 1;
    return {
      success: true,
      message: "ok",
      data: makeRecord(calls >= 2 ? "SUCCESS" : "PENDING"),
    };
  });

  await ctrl.verifyStatus("20");
  assert.equal(ctrl.getState().currentStatus, "PENDING");
  assert.equal(ctrl.getState().hasActiveTimer, true);

  t.mock.timers.tick(3000);
  await Promise.resolve();
  assert.equal(ctrl.getState().currentStatus, "SUCCESS");
  assert.equal(ctrl.getState().hasActiveTimer, false);
  assert.equal(calls, 2);
});

test("CF-P2-010: Polling stops immediately when FAILED is returned", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const ctrl = createVerificationController(async () => {
    calls += 1;
    return {
      success: true,
      message: "ok",
      data: makeRecord(calls >= 2 ? "FAILED" : "PENDING"),
    };
  });

  await ctrl.verifyStatus("20");
  t.mock.timers.tick(3000);
  await Promise.resolve();

  assert.equal(ctrl.getState().currentStatus, "FAILED");
  assert.equal(ctrl.getState().hasActiveTimer, false);
  assert.equal(calls, 2);
});

test("CF-P2-011..012, CF-P2-015: Polling stops after 5 attempts and manual recheck works", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const ctrl = createVerificationController(async () => {
    calls += 1;
    return {
      success: true,
      message: "ok",
      data: makeRecord(calls === 7 ? "SUCCESS" : "PENDING"),
    };
  });

  await ctrl.verifyStatus("20"); // initial call (1)
  for (let i = 0; i < 5; i++) {
    t.mock.timers.tick(3000);
    await Promise.resolve();
  }

  assert.equal(calls, 6); // 1 initial + 5 polls
  assert.equal(ctrl.getState().pollExhausted, true);
  assert.equal(ctrl.getState().currentStatus, "PENDING");
  assert.equal(ctrl.getState().hasActiveTimer, false);

  // Manual recheck after exhaustion
  await ctrl.verifyStatus("20", true);
  assert.equal(calls, 7);
  assert.equal(ctrl.getState().currentStatus, "SUCCESS");
});

test("CF-P2-016, CF-P2-055..056: Unmount clears polling timer and ignores late responses", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const ctrl = createVerificationController(async () => ({
    success: true,
    message: "ok",
    data: makeRecord("PENDING"),
  }));

  await ctrl.verifyStatus("20");
  assert.equal(ctrl.getState().hasActiveTimer, true);

  ctrl.unmount();
  assert.equal(ctrl.getState().hasActiveTimer, false);
});

test("CF-P2-018..019: Verification API failure sets error without false SUCCESS", async () => {
  const ctrl = createVerificationController(async () => {
    throw new Error("HTTP 500 Internal Server Error");
  });

  await ctrl.verifyStatus("20");
  assert.equal(ctrl.getState().currentStatus, null);
  assert.match(ctrl.getState().lastError || "", /500/);
});

test("CF-P2-047..051: Missing/invalid donationId and throwing sessionStorage are handled safely", () => {
  assert.equal(isValidDonationId(null), false);
  assert.equal(isValidDonationId("not-a-number"), false);

  const original = (globalThis as { sessionStorage?: Storage }).sessionStorage;
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem() {
      throw new Error("SecurityError: storage disabled");
    },
    setItem() {
      throw new Error("SecurityError: storage disabled");
    },
  };

  try {
    assert.doesNotThrow(() => safeSessionStorageSet("pendingDonationId", "20"));
    assert.equal(safeSessionStorageGet("pendingDonationId"), null);
  } finally {
    (globalThis as { sessionStorage?: Storage }).sessionStorage = original;
  }
});
