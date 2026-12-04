"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { generateDonationReceipt } from "@/utils/donationReceipt";
import { donationService } from "@/services/temple/donation.service";
import type { DonationRecord } from "@/models/temple/donation.model";
import TempleLoader from "@/components/common/TempleLoader";
import {
  isValidDonationId,
  isReceiptEligible,
  resolveNextPaymentStatus,
  safeSessionStorageGet,
  validateVerifyDonationResponse,
} from "@/utils/donationValidation";

const MAX_POLL_ATTEMPTS = 5;
const POLL_INTERVAL_MS = 3000;

export default function PaymentSuccessClient() {
  const router = useRouter();
  const params = useSearchParams();

  const [donation, setDonation] = useState<DonationRecord | null>(null);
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

  const verifyStatus = useCallback(
    async (isManual = false) => {
      if (verifyInFlightRef.current) return;

      const donationId = resolveDonationId();
      if (!donationId) {
        if (isMountedRef.current) {
          setError("No valid donation reference found to verify.");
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
        const res = await donationService.verifyDonation(donationId);
        if (!isMountedRef.current || currentSeq !== requestSeqRef.current) {
          return;
        }

        const { record, status } = validateVerifyDonationResponse(
          res,
          donationId,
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
    [resolveDonationId],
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
      id: donation.id,
      donationNumber: donation.donationNumber,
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
