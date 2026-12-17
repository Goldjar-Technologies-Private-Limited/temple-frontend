"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  HeartHandshake,
  Gift,
  Play,
  Utensils,
  Grid2X2,
  Video,
  Heart,
  Clock,
  CalendarDays,
  PanelLeft,
} from "lucide-react";
import { GiCow } from "react-icons/gi";
import { useLanguage } from "@/contexts/LanguageProvider";
import HomeHeader from "@/components/Header";
import ProfileDrawer from "@/components/navigation/ProfileDrawer";
import { useDarshanTimings } from "@/hooks/temple/darshan-timings/useDarshanTimings";
import { parseTimeParts } from "@/utils/time";
import {
  ACTION_ITEMS,
  type DashboardActionItem as ActionItem,
} from "@/data/dashboard";

interface DisplayDarshan {
  title: string;
  hour: number;
  minute: number;
  endHour?: number;
  endMinute?: number;
  image: string;
  isOpenNow?: boolean;
}

/* =========================================================
   ICONS
========================================================= */

const iconMap = {
  headset: Video,
  seva: HeartHandshake,
  cow: GiCow,
  gift: Gift,
  play: Play,
  food: Utensils,
  grid: Grid2X2,
  darshan: Heart,
  watch: Clock,
  more: PanelLeft,
  event: CalendarDays,
};

/* =========================================================
   HELPERS
========================================================= */

function getMinutesFromMidnight(hour: number, minute: number) {
  return hour * 60 + minute;
}

function resolveActiveOrNextDarshan(
  items: DisplayDarshan[],
  currentTime: Date | null,
): DisplayDarshan {
  if (!items.length) {
    return {
      title: "Mangala",
      hour: 5,
      minute: 30,
      image: "/images/fallback.png",
    };
  }

  if (!currentTime) {
    return items[0];
  }

  const currentMinutes = currentTime.getHours() * 60 + currentTime.getMinutes();

  // 1. Check if a darshan is currently open/live
  const openNow = items.find((item) => {
    const start = getMinutesFromMidnight(item.hour, item.minute);
    const end =
      item.endHour !== undefined && item.endMinute !== undefined
        ? getMinutesFromMidnight(item.endHour, item.endMinute)
        : start + 30;
    return currentMinutes >= start && currentMinutes < end;
  });

  if (openNow) {
    return { ...openNow, isOpenNow: true };
  }

  // 2. Otherwise find the upcoming darshan today
  const next = items.find(
    (item) => getMinutesFromMidnight(item.hour, item.minute) > currentMinutes,
  );

  return next
    ? { ...next, isOpenNow: false }
    : { ...items[0], isOpenNow: false };
}

function getCountdown(
  darshan: DisplayDarshan,
  currentTime: Date | null,
): string {
  if (!currentTime) {
    return "--:--:--";
  }

  if (darshan.isOpenNow) {
    // If open now and we have end time, countdown until it ends
    if (darshan.endHour !== undefined && darshan.endMinute !== undefined) {
      const endTarget = new Date(currentTime);
      endTarget.setHours(darshan.endHour, darshan.endMinute, 0, 0);
      const totalSeconds = Math.max(
        0,
        Math.floor((endTarget.getTime() - currentTime.getTime()) / 1000),
      );
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      return [hours, minutes, seconds]
        .map((value) => String(value).padStart(2, "0"))
        .join(":");
    }
    return "LIVE";
  }

  const target = new Date(currentTime);
  target.setHours(darshan.hour, darshan.minute, 0, 0);

  const currentMinutes = currentTime.getHours() * 60 + currentTime.getMinutes();
  const darshanMinutes = getMinutesFromMidnight(darshan.hour, darshan.minute);

  if (darshanMinutes <= currentMinutes) {
    target.setDate(target.getDate() + 1);
  }

  const totalSeconds = Math.max(
    0,
    Math.floor((target.getTime() - currentTime.getTime()) / 1000),
  );

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

/* =========================================================
   DASHBOARD
========================================================= */

export default function Dashboard() {
  const router = useRouter();
  const { t } = useLanguage();

  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  const [isProfileDrawerOpen, setIsProfileDrawerOpen] = useState(false);

  // Dynamic API darshan timings
  const { data: apiDarshanData } = useDarshanTimings();

  /* =======================================================
     RESOLVE DARSHAN TIMINGS (API with fallback)
  ======================================================= */
  const darshanList = useMemo<DisplayDarshan[]>(() => {
    if (apiDarshanData && apiDarshanData.length > 0) {
      return apiDarshanData.map((item) => {
        const startParts = parseTimeParts(item.startTime);
        const endParts = item.endTime
          ? parseTimeParts(item.endTime)
          : undefined;
        return {
          title: item.title,
          hour: startParts.hour,
          minute: startParts.minute,
          endHour: endParts?.hour,
          endMinute: endParts?.minute,
          image: item.imageUrl || "/images/fallback.png",
        };
      });
    }

    return [];
  }, [apiDarshanData]);

  /* =======================================================
     LIVE CLOCK
  ======================================================= */

  useEffect(() => {
    const updateTime = () => {
      setCurrentTime(new Date());
    };

    updateTime();

    const timer = window.setInterval(updateTime, 1000);

    return () => window.clearInterval(timer);
  }, []);

  /* =======================================================
     ACTIVE / NEXT DARSHAN
  ======================================================= */

  const activeOrNextDarshan = useMemo(() => {
    return resolveActiveOrNextDarshan(darshanList, currentTime);
  }, [darshanList, currentTime]);

  const countdown = getCountdown(activeOrNextDarshan, currentTime);

  /* =======================================================
     CURRENT TIME
  ======================================================= */

  const formattedTime = currentTime
    ? currentTime.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      })
    : "--:--:--";

  /* =======================================================
     ACTION HANDLER
  ======================================================= */

  const handleAction = (item: ActionItem) => {
    if (item.key === "more") {
      setIsProfileDrawerOpen(true);
      return;
    }

    if (item.route) {
      router.push(item.route);
    }
  };
  const toTitleCase = (text: string = "") => {
    return text.toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
  };

  /* =======================================================
     UI
  ======================================================= */

  return (
    <main className="min-h-dvh w-full bg-[#fffaf0] pb-[84px] pt-[calc(76px+var(--safe-top))] text-[#40372f] sm:pt-[calc(82px+var(--safe-top))] lg:ml-[92px] lg:w-[calc(100%-92px)] lg:pb-10">
      {/* FIXED TOP HEADER CONTAINER */}
      <div
        className="fixed inset-x-0 top-0 z-50 bg-[#fffaf0]/95 backdrop-blur-md lg:left-[92px]"
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        <div className="mx-auto w-full max-w-[1800px] px-3 sm:px-5 md:px-6 lg:px-8 xl:px-10 2xl:px-12">
          <HomeHeader />
        </div>
      </div>

      {/* SCROLLABLE MAIN CONTENT */}
      <div className="mx-auto w-full max-w-[1800px] px-3 sm:px-5 md:px-6 lg:px-8 xl:px-10 2xl:px-12">
        {/* LIVE DARSHAN */}
        <button
          type="button"
          onClick={() => router.push("/live-darshan")}
          className="relative isolate mt-3 block h-[190px] w-full overflow-hidden rounded-xl bg-[#e8d8bc] p-0 text-left shadow-[0_5px_18px_rgba(86,47,20,0.08)] sm:h-[260px] sm:rounded-2xl md:h-[320px] lg:mt-4 lg:h-[clamp(330px,35vw,510px)] lg:rounded-[20px]"
        >
          <img
            src="/images/haveli.jpg"
            alt="Shri Govardhannath Haveli"
            fetchPriority="high"
            className="absolute inset-0 block h-full w-full object-cover object-center"
          />

          <div className="absolute inset-x-0 bottom-0 flex min-h-[55px] items-end justify-between gap-3 bg-[linear-gradient(to_bottom,transparent_0%,rgba(70,15,12,0.40)_25%,rgba(132,19,19,0.96)_100%)] px-3 pb-3 pt-7 text-white sm:px-4 lg:min-h-[90px] lg:px-6 lg:pb-5 lg:pt-10">
            <strong className="text-[13px] sm:text-base lg:text-xl">
              🙏 {t("liveDarshanNow")}
            </strong>

            <span className="shrink-0 rounded-md bg-[#b51212] px-2 py-1 text-[9px] font-bold sm:text-[10px] lg:px-3 lg:py-1.5 lg:text-xs">
              • {t("live")}
            </span>
          </div>
        </button>

        {/* NEXT / ACTIVE DARSHAN */}
        <section className="mt-3 flex min-h-[110px] w-full items-center justify-between gap-2 rounded-xl border border-[#eadbc5] bg-[#fffdf8] px-3 py-3 shadow-[0_2px_8px_rgba(100,60,10,0.03)] sm:gap-4 sm:px-4 md:px-5 md:py-4 lg:mt-4 lg:min-h-[145px] lg:px-6 lg:py-5 xl:min-h-[155px]">
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-[#d8bd83] bg-[#fff8e9] p-[3px] shadow-[0_3px_10px_rgba(100,60,10,0.10)] sm:h-14 sm:w-14 md:h-16 md:w-16 lg:h-[72px] lg:w-[72px] xl:h-[78px] xl:w-[78px]">
              <img
                src={activeOrNextDarshan.image || "/images/fallback.png"}
                alt={activeOrNextDarshan.title}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = "/images/fallback.png";
                }}
                className="h-full w-full rounded-full object-cover object-center"
              />
            </div>

            <div className="min-w-0">
              <div className="mb-1 flex items-center gap-2">
                <h2 className="text-base font-bold text-[#641010] sm:text-lg lg:text-[22px]">
                  {activeOrNextDarshan.isOpenNow
                    ? t("liveDarshanNow")
                    : t("nextDarshan")}
                </h2>
                {activeOrNextDarshan.isOpenNow && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                    LIVE
                  </span>
                )}
              </div>

              <strong className="block truncate text-xs sm:text-sm lg:text-base">
                {toTitleCase(activeOrNextDarshan.title)}
              </strong>

              <span className="mt-1 block text-[9px] text-[#81766d] sm:text-[10px] lg:text-xs">
                {t("today")}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end justify-center gap-1 whitespace-nowrap text-right sm:gap-1.5 lg:gap-2">
            <span className="text-[9px] font-medium text-[#81766d] sm:text-[10px] lg:text-xs">
              {formattedTime}
            </span>

            <span
              className={`rounded px-2 py-1 text-[11px] font-bold tracking-wide sm:px-2.5 sm:text-[13px] lg:px-3 lg:py-1.5 lg:text-base ${
                activeOrNextDarshan.isOpenNow
                  ? "bg-[#e8f5e9] text-[#2e7d32]"
                  : "bg-[#dff0df] text-[#47784e]"
              }`}
            >
              {countdown}
            </span>

            <button
              type="button"
              onClick={() => router.push("/darshan-timings")}
              className="whitespace-nowrap border-0 bg-transparent p-0 text-[9px] font-semibold text-[#a71919] hover:underline sm:text-[10px] lg:text-xs"
            >
              {t("viewSchedule")} ›
            </button>
          </div>
        </section>

        {/* ACTION CARDS */}
        <section className="mt-3 grid w-full grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-3 md:gap-4 lg:mt-5 lg:gap-4 xl:gap-5">
          {ACTION_ITEMS.map((item) => {
            const IconComponent = iconMap[item.icon];

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleAction(item)}
                className="group relative flex h-[88px] min-w-0 flex-col items-center justify-center rounded-xl border border-[#efdfc9] bg-[#fffdf9] px-2 py-2 text-[#a71919] shadow-[0_2px_8px_rgba(100,60,10,0.04)] transition-all duration-200 active:scale-[0.97] sm:h-[100px] md:h-[110px] lg:h-[120px] lg:rounded-[14px] lg:hover:-translate-y-1 lg:hover:border-[#d7b879] lg:hover:shadow-[0_10px_25px_rgba(90,50,20,0.10)] xl:h-[128px]"
              >
                <span className="grid h-8 place-items-center transition-transform duration-200 group-hover:scale-110 lg:h-9">
                  <IconComponent size={25} strokeWidth={1.8} />
                </span>

                <span className="mt-1.5 min-w-0 text-center text-[10px] leading-[1.3] text-[#4d453e] sm:text-[11px] lg:mt-2 lg:text-xs">
                  <strong className="block font-semibold">
                    {t(item.labels[0])}
                  </strong>

                  {item.labels[1] && (
                    <strong className="block font-semibold">
                      {t(item.labels[1])}
                    </strong>
                  )}
                </span>
              </button>
            );
          })}
        </section>

        {/* DECORATION */}
        <div className="flex h-12 items-center justify-center overflow-hidden text-[24px] tracking-[6px] text-[#c99435] opacity-30 lg:h-16 lg:text-[30px]">
          ❧ ❧ ❧ ❧ ❧
        </div>
      </div>

      {/* PROFILE DRAWER */}
      {isProfileDrawerOpen && (
        <ProfileDrawer onClose={() => setIsProfileDrawerOpen(false)} />
      )}
    </main>
  );
}
