import test from "node:test";
import assert from "node:assert/strict";
import { resolveCashfreeConfig } from "../config/cashfree.config.ts";
import { validateCreateDonationResponse } from "../utils/donationValidation.ts";
import type {
  CreateDonationResponse,
  DonationRecord,
} from "../models/temple/donation.model.ts";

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
  paymentSessionId: "session_test_123",
  createdAt: "2026-12-04T07:23:24.098936Z",
};

test("resolveCashfreeConfig supports independent sandbox configuration across all environments", () => {
  for (const env of ["development", "staging", "production"]) {
    const cfg = resolveCashfreeConfig("sandbox", env);
    assert.equal(cfg.appEnv, env);
    assert.equal(cfg.sdkMode, "sandbox");
    assert.equal(cfg.expectedBackendEnvironment, "SANDBOX");
  }
});

test("resolveCashfreeConfig supports independent production configuration across all environments", () => {
  for (const env of ["development", "staging", "production"]) {
    const cfg = resolveCashfreeConfig("production", env);
    assert.equal(cfg.appEnv, env);
    assert.equal(cfg.sdkMode, "production");
    assert.equal(cfg.expectedBackendEnvironment, "PRODUCTION");
  }
});

test("resolveCashfreeConfig fails safely when mode is missing or invalid", () => {
  assert.throws(
    () => resolveCashfreeConfig(undefined, "production"),
    /Invalid or missing NEXT_PUBLIC_CASHFREE_MODE/i,
  );
  assert.throws(
    () => resolveCashfreeConfig("", "staging"),
    /Invalid or missing NEXT_PUBLIC_CASHFREE_MODE/i,
  );
  assert.throws(
    () => resolveCashfreeConfig("live", "development"),
    /Invalid or missing NEXT_PUBLIC_CASHFREE_MODE/i,
  );
});

test("validateCreateDonationResponse rejects mismatched backend environment for both modes", () => {
  const prodRes: CreateDonationResponse = {
    success: true,
    message: "ok",
    data: { ...baseRecord, paymentEnvironment: "PRODUCTION" },
  };
  assert.throws(
    () => validateCreateDonationResponse(prodRes, 5, 501, "SANDBOX"),
    /expected SANDBOX, got PRODUCTION/i,
  );

  const sandboxRes: CreateDonationResponse = {
    success: true,
    message: "ok",
    data: { ...baseRecord, paymentEnvironment: "SANDBOX" },
  };
  assert.throws(
    () => validateCreateDonationResponse(sandboxRes, 5, 501, "PRODUCTION"),
    /expected PRODUCTION, got SANDBOX/i,
  );

  assert.equal(
    validateCreateDonationResponse(prodRes, 5, 501, "PRODUCTION").id,
    20,
  );
});
