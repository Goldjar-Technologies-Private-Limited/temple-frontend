"use client";

import { useCallback, useEffect, useState } from "react";
import { donationService } from "@/services/temple/donation.service";
import type { SubscriptionRecord } from "@/models/temple/donation.model";
import type { PaginationMeta } from "@/models/temple/prasad.model";

function formatCurrency(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getStatusBadgeClass(status: string): string {
  switch (status.toUpperCase()) {
    case "ACTIVE":
      return "bg-green-50 text-green-700 border-green-200";
    case "PAUSED":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "INITIALIZED":
    case "BANK_APPROVAL_PENDING":
    case "PENDING":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "CANCELLED":
    case "FAILED":
    case "EXPIRED":
      return "bg-red-50 text-red-700 border-red-200";
    default:
      return "bg-stone-100 text-stone-700 border-stone-200";
  }
}

export default function SubscriptionManagementSection() {
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedSub, setSelectedSub] = useState<SubscriptionRecord | null>(
    null,
  );
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [actionInFlightId, setActionInFlightId] = useState<number | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const fetchSubscriptions = useCallback(async (targetPage: number) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await donationService.getSubscriptions({
        page: targetPage,
        size: 10,
      });
      if (res?.success && res.data) {
        setSubscriptions(res.data.data || []);
        setPagination(res.data.pagination || null);
      } else {
        setSubscriptions([]);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load recurring subscriptions.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSubscriptions(page);
  }, [fetchSubscriptions, page]);

  const handleViewDetails = async (id: number) => {
    setIsLoadingDetail(true);
    setFeedback(null);
    try {
      const res = await donationService.getSubscriptionById(id);
      if (res?.success && res.data) {
        setSelectedSub(res.data);
      }
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to load subscription details.",
      });
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleAction = async (
    id: number,
    action: "pause" | "resume" | "cancel",
  ) => {
    if (actionInFlightId !== null) return;
    setActionInFlightId(id);
    setFeedback(null);

    try {
      const res =
        action === "pause"
          ? await donationService.pauseSubscription(id)
          : action === "resume"
            ? await donationService.resumeSubscription(id)
            : await donationService.cancelSubscription(id);

      if (!res?.success || !res.data) {
        throw new Error(res?.message || `Failed to ${action} subscription.`);
      }

      setFeedback({
        type: "success",
        message: res.message || `Subscription ${action}d successfully.`,
      });
      setConfirmCancelId(null);

      await fetchSubscriptions(page);
      if (selectedSub?.id === id) {
        await handleViewDetails(id);
      }
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : `Unable to ${action} subscription.`,
      });
    } finally {
      setActionInFlightId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-[#eadbc5] bg-white p-8 text-center text-sm text-[#7a6d61]">
        Loading recurring donations...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
        <p className="text-sm text-red-700">{error}</p>
        <button
          type="button"
          onClick={() => fetchSubscriptions(page)}
          className="mt-3 rounded-lg bg-[#a71919] px-4 py-2 text-xs font-semibold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  if (subscriptions.length === 0) {
    return (
      <div className="rounded-2xl border border-[#eadbc5] bg-white p-8 text-center">
        <p className="text-base font-semibold text-[#641010]">
          No Recurring Donations Yet
        </p>
        <p className="mt-1 text-sm text-[#7a6d61]">
          You have not set up any recurring seva subscriptions.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-green-200 bg-green-50 text-green-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid gap-4">
        {subscriptions.map((sub) => {
          const statusUpper = String(sub.status || "UNKNOWN").toUpperCase();
          const authUpper = String(
            sub.authorizationStatus || "PENDING",
          ).toUpperCase();
          const isBusy = actionInFlightId === sub.id;

          return (
            <div
              key={sub.id}
              className="rounded-2xl border border-[#eadbc5] bg-white p-4 shadow-sm sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-serif text-base font-bold text-[#641010]">
                      {sub.sevaName}
                    </h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(statusUpper)}`}
                    >
                      {statusUpper}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#7a6d61]">
                    {sub.subscriptionNumber} • {sub.sevaCategory}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-base font-bold text-[#3f342d]">
                    {formatCurrency(sub.amount)}
                  </p>
                  <p className="text-xs text-[#7a6d61]">{sub.frequency}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[#fffaf1] p-3 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-[#8a8077]">Authorization</span>
                  <p className="mt-0.5 font-semibold text-[#3f342d]">
                    {authUpper}
                  </p>
                </div>
                <div>
                  <span className="text-[#8a8077]">Completed Cycles</span>
                  <p className="mt-0.5 font-semibold text-[#3f342d]">
                    {sub.completedCycles}
                  </p>
                </div>
                <div>
                  <span className="text-[#8a8077]">Total Paid</span>
                  <p className="mt-0.5 font-semibold text-[#3f342d]">
                    {formatCurrency(sub.totalPaidAmount)}
                  </p>
                </div>
                <div>
                  <span className="text-[#8a8077]">Next Scheduled</span>
                  <p className="mt-0.5 font-semibold text-[#3f342d]">
                    {formatDate(sub.nextScheduleDate)}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleViewDetails(sub.id)}
                  disabled={isLoadingDetail}
                  className="rounded-lg border border-[#d6c2a5] px-3 py-1.5 text-xs font-semibold text-[#4b4039] hover:bg-[#fff8ec]"
                >
                  View Details
                </button>

                {statusUpper === "ACTIVE" && (
                  <button
                    type="button"
                    onClick={() => handleAction(sub.id, "pause")}
                    disabled={isBusy}
                    className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                  >
                    {isBusy ? "Processing..." : "Pause"}
                  </button>
                )}

                {statusUpper === "PAUSED" && (
                  <button
                    type="button"
                    onClick={() => handleAction(sub.id, "resume")}
                    disabled={isBusy}
                    className="rounded-lg border border-green-300 bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-800 hover:bg-green-100 disabled:opacity-60"
                  >
                    {isBusy ? "Processing..." : "Resume"}
                  </button>
                )}

                {(statusUpper === "ACTIVE" || statusUpper === "PAUSED") &&
                  (confirmCancelId === sub.id ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAction(sub.id, "cancel")}
                        disabled={isBusy}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        {isBusy ? "Cancelling..." : "Confirm Cancel"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(null)}
                        disabled={isBusy}
                        className="rounded-lg border border-[#d6c2a5] px-2.5 py-1.5 text-xs text-[#6f6256]"
                      >
                        Keep
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelId(sub.id)}
                      disabled={isBusy}
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  ))}
              </div>
            </div>
          );
        })}
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-[#6f6256]">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-[#eadbc5] bg-white px-3 py-1.5 font-semibold disabled:opacity-50"
          >
            Previous
          </button>
          <span>
            Page {pagination.currentPage} of {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-[#eadbc5] bg-white px-3 py-1.5 font-semibold disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}

      {selectedSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#eadbc5] bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-serif text-lg font-bold text-[#641010]">
                  {selectedSub.sevaName}
                </h4>
                <p className="text-xs text-[#7a6d61]">
                  {selectedSub.subscriptionNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSub(null)}
                className="rounded-lg border border-[#eadbc5] px-2.5 py-1 text-xs font-semibold text-[#6f6256]"
              >
                Close
              </button>
            </div>

            <div className="mt-4 space-y-2 rounded-xl bg-[#fffaf1] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-[#8a8077]">Status</span>
                <span className="font-semibold text-[#3f342d]">
                  {selectedSub.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8a8077]">Authorization</span>
                <span className="font-semibold text-[#3f342d]">
                  {selectedSub.authorizationStatus || "PENDING"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8a8077]">Amount</span>
                <span className="font-semibold text-[#3f342d]">
                  {formatCurrency(selectedSub.amount)} ({selectedSub.frequency})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8a8077]">Payment Method</span>
                <span className="font-medium text-[#3f342d]">
                  {selectedSub.paymentMethod || "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8a8077]">Next Scheduled Date</span>
                <span className="font-medium text-[#3f342d]">
                  {formatDate(selectedSub.nextScheduleDate)}
                </span>
              </div>
            </div>

            <div className="mt-4">
              <h5 className="text-xs font-bold uppercase tracking-wide text-[#641010]">
                Recent Payments
              </h5>
              {!selectedSub.recentPayments ||
              selectedSub.recentPayments.length === 0 ? (
                <p className="mt-2 text-xs text-[#8a8077]">
                  No recurring payments collected yet.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {selectedSub.recentPayments.map((pay, idx) => (
                    <div
                      key={pay.id ?? idx}
                      className="flex items-center justify-between rounded-lg border border-[#f0e4d0] px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#3f342d]">
                          {pay.donationNumber || `Cycle #${pay.cycleNumber ?? idx + 1}`}
                        </p>
                        <p className="text-[#8a8077]">
                          {formatDate(pay.paidAt || pay.createdAt)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-[#3f342d]">
                          {formatCurrency(pay.amount)}
                        </p>
                        <p className="text-[#8a8077]">{pay.paymentStatus}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
