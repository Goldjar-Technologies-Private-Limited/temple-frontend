"use client";

import { useState } from "react";
import { Bell, CalendarDays, Info } from "lucide-react";
import TempleLoader from "@/components/common/TempleLoader";
import { useNotifications } from "@/hooks/temple/notifications/useNotifications";
import type { NotificationUpdate } from "@/models/temple/notifications.model";
import PullToRefresh from "@/components/PullToRefresh";

function NotificationCard({
  notification,
  onSelect,
}: {
  notification: NotificationUpdate;
  onSelect: (item: NotificationUpdate) => void;
}) {
  const formattedDate = notification.createdAt
    ? new Date(notification.createdAt).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(notification)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(notification);
        }
      }}
      className="group relative cursor-pointer overflow-hidden rounded-2xl border border-[#eadbc5] bg-[#fffdf8] p-4 shadow-[0_6px_18px_rgba(74,42,16,0.04)] transition-all duration-200 hover:-translate-y-[2px] hover:border-[#d3b394] hover:shadow-[0_12px_28px_rgba(74,42,16,0.08)] sm:p-5"
    >
      <div className="flex items-start gap-3.5 sm:gap-4">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#fff0d9] text-[#a71919] sm:h-12 sm:w-12">
          <Info size={22} strokeWidth={1.7} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-sm font-bold text-[#4d433a] sm:text-base">
              {notification.title}
            </h2>
          </div>

          <p className="mt-1 text-xs leading-relaxed text-[#7c6f64] sm:text-sm line-clamp-2">
            {notification.shortDescription || notification.description}
          </p>

          {formattedDate && (
            <div className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-[#a39486]">
              <CalendarDays size={13} />
              <span>{formattedDate}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function NotificationsPage() {
  const { updates, isLoading, error, refetch } = useNotifications(1, 30);
  const [selectedUpdate, setSelectedUpdate] =
    useState<NotificationUpdate | null>(null);

  return (
    <PullToRefresh onRefresh={refetch}>
      <main className="relative min-h-[100dvh] overflow-x-hidden bg-[#fffaf1] pb-[105px] text-[#3d2922] lg:ml-[92px] lg:w-[calc(100%-92px)] lg:pb-12">
        {/* BACKGROUND DECORATION */}
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          <div className="absolute -right-32 top-20 h-60 w-60 rounded-full bg-[#b8893b]/5 blur-3xl sm:h-80 sm:w-80" />
          <div className="absolute -left-32 top-[45%] h-72 w-72 rounded-full bg-[#a71919]/5 blur-3xl sm:h-96 sm:w-96" />
        </div>

        {/* MAIN CONTENT */}
        <div className="relative mx-auto w-full max-w-[1400px] px-3 py-5 sm:px-5 sm:py-7 md:px-6 lg:px-8 lg:py-9 xl:px-10">
          <section className="mt-4 sm:mt-5">
            {isLoading ? (
              <TempleLoader message="Loading notifications..." />
            ) : error ? (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
                {error}
              </div>
            ) : updates.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[#eadbc5] bg-[#fffdf8] py-16 text-center">
                <Bell className="h-10 w-10 text-[#c99435]/60" />
                <p className="mt-3 text-sm font-medium text-[#6f6256]">
                  No notifications yet.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2 lg:gap-5">
                {updates.map((notification) => (
                  <NotificationCard
                    key={notification.id}
                    notification={notification}
                    onSelect={setSelectedUpdate}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        {/* DETAIL MODAL */}
        {selectedUpdate && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            onClick={() => setSelectedUpdate(null)}
          >
            <div
              className="w-full max-w-lg rounded-3xl border border-[#eadbc5] bg-[#fffdf8] p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-bold text-[#641010]">
                {selectedUpdate.title}
              </h3>
              <p className="mt-1 text-xs text-[#a39486]">
                {selectedUpdate.createdAt
                  ? new Date(selectedUpdate.createdAt).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : ""}
              </p>
              <div className="mt-4 max-h-[60vh] overflow-y-auto text-sm leading-relaxed text-[#4d433a] whitespace-pre-line">
                {selectedUpdate.description || selectedUpdate.shortDescription}
              </div>
              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedUpdate(null)}
                  className="rounded-xl bg-[#8c1717] px-5 py-2 text-sm font-semibold text-white hover:bg-[#6c1111]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </PullToRefresh>
  );
}
