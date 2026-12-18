"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { generateDonationReceipt } from "@/utils/donationReceipt";
import { donationService } from "@/services/temple/donation.service";
import type {
  DonationRecord,
  SubscriptionRecord,
} from "@/models/temple/donation.model";
import TempleLoader from "@/components/common/TempleLoader";
import {
  isValidDonationId,
  isReceiptEligible,
  resolveNextPaymentStatus,
  safeSessionStorageGet,
  validateVerifyDonationResponse,
  validateVerifySubscriptionResponse,
} from "@/utils/donationValidation";

const MAX_POLL_ATTEMPTS = 5;
const POLL_INTERVAL_MS = 3000;

export default function PaymentSuccessClient() {
  const router = useRouter();
  const params = useSearchParams();

  const [donation, setDonation] = useState<DonationRecord | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pollExhausted, setPollExhausted] = useState(false);

  const pollCountRef = useRef(0);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const verifyInFlightRef = useRef(false);
  const requestSeqRef = useRef(0);

  const resolveDonationId = useCallback((): string | null => {
    const paramId = params.get("donationId");
    if (isValidDonationId(paramId)) return paramId.trim();
    const storedId = safeSessionStorageGet("pendingDonationId");
    if (isValidDonationId(storedId)) return storedId.trim();
    return null;
  }, [params]);

  const resolveSubscriptionId = useCallback((): string | null => {
    const paramId = params.get("subscriptionId");
    if (isValidDonationId(paramId)) return paramId.trim();
    const storedId = safeSessionStorageGet("pendingSubscriptionId");
    if (isValidDonationId(storedId)) return storedId.trim();
    return null;
  }, [params]);

  const verifyStatus = useCallback(
    async (isManual = false) => {
      if (verifyInFlightRef.current) return;

      const subscriptionId = !params.get("donationId")
        ? resolveSubscriptionId()
        : null;
      const donationId = subscriptionId ? null : resolveDonationId();

      if (!donationId && !subscriptionId) {
        if (isMountedRef.current) {
          setError("No valid donation or subscription reference found to verify.");
          setIsLoading(false);
        }
        return;
      }

      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }

      if (isManual) {
        setIsChecking(true);
        setPollExhausted(false);
        pollCountRef.current = 0;
      }

      verifyInFlightRef.current = true;
      const currentSeq = ++requestSeqRef.current;

      try {
        if (subscriptionId) {
          const res = await donationService.verifySubscription(subscriptionId);
          if (!isMountedRef.current || currentSeq !== requestSeqRef.current) {
            return;
          }
          const subRecord = validateVerifySubscriptionResponse(
            res,
            subscriptionId,
          );
          setSubscription(subRecord);
          setError(null);
          setIsLoading(false);
          setIsChecking(false);

          const subStatus = String(subRecord.status || "").toUpperCase();
          const authStatus = String(
            subRecord.authorizationStatus || "",
          ).toUpperCase();
          const isPending =
            subStatus === "INITIALIZED" ||
            subStatus === "BANK_APPROVAL_PENDING" ||
            authStatus === "PENDING";

          if (isPending) {
            if (pollCountRef.current < MAX_POLL_ATTEMPTS) {
              pollCountRef.current += 1;
              pollTimerRef.current = setTimeout(() => {
                if (isMountedRef.current) {
                  verifyStatus(false);
                }
              }, POLL_INTERVAL_MS);
            } else {
              setPollExhausted(true);
            }
          }
          return;
        }

        const res = await donationService.verifyDonation(donationId as string);
        if (!isMountedRef.current || currentSeq !== requestSeqRef.current) {
          return;
        }

        const { record, status } = validateVerifyDonationResponse(
          res,
          donationId as string,
        );
        setDonation((prev) => {
          const prevStatus = prev?.paymentStatus
            ? (String(prev.paymentStatus).toUpperCase() as
                | "SUCCESS"
                | "PENDING"
                | "FAILED"
                | "CANCELLED")
            : null;
          const nextStatus = resolveNextPaymentStatus(prevStatus, status);
          if (prev && nextStatus === "SUCCESS" && status !== "SUCCESS") {
            return prev;
          }
          return record;
        });
        setError(null);
        setIsLoading(false);
        setIsChecking(false);

        if (status === "PENDING") {
          if (pollCountRef.current < MAX_POLL_ATTEMPTS) {
            pollCountRef.current += 1;
            pollTimerRef.current = setTimeout(() => {
              if (isMountedRef.current) {
                verifyStatus(false);
              }
            }, POLL_INTERVAL_MS);
          } else {
            setPollExhausted(true);
          }
        }
      } catch (err: unknown) {
        if (!isMountedRef.current || currentSeq !== requestSeqRef.current) {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Failed to verify payment status with server.",
        );
        setIsLoading(false);
        setIsChecking(false);
      } finally {
        verifyInFlightRef.current = false;
      }
    },
    [params, resolveDonationId, resolveSubscriptionId],
  );

  useEffect(() => {
    isMountedRef.current = true;
    verifyStatus(false);

    return () => {
      isMountedRef.current = false;
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
      }
    };
  }, [verifyStatus]);

  if (isLoading) {
    return (
      <TempleLoader
        fullScreen
        message="Verifying your donation payment with the temple server..."
      />
    );
  }

  if (subscription) {
    const subStatus = String(subscription.status || "UNKNOWN").toUpperCase();
    const authStatus = String(
      subscription.authorizationStatus || "PENDING",
    ).toUpperCase();
    const isActive = subStatus === "ACTIVE" && authStatus === "ACTIVE";
    const isFailed =
      subStatus === "FAILED" ||
      subStatus === "CANCELLED" ||
      authStatus === "FAILED" ||
      authStatus === "CANCELLED";

    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#fffaf0] px-4 py-10 lg:pl-[92px]">
        <div className="w-full max-w-lg rounded-3xl border border-[#eadbc5] bg-white p-7 shadow-lg">
          <div className="text-center">
            <div
              className={`mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full text-2xl font-bold ${
                isActive
                  ? "bg-green-50 text-green-600"
                  : isFailed
                    ? "bg-red-50 text-red-600"
                    : "bg-amber-50 text-amber-600"
              }`}
            >
              {isActive ? "✓" : isFailed ? "!" : "⏳"}
            </div>
            <h1 className="text-xl font-bold text-[#641010]">
              {isActive
                ? "Recurring Mandate Authorized"
                : isFailed
                  ? "Subscription Authorization Failed"
                  : "Subscription Verification Pending"}
            </h1>
            <p className="mt-2 text-sm text-[#6f6256]">
              {isActive
                ? "Your recurring seva mandate is active. Future donations will be collected automatically as scheduled."
                : isFailed
                  ? subscription.failureReason ||
                    "Your recurring mandate could not be authorized."
                  : "We are confirming your mandate authorization with Cashfree."}
            </p>
          </div>

          <div className="mt-6 space-y-2.5 rounded-2xl border border-[#f0e4d0] bg-[#fffdf9] p-4 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-[#8a8077]">Subscription No.</span>
              <span className="font-semibold text-[#3f342d]">
                {subscription.subscriptionNumber}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#8a8077]">Seva</span>
              <span className="font-medium text-[#3f342d]">
                {subscription.sevaName}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#8a8077]">Amount & Frequency</span>
              <span className="font-semibold text-[#3f342d]">
                ₹{Number(subscription.amount).toLocaleString("en-IN")} /{" "}
                {subscription.frequency}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#8a8077]">Subscription Status</span>
              <span className="font-semibold text-[#641010]">{subStatus}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#8a8077]">Authorization Status</span>
              <span className="font-semibold text-[#3f342d]">{authStatus}</span>
            </div>
            {subscription.paymentMethod && (
              <div className="flex justify-between gap-4">
                <span className="text-[#8a8077]">Payment Method</span>
                <span className="font-medium text-[#3f342d]">
                  {subscription.paymentMethod}
                </span>
              </div>
            )}
            {subscription.nextScheduleDate && (
              <div className="flex justify-between gap-4">
                <span className="text-[#8a8077]">Next Scheduled Date</span>
                <span className="font-medium text-[#3f342d]">
                  {new Date(subscription.nextScheduleDate).toLocaleDateString(
                    "en-IN",
                  )}
                </span>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            {!isActive && !isFailed && (
              <button
                type="button"
                onClick={() => verifyStatus(true)}
                disabled={isChecking}
                className="flex-1 rounded-xl border border-[#a71919] px-4 py-2.5 text-sm font-semibold text-[#a71919] transition hover:bg-[#fff3f0] disabled:opacity-60"
              >
                {isChecking ? "Checking..." : "Refresh Status"}
              </button>
            )}
            <button
              type="button"
              onClick={() => router.push("/my-donations")}
              className="flex-1 rounded-xl bg-[#a71919] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#8d1414]"
            >
              Manage Subscriptions
            </button>
          </div>
          {pollExhausted && !isActive && !isFailed && (
            <p className="mt-3 text-center text-xs text-[#8a8077]">
              Status is still pending. You can refresh above or check later in
              My Donations.
            </p>
          )}
        </div>
      </main>
    );
  }

  const statusUpper = String(donation?.paymentStatus || "").toUpperCase();

  // ERROR / MISSING DONATION STATE
  if (error || !donation) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#fffaf0] px-4 py-10 lg:pl-[92px]">
        <div className="w-full max-w-md rounded-3xl border border-[#eadbc5] bg-white p-7 text-center shadow-lg">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-red-50 text-3xl text-red-600">
            !
          </div>
          <h1 className="text-xl font-bold text-[#641010]">
            Verification Unavailable
          </h1>
          <p className="mt-2 text-sm text-[#6f6256]">
            {error || "Could not verify your donation."}
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => verifyStatus(true)}
              disabled={isChecking}
              className="rounded-xl bg-[#8c1717] px-5 py-3 text-sm font-bold text-white hover:bg-[#6c1111] disabled:opacity-60"
            >
              {isChecking ? "Checking..." : "Retry Verification"}
            </button>
            <button
              type="button"
              onClick={() => router.push("/my-donations")}
              className="rounded-xl border border-[#eadbc5] px-5 py-3 text-sm font-semibold text-[#641010] hover:bg-[#fffaf0]"
            >
              View My Donations
            </button>
          </div>
        </div>
      </main>
    );
  }

  // PENDING STATE
  if (statusUpper === "PENDING") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#fffaf0] px-4 py-10 lg:pl-[92px]">
        <div className="w-full max-w-md rounded-3xl border border-amber-200 bg-white p-7 text-center shadow-lg">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-amber-50 text-3xl text-amber-600">
            ⏳
          </div>
          <h1 className="text-xl font-bold text-[#641010]">
            Your donation is being processed.
          </h1>
          <p className="mt-2 text-sm text-[#6f6256]">
            Please wait while we confirm your payment.
          </p>

          <div className="mt-5 rounded-2xl border border-[#eadbc5] bg-[#fffdf8] p-4 text-left text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[#8a796b]">Donation Number</span>
              <span className="font-bold text-[#4d433a]">
                {donation.donationNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8a796b]">Seva</span>
              <span className="font-semibold text-[#4d433a]">
                {donation.sevaName}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8a796b]">Amount</span>
              <span className="font-bold text-[#4d433a]">
                ₹{Number(donation.amount).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8a796b]">Payment Status</span>
              <span className="font-bold text-amber-700">PENDING</span>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => verifyStatus(true)}
              disabled={isChecking}
              className="rounded-xl bg-[#8c1717] px-5 py-3 text-sm font-bold text-white hover:bg-[#6c1111] disabled:opacity-60"
            >
              {isChecking
                ? "Checking Status..."
                : pollExhausted
                  ? "Check Status Again"
                  : "Checking Automatically..."}
            </button>
            <button
              type="button"
              onClick={() => router.push("/my-donations")}
              className="rounded-xl border border-[#eadbc5] px-5 py-3 text-sm font-semibold text-[#641010] hover:bg-[#fffaf0]"
            >
              View My Donations
            </button>
          </div>
        </div>
      </main>
    );
  }

  // FAILED / CANCELLED STATE
  if (statusUpper === "FAILED" || statusUpper === "CANCELLED") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#fffaf0] px-4 py-10 lg:pl-[92px]">
        <div className="w-full max-w-md rounded-3xl border border-red-200 bg-white p-7 text-center shadow-lg">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-red-50 text-3xl text-red-600">
            ✕
          </div>
          <h1 className="text-xl font-bold text-red-700">Payment Failed</h1>
          <p className="mt-2 text-sm text-[#6f6256]">
            {donation.failureReason ||
              "Your payment could not be completed. No amount was confirmed."}
          </p>
          <p className="mt-2 text-xs text-[#8a796b]">
            Reference: {donation.donationNumber}
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => router.push("/seva-donation")}
              className="rounded-xl bg-[#8c1717] px-5 py-3 text-sm font-bold text-white hover:bg-[#6c1111]"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={() => router.push("/dashboard")}
              className="rounded-xl border border-[#eadbc5] px-5 py-3 text-sm font-semibold text-[#641010] hover:bg-[#fffaf0]"
            >
              Back to Home
            </button>
          </div>
        </div>
      </main>
    );
  }

  // VERIFIED SUCCESS STATE
  const formattedDate = donation.createdAt
    ? new Date(donation.createdAt).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })
    : "";

  const handleReceipt = () => {
    if (!isReceiptEligible(donation.paymentStatus)) return;
    generateDonationReceipt({
      id: donation.id ?? undefined,
      donationNumber: donation.donationNumber ?? undefined,
      title: donation.sevaName,
      amount: donation.amount,
      paymentTransactionId: donation.paymentTransactionId || "N/A",
      paymentStatus: donation.paymentStatus,
      donorName: donation.donorName,
      donorPhone: donation.donorPhone,
      panNumber: donation.panNumber || undefined,
      date: formattedDate,
    });
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#fffaf0] px-4 py-10 lg:pl-[92px]">
      <div className="w-full max-w-lg rounded-3xl border border-[#eadbc5] bg-white p-7 text-center shadow-xl sm:p-9">
        <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-3xl text-emerald-600">
          ✓
        </div>

        <h1 className="text-2xl font-bold text-[#641010]">
          Thank you for your donation!
        </h1>
        <p className="mt-1.5 text-sm text-[#6f6256]">
          May Shrinathji bless you and your family.
        </p>

        <div className="mt-6 rounded-2xl border border-[#eadbc5] bg-[#fffdf8] p-5 text-left text-sm space-y-2.5">
          <div className="flex justify-between">
            <span className="text-[#8a796b]">Donation Number</span>
            <span className="font-bold text-[#4d433a]">
              {donation.donationNumber}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8a796b]">Seva</span>
            <span className="font-semibold text-[#4d433a]">
              {donation.sevaName}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8a796b]">Amount</span>
            <span className="font-bold text-[#641010]">
              ₹{Number(donation.amount).toLocaleString("en-IN")}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#8a796b]">Payment Status</span>
            <span className="font-bold text-emerald-700">SUCCESS</span>
          </div>
          {formattedDate && (
            <div className="flex justify-between">
              <span className="text-[#8a796b]">Date</span>
              <span className="font-medium text-[#4d433a]">
                {formattedDate}
              </span>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={handleReceipt}
            className="flex-1 rounded-xl bg-[#8c1717] px-5 py-3 text-sm font-bold text-white hover:bg-[#6c1111]"
          >
            Download Receipt
          </button>
          <button
            type="button"
            onClick={() => router.push("/my-donations")}
            className="flex-1 rounded-xl border border-[#eadbc5] px-5 py-3 text-sm font-semibold text-[#641010] hover:bg-[#fffaf0]"
          >
            View Donation History
          </button>
        </div>

        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          className="mt-4 text-xs font-semibold text-[#8a796b] hover:text-[#641010] hover:underline"
        >
          Return to Home
        </button>
      </div>
    </main>
  );
}
