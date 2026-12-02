import { Suspense } from "react";
import PaymentSuccessClient from "./_components/PaymentSuccessClient";
import TempleLoader from "@/components/common/TempleLoader";

export default function Page() {
  return (
    <Suspense fallback={<TempleLoader fullScreen />}>
      <PaymentSuccessClient />
    </Suspense>
  );
}
