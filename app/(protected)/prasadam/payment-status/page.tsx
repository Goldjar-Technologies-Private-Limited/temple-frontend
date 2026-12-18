"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import TempleLoader from "@/components/common/TempleLoader";
import { prasadOrderService } from "@/services/temple/order.service";
import type { PrasadOrderDetail } from "@/models/temple/order.model";
import {
  isValidDonationId,
  safeSessionStorageGet,
} from "@/utils/donationValidation";
import { validateVerifyPrasadOrderResponse } from "@/utils/prasadOrderValidation";

const MAX_POLL_ATTEMPTS = 5;
const POLL_INTERVAL_MS = 3000;

function PrasadPaymentStatusContent() {
  const router = useRouter();
  const params = useSearchParams();

  const [order, setOrder] = useState<PrasadOrderDetail | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<string>("PENDING");
  const [isLoading, setIsLoading] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pollExhausted, setPollExhausted] = useState(false);

  const pollCountRef = useRef(0);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const verifyInFlightRef = useRef(false);
  const requestSeqRef = useRef(0);

  const resolveOrderId = useCallback((): string | null => {
    const paramId = params.get("orderId");
    if (isValidDonationId(paramId)) return paramId.trim();
    const storedId = safeSessionStorageGet("pendingPrasadOrderId");
    if (isValidDonationId(storedId)) return storedId.trim();
    return null;
  }, [params]);

  const verifyStatus = useCallback(
    async (isManual = false) => {
      if (verifyInFlightRef.current) return;

      const orderId = resolveOrderId();
      if (!orderId) {
        if (isMountedRef.current) {
          setError("No valid Prasad order reference found to verify.");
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
        const res = await prasadOrderService.verifyOrder(orderId);
        if (!isMountedRef.current || currentSeq !== requestSeqRef.current) {
          return;
        }

        const { order: verifiedOrder, paymentStatus: nextStatus } =
          validateVerifyPrasadOrderResponse(res, orderId);

        setOrder(verifiedOrder);
        setPaymentStatus(nextStatus);
        setError(null);
        setIsLoading(false);
        setIsChecking(false);

        if (nextStatus === "SUCCESS") {
          window.dispatchEvent(new Event("prasadam-cart-updated"));
        } else if (nextStatus === "PENDING") {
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
            : "Failed to verify Prasad order payment status.",
        );
        setIsLoading(false);
        setIsChecking(false);
      } finally {
        verifyInFlightRef.current = false;
      }
    },
    [resolveOrderId],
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
        message="Verifying your Prasad order payment with the temple server..."
      />
    );
  }

  if (error || !order) {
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
            {error || "Could not verify your Prasad order payment."}
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => verifyStatus(true)}
              className="flex-1 rounded-xl border border-[#a71919] px-4 py-2.5 text-sm font-semibold text-[#a71919]"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => router.push("/my-orders")}
              className="flex-1 rounded-xl bg-[#a71919] px-4 py-2.5 text-sm font-semibold text-white"
            >
              My Orders
            </button>
          </div>
        </div>
      </main>
    );
  }

  const isSuccess = paymentStatus === "SUCCESS";
  const isFailed = paymentStatus === "FAILED" || paymentStatus === "CANCELLED";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#fffaf0] px-4 py-10 lg:pl-[92px]">
      <div className="w-full max-w-xl rounded-3xl border border-[#eadbc5] bg-white p-6 shadow-lg sm:p-8">
        <div className="text-center">
          <div
            className={`mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full text-2xl font-bold ${
              isSuccess
                ? "bg-green-50 text-green-600"
                : isFailed
                  ? "bg-red-50 text-red-600"
                  : "bg-amber-50 text-amber-600"
            }`}
          >
            {isSuccess ? "✓" : isFailed ? "!" : "⏳"}
          </div>
          <h1 className="text-xl font-bold text-[#641010] sm:text-2xl">
            {isSuccess
              ? "Prasad Order Payment Confirmed"
              : isFailed
                ? "Prasad Order Payment Failed"
                : "Payment Verification Pending"}
          </h1>
          <p className="mt-2 text-sm text-[#6f6256]">
            {isSuccess
              ? "Your Prasad order payment has been confirmed."
              : isFailed
                ? order.failureReason ||
                  "Your payment could not be completed. Please try again."
                : "We are confirming your payment with Cashfree. Please wait or refresh."}
          </p>
        </div>

        <div className="mt-6 space-y-2.5 rounded-2xl border border-[#f0e4d0] bg-[#fffdf9] p-4 text-sm">
          <div className="flex justify-between gap-4">
            <span className="text-[#8a8077]">Order Number</span>
            <span className="font-semibold text-[#3f342d]">
              {order.orderNumber}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#8a8077]">Payment Status</span>
            <span className="font-semibold text-[#641010]">
              {paymentStatus}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#8a8077]">Total Amount</span>
            <span className="font-semibold text-[#3f342d]">
              ₹{Number(order.totalAmount).toLocaleString("en-IN")}
            </span>
          </div>
          {order.paymentMethod && (
            <div className="flex justify-between gap-4">
              <span className="text-[#8a8077]">Payment Method</span>
              <span className="font-medium text-[#3f342d]">
                {order.paymentMethod}
              </span>
            </div>
          )}
          {order.deliveryAddress && (
            <div className="pt-2 border-t border-[#f0e4d0]">
              <span className="text-xs font-semibold text-[#8a8077]">
                Delivery Address
              </span>
              <p className="mt-1 text-xs text-[#3f342d]">
                {order.deliveryAddress.recipientName} •{" "}
                {order.deliveryAddress.phoneNumber}
                <br />
                {order.deliveryAddress.fullAddress},{" "}
                {order.deliveryAddress.city}, {order.deliveryAddress.state} -{" "}
                {order.deliveryAddress.pincode}
              </p>
            </div>
          )}
          {order.items && order.items.length > 0 && (
            <div className="pt-2 border-t border-[#f0e4d0]">
              <span className="text-xs font-semibold text-[#8a8077]">
                Order Items
              </span>
              <div className="mt-1.5 space-y-1">
                {order.items.map((item) => (
                  <div
                    key={item.itemId}
                    className="flex justify-between text-xs text-[#3f342d]"
                  >
                    <span>
                      {item.prasadName} × {item.quantity}
                    </span>
                    <span className="font-medium">
                      ₹{Number(item.totalPrice).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          {!isSuccess && !isFailed && (
            <button
              type="button"
              onClick={() => verifyStatus(true)}
              disabled={isChecking}
              className="flex-1 rounded-xl border border-[#a71919] px-4 py-2.5 text-sm font-semibold text-[#a71919] disabled:opacity-60"
            >
              {isChecking ? "Checking..." : "Refresh Status"}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              router.push(`/order-details/order/${order.orderId}`)
            }
            className="flex-1 rounded-xl bg-[#a71919] px-4 py-2.5 text-sm font-semibold text-white"
          >
            View Order Details
          </button>
          <button
            type="button"
            onClick={() => router.push("/my-orders")}
            className="flex-1 rounded-xl border border-[#d6c2a5] px-4 py-2.5 text-sm font-semibold text-[#4b4039]"
          >
            My Orders
          </button>
        </div>

        {pollExhausted && !isSuccess && !isFailed && (
          <p className="mt-3 text-center text-xs text-[#8a8077]">
            Payment is still pending. You can refresh above or check later in My
            Orders.
          </p>
        )}
      </div>
    </main>
  );
}

export default function PrasadPaymentStatusPage() {
  return (
    <Suspense
      fallback={
        <TempleLoader
          fullScreen
          message="Loading Prasad payment status..."
        />
      }
    >
      <PrasadPaymentStatusContent />
    </Suspense>
  );
}
