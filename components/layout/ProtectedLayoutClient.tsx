"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import CommonHeader from "@/components/layout/CommonHeader";
import MainNavigation from "@/components/navigation/MainNavigation";
import { authService } from "@/services/auth/auth.service";
import TempleLoader from "@/components/common/TempleLoader";

export default function ProtectedLayoutClient({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      setIsAuthorized(false);
      router.replace(`/login?from=${encodeURIComponent(pathname)}`);
    } else {
      setIsAuthorized(true);
    }
  }, [pathname, router]);

  if (isAuthorized === null || !isAuthorized) {
    return <TempleLoader fullScreen />;
  }

  const shouldShowHeader = pathname !== "/dashboard" && pathname !== "/reels";

  return (
    <>
      {shouldShowHeader && <CommonHeader />}
      {children}
      <MainNavigation />
    </>
  );
}
