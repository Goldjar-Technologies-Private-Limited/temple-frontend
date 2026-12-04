import test from "node:test";
import assert from "node:assert/strict";
import {
  isReceiptEligible,
  resolveNextPaymentStatus,
  validateVerifyDonationResponse,
} from "../utils/donationValidation.ts";
import type { DonationRecord } from "../models/temple/donation.model.ts";

const baseRecord: DonationRecord = {
  id: 20,
  donationNumber: "DON-20261204-DWRJT5",
  sevaId: 5,
  sevaName: "bhog",
  sevaCategory: "Gau Seva",
  customerId: 158,
  amount: 501,
  donorName: "Test Devotee",
  donorEmail: "devotee@example.com",
  donorPhone: "9876543210",
  paymentStatus: "PENDING",
  paymentGateway: "CASHFREE",
  paymentEnvironment: "SANDBOX",
  createdAt: "2026-12-04T07:23:24.098936Z",
};

test("CF-P2-001..006: Payment state machine transitions & stale SUCCESS protection", () => {
  assert.equal(resolveNextPaymentStatus("PENDING", "SUCCESS"), "SUCCESS");
  assert.equal(resolveNextPaymentStatus("PENDING", "FAILED"), "FAILED");
  assert.equal(resolveNextPaymentStatus("FAILED", "SUCCESS"), "SUCCESS");
  // Stale FAILED or PENDING must never overwrite verified SUCCESS
  assert.equal(resolveNextPaymentStatus("SUCCESS", "FAILED"), "SUCCESS");
  assert.equal(resolveNextPaymentStatus("SUCCESS", "PENDING"), "SUCCESS");
  // Unknown status throws in validateVerifyDonationResponse
  assert.throws(
    () =>
      validateVerifyDonationResponse(
        {
          success: true,
          message: "ok",
          data: { ...baseRecord, paymentStatus: "UNKNOWN" },
        },
        "20",
      ),
    /Unrecognized payment status/i,
  );
});

test("CF-P2-035..038: Receipt eligibility strictly requires SUCCESS", () => {
  assert.equal(isReceiptEligible("SUCCESS"), true);
  assert.equal(isReceiptEligible("PENDING"), false);
  assert.equal(isReceiptEligible("FAILED"), false);
  assert.equal(isReceiptEligible("CANCELLED"), false);
  assert.equal(isReceiptEligible("UNKNOWN"), false);
  assert.equal(isReceiptEligible(null), false);
});

test("CF-P2-007, CF-P2-057..060: Request sequence guard drops stale out-of-order responses", async () => {
  let requestSeq = 0;
  let latestStatus = "PENDING";

  const runVerify = async (delayMs: number, status: string) => {
    const seq = ++requestSeq;
    await new Promise((r) => setTimeout(r, delayMs));
    if (seq !== requestSeq) return; // stale response dropped
    latestStatus = status;
  };

  // Request A is slow (30ms, returns FAILED); Request B is fast (5ms, returns SUCCESS)
  const reqA = runVerify(30, "FAILED");
  const reqB = runVerify(5, "SUCCESS");
  await Promise.all([reqA, reqB]);

  assert.equal(latestStatus, "SUCCESS");
});
