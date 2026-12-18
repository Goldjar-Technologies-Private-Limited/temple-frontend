import { getCashfreeConfig, type CashfreeBackendEnvironment } from "@/config/cashfree.config";
import type {
  PrasadOrderDetail,
  PrasadPaymentStatus,
  VerifyPrasadOrderResponse,
} from "@/models/temple/order.model";

const KNOWN_PAYMENT_STATUSES = new Set<PrasadPaymentStatus>([
  "SUCCESS",
  "PENDING",
  "FAILED",
  "CANCELLED",
]);

export function validateCreatePrasadOrderResult(
  order: PrasadOrderDetail | null | undefined,
  expectedEnvironment: CashfreeBackendEnvironment = getCashfreeConfig()
    .expectedBackendEnvironment,
): PrasadOrderDetail {
  if (!order || typeof order !== "object") {
    throw new Error("Invalid Prasad order response from server.");
  }

  if (
    typeof order.orderId !== "number" ||
    !Number.isFinite(order.orderId) ||
    order.orderId <= 0 ||
    typeof order.orderNumber !== "string" ||
    !order.orderNumber.trim()
  ) {
    throw new Error("Invalid Prasad order details returned by server.");
  }

  if (order.paymentGateway !== "CASHFREE") {
    throw new Error("Unsupported payment gateway returned by server.");
  }

  if (order.paymentEnvironment !== expectedEnvironment) {
    throw new Error(
      `Payment environment mismatch: expected ${expectedEnvironment}, got ${order.paymentEnvironment ?? "UNKNOWN"}.`,
    );
  }

  if (
    typeof order.paymentSessionId !== "string" ||
    !order.paymentSessionId.trim()
  ) {
    throw new Error("Missing Cashfree payment session ID.");
  }

  return order;
}

export function validateVerifyPrasadOrderResponse(
  res: VerifyPrasadOrderResponse | null | undefined,
  expectedOrderId: string,
): { order: PrasadOrderDetail; paymentStatus: PrasadPaymentStatus | "UNKNOWN" } {
  if (!res || typeof res !== "object" || !res.success || !res.data) {
    throw new Error(res?.message || "Unable to verify Prasad order payment.");
  }

  const order = res.data;
  if (String(order.orderId) !== String(expectedOrderId)) {
    throw new Error("Verified Prasad order ID does not match requested order.");
  }

  const statusUpper = String(order.paymentStatus || "").toUpperCase();
  const paymentStatus = KNOWN_PAYMENT_STATUSES.has(
    statusUpper as PrasadPaymentStatus,
  )
    ? (statusUpper as PrasadPaymentStatus)
    : "UNKNOWN";

  return { order, paymentStatus };
}
