import type {
  CreateDonationResponse,
  DonationPaymentStatus,
  DonationRecord,
  SubscriptionRecord,
  VerifyDonationResponse,
  VerifySubscriptionResponse,
} from "@/models/temple/donation.model";
import {
  getCashfreeConfig,
  type CashfreeBackendEnvironment,
} from "../config/cashfree.config.ts";

const KNOWN_STATUSES = new Set<DonationPaymentStatus>([
  "SUCCESS",
  "PENDING",
  "FAILED",
  "CANCELLED",
]);

export interface DonorFormInput {
  sevaId: number | undefined;
  amount: number;
  rawAmount: string;
  donorName: string;
  donorPhone: string;
  donorEmail: string;
  panNumber: string;
  notes: string;
  type: "one-time" | "auto";
  mandateAccepted: boolean;
}

export function validateDonorForm(input: DonorFormInput): string | null {
  if (!input.sevaId || !Number.isFinite(input.sevaId) || input.sevaId <= 0) {
    return "Invalid Seva selected. Please go back and select a Seva.";
  }

  if (
    !input.rawAmount.trim() ||
    !Number.isSafeInteger(input.amount) ||
    input.amount <= 0
  ) {
    return "Please enter a valid donation amount.";
  }

  if (input.amount > 10000000) {
    return "Please enter a smaller donation amount.";
  }

  const trimmedName = input.donorName.trim();
  if (!trimmedName) {
    return "Please enter the donor's full name.";
  }

  const digitsOnlyPhone = input.donorPhone.trim().replace(/\D/g, "");
  if (digitsOnlyPhone.length < 10 || digitsOnlyPhone.length > 13) {
    return "Please enter a valid Indian phone number.";
  }

  const trimmedEmail = input.donorEmail.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return "Please enter a valid email address.";
  }

  const trimmedPan = input.panNumber.trim().toUpperCase();
  if (trimmedPan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(trimmedPan)) {
    return "Please enter a valid 10-character PAN number (e.g. ABCDE1234F).";
  }

  if (input.notes.trim().length > 500) {
    return "Notes must be 500 characters or fewer.";
  }

  if (input.type === "auto" && !input.mandateAccepted) {
    return "Please review and accept the recurring donation mandate notice before continuing.";
  }

  return null;
}

export function validateCreateDonationResponse(
  res: CreateDonationResponse | null | undefined,
  expectedSevaId: number,
  expectedAmount: number,
  expectedEnvironment: CashfreeBackendEnvironment = getCashfreeConfig()
    .expectedBackendEnvironment,
): DonationRecord {
  if (!res || typeof res !== "object") {
    throw new Error("Empty or invalid response from donation server.");
  }

  if (!res.success || !res.data || typeof res.data !== "object") {
    throw new Error(res.message || "Failed to create donation order.");
  }

  const donation = res.data;

  if (donation.isRecurring) {
    if (
      typeof donation.subscriptionId !== "number" ||
      !Number.isFinite(donation.subscriptionId) ||
      donation.subscriptionId <= 0 ||
      typeof donation.subscriptionNumber !== "string" ||
      !donation.subscriptionNumber.trim()
    ) {
      throw new Error("Invalid subscription details returned by server.");
    }
  } else {
    if (
      typeof donation.id !== "number" ||
      !Number.isFinite(donation.id) ||
      donation.id <= 0 ||
      typeof donation.donationNumber !== "string" ||
      !donation.donationNumber.trim()
    ) {
      throw new Error("Invalid donation details returned by server.");
    }
  }

  if (donation.paymentGateway !== "CASHFREE") {
    throw new Error("Unsupported payment gateway returned by server.");
  }

  if (donation.paymentEnvironment !== expectedEnvironment) {
    throw new Error(
      `Payment environment mismatch: expected ${expectedEnvironment}, got ${donation.paymentEnvironment ?? "UNKNOWN"}.`,
    );
  }

  if (donation.isRecurring) {
    if (
      typeof donation.subscriptionSessionId !== "string" ||
      !donation.subscriptionSessionId.trim()
    ) {
      throw new Error("Missing Cashfree subscription session ID.");
    }
  } else if (
    typeof donation.paymentSessionId !== "string" ||
    !donation.paymentSessionId.trim()
  ) {
    throw new Error("Missing Cashfree payment session ID.");
  }

  if (Number(donation.sevaId) !== expectedSevaId) {
    throw new Error("Returned Seva ID does not match selected Seva.");
  }

  if (Math.abs(Number(donation.amount) - expectedAmount) >= 0.01) {
    throw new Error(
      "Returned donation amount does not match submitted amount.",
    );
  }

  return donation;
}

export function validateVerifyDonationResponse(
  res: VerifyDonationResponse | null | undefined,
  expectedDonationId: string,
): { record: DonationRecord; status: DonationPaymentStatus } {
  if (!res || typeof res !== "object" || !res.success || !res.data) {
    throw new Error(res?.message || "Unable to verify donation status.");
  }

  const record = res.data;

  if (String(record.id) !== String(expectedDonationId)) {
    throw new Error("Verified donation ID does not match requested donation.");
  }

  if (
    typeof record.donationNumber !== "string" ||
    !record.donationNumber.trim()
  ) {
    throw new Error("Missing donation number in verification response.");
  }

  const statusUpper = String(record.paymentStatus || "").toUpperCase();
  if (!KNOWN_STATUSES.has(statusUpper as DonationPaymentStatus)) {
    throw new Error(`Unrecognized payment status: ${statusUpper || "EMPTY"}`);
  }

  return {
    record,
    status: statusUpper as DonationPaymentStatus,
  };
}

export function isValidDonationId(id: string | null | undefined): id is string {
  return typeof id === "string" && /^\d+$/.test(id.trim());
}

export function isReceiptEligible(status: string | null | undefined): boolean {
  return String(status || "").toUpperCase() === "SUCCESS";
}

export function resolveNextPaymentStatus(
  currentStatus: DonationPaymentStatus | null,
  incomingStatus: DonationPaymentStatus,
): DonationPaymentStatus {
  // Never overwrite a verified SUCCESS state with a stale PENDING/FAILED/CANCELLED
  if (currentStatus === "SUCCESS" && incomingStatus !== "SUCCESS") {
    return "SUCCESS";
  }
  return incomingStatus;
}

export function safeSessionStorageGet(key: string): string | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function validateVerifySubscriptionResponse(
  res: VerifySubscriptionResponse | null | undefined,
  expectedSubscriptionId: string,
): SubscriptionRecord {
  if (!res || typeof res !== "object" || !res.success || !res.data) {
    throw new Error(res?.message || "Unable to verify subscription status.");
  }

  const record = res.data;
  if (String(record.id) !== String(expectedSubscriptionId)) {
    throw new Error(
      "Verified subscription ID does not match requested subscription.",
    );
  }

  if (
    typeof record.subscriptionNumber !== "string" ||
    !record.subscriptionNumber.trim()
  ) {
    throw new Error("Missing subscription number in verification response.");
  }

  return record;
}

export function safeSessionStorageSet(key: string, value: string): void {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function safeSessionStorageRemove(key: string): void {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}
