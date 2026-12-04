import test from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_CASHFREE_MODE = "sandbox";
import {
  validateDonorForm,
  validateCreateDonationResponse,
  validateVerifyDonationResponse,
  isValidDonationId,
  safeSessionStorageGet,
  safeSessionStorageSet,
  type DonorFormInput,
} from "../utils/donationValidation.ts";
import type {
  CreateDonationResponse,
  DonationRecord,
  VerifyDonationResponse,
} from "../models/temple/donation.model.ts";

const validForm: DonorFormInput = {
  sevaId: 5,
  amount: 501,
  rawAmount: "501",
  donorName: "Test Devotee",
  donorPhone: "9876543210",
  donorEmail: "devotee@example.com",
  panNumber: "ABCDE1234F",
  notes: "Birthday Seva",
  type: "one-time",
  mandateAccepted: false,
};

const validRecord: DonationRecord = {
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
  panNumber: "ABCDE1234F",
  notes: "Birthday Seva",
  paymentStatus: "PENDING",
  paymentGateway: "CASHFREE",
  paymentEnvironment: "SANDBOX",
  paymentSessionId: "session_test_123",
  merchantOrderId: "TPAY-20261204-5VJSKUOY",
  gatewayOrderId: "1482277976866864640",
  paymentTransactionId: "1482277976866864640",
  createdAt: "2026-12-04T07:23:24.098936Z",
};

test("CF-FE-034..041: validateDonorForm accepts valid input and rejects invalid fields", () => {
  assert.equal(validateDonorForm(validForm), null);
  assert.match(
    validateDonorForm({ ...validForm, sevaId: 0 }) || "",
    /Invalid Seva/i,
  );
  assert.match(
    validateDonorForm({ ...validForm, rawAmount: "0", amount: 0 }) || "",
    /valid donation amount/i,
  );
  assert.match(
    validateDonorForm({ ...validForm, rawAmount: "-5", amount: -5 }) || "",
    /valid donation amount/i,
  );
  assert.match(
    validateDonorForm({
      ...validForm,
      amount: 10000001,
      rawAmount: "10000001",
    }) || "",
    /smaller donation amount/i,
  );
  assert.match(
    validateDonorForm({ ...validForm, donorName: "   " }) || "",
    /full name/i,
  );
  assert.match(
    validateDonorForm({ ...validForm, donorPhone: "12345" }) || "",
    /phone number/i,
  );
  assert.match(
    validateDonorForm({ ...validForm, donorEmail: "bad-email" }) || "",
    /email address/i,
  );
  assert.match(
    validateDonorForm({ ...validForm, panNumber: "INVALIDPAN" }) || "",
    /PAN number/i,
  );
  assert.match(
    validateDonorForm({ ...validForm, notes: "a".repeat(501) }) || "",
    /500 characters/i,
  );
  assert.match(
    validateDonorForm({ ...validForm, type: "auto", mandateAccepted: false }) ||
      "",
    /mandate/i,
  );
});

test("CF-FE-012..014, CF-FE-029..033: validateCreateDonationResponse enforces SANDBOX and integrity", () => {
  const okRes: CreateDonationResponse = {
    success: true,
    message: "ok",
    data: validRecord,
  };
  assert.equal(validateCreateDonationResponse(okRes, 5, 501).id, 20);

  assert.throws(
    () => validateCreateDonationResponse(null, 5, 501),
    /Empty or invalid/i,
  );
  assert.throws(
    () =>
      validateCreateDonationResponse(
        { success: false, message: "Bad request", data: validRecord },
        5,
        501,
      ),
    /Bad request/i,
  );
  assert.throws(
    () =>
      validateCreateDonationResponse(
        {
          success: true,
          message: "ok",
          data: { ...validRecord, paymentEnvironment: "PRODUCTION" },
        },
        5,
        501,
      ),
    /expected SANDBOX, got PRODUCTION/i,
  );
  assert.throws(
    () =>
      validateCreateDonationResponse(
        {
          success: true,
          message: "ok",
          data: { ...validRecord, paymentGateway: "OTHER" },
        },
        5,
        501,
      ),
    /Unsupported payment gateway/i,
  );
  assert.throws(
    () =>
      validateCreateDonationResponse(
        {
          success: true,
          message: "ok",
          data: { ...validRecord, paymentSessionId: "" },
        },
        5,
        501,
      ),
    /Missing Cashfree payment session ID/i,
  );
  assert.throws(
    () =>
      validateCreateDonationResponse(
        {
          success: true,
          message: "ok",
          data: { ...validRecord, sevaId: 99 },
        },
        5,
        501,
      ),
    /Seva ID does not match/i,
  );
  assert.throws(
    () =>
      validateCreateDonationResponse(
        {
          success: true,
          message: "ok",
          data: { ...validRecord, amount: 100 },
        },
        5,
        501,
      ),
    /amount does not match/i,
  );
});

test("CF-FE-030..031: validateVerifyDonationResponse enforces known status and matching ID", () => {
  const okVerify: VerifyDonationResponse = {
    success: true,
    message: "ok",
    data: { ...validRecord, paymentStatus: "SUCCESS" },
  };
  assert.equal(
    validateVerifyDonationResponse(okVerify, "20").status,
    "SUCCESS",
  );

  assert.throws(
    () =>
      validateVerifyDonationResponse(
        {
          success: true,
          message: "ok",
          data: { ...validRecord, paymentStatus: "UNKNOWN_STATUS" },
        },
        "20",
      ),
    /Unrecognized payment status/i,
  );
  assert.throws(
    () => validateVerifyDonationResponse(okVerify, "999"),
    /does not match requested donation/i,
  );
});

test("CF-FE-044..048, CF-FE-059..060: isValidDonationId and safeSessionStorage handle invalid/restricted inputs", () => {
  assert.equal(isValidDonationId("20"), true);
  assert.equal(isValidDonationId("abc"), false);
  assert.equal(isValidDonationId(""), false);
  assert.equal(isValidDonationId(null), false);

  assert.doesNotThrow(() => safeSessionStorageSet("k", "v"));
  assert.equal(safeSessionStorageGet("k"), null);
});
