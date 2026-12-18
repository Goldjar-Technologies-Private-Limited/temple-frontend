import { ApiResponse, PaginatedData } from "./prasad.model";

export type PaymentGateway = "CASHFREE";

export type PaymentEnvironment = "SANDBOX" | "PRODUCTION";

export type DonationPaymentStatus =
  | "SUCCESS"
  | "PENDING"
  | "FAILED"
  | "CANCELLED";

export type DonationFrequency =
  | "DAILY"
  | "WEEKLY"
  | "MONTHLY"
  | "QUARTERLY"
  | "YEARLY";

export interface CreateDonationPayload {
  sevaId: number;
  amount: number;
  donorName: string;
  donorPhone: string;
  donorEmail: string;
  panNumber?: string;
  notes?: string;
  currency: "INR";
  returnUrl: string;
  paymentGateway: PaymentGateway;
  isRecurring: boolean;
  frequency?: DonationFrequency;
}

export interface DonationRecord {
  id: number | null;
  donationNumber: string | null;
  sevaId: number;
  sevaName: string;
  sevaCategory: string;
  customerId: number;
  amount: number;
  donorName: string;
  donorEmail: string;
  donorPhone: string;
  panNumber?: string | null;
  notes?: string | null;
  paymentStatus: DonationPaymentStatus | string;
  paymentId?: number | null;
  merchantOrderId?: string | null;
  paymentSessionId?: string | null;
  gatewayOrderId?: string | null;
  paymentGateway?: PaymentGateway | string | null;
  paymentEnvironment?: PaymentEnvironment | string | null;
  paymentTransactionId?: string | null;
  paymentMethod?: string | null;
  bankReference?: string | null;
  failureReason?: string | null;
  paidAt?: string | null;
  createdAt: string;
  isRecurring?: boolean;
  subscriptionId?: number | null;
  subscriptionNumber?: string | null;
  subscriptionStatus?: string | null;
  frequency?: DonationFrequency | string | null;
  cycleNumber?: number | null;
  subscriptionSessionId?: string | null;
}

export interface SubscriptionRecord {
  id: number;
  subscriptionNumber: string;
  sevaId: number;
  sevaName: string;
  sevaCategory: string;
  customerId: number;
  amount: number;
  currency: string;
  frequency: DonationFrequency | string;
  intervalCount: number;
  maxCycles?: number | null;
  completedCycles: number;
  totalPaidAmount: number;
  donorName: string;
  donorEmail: string;
  donorPhone: string;
  panNumber?: string | null;
  notes?: string | null;
  status: string;
  gateway: PaymentGateway | string;
  environment: PaymentEnvironment | string;
  cfSubscriptionId?: string | null;
  planId?: string | null;
  subscriptionSessionId?: string | null;
  authorizationStatus?: string | null;
  paymentMethod?: string | null;
  returnUrl?: string | null;
  firstChargeAt?: string | null;
  nextScheduleDate?: string | null;
  lastChargedAt?: string | null;
  pausedAt?: string | null;
  cancelledAt?: string | null;
  failureReason?: string | null;
  createdAt: string;
  updatedAt: string;
  recentPayments?: DonationRecord[] | null;
}

export interface GetSubscriptionsParams {
  page?: number;
  size?: number;
  status?: string;
  frequency?: string;
  sevaId?: number | string;
}

export type SubscriptionStatus =
  | "INITIALIZED"
  | "BANK_APPROVAL_PENDING"
  | "ACTIVE"
  | "PAUSED"
  | "CANCELLED"
  | "COMPLETED"
  | "EXPIRED"
  | "FAILED";

export type AuthorizationStatus =
  | "INITIALIZED"
  | "PENDING"
  | "ACTIVE"
  | "FAILED"
  | "CANCELLED";

export type GetSubscriptionsResponse = ApiResponse<
  PaginatedData<SubscriptionRecord>
>;
export type GetSubscriptionByIdResponse = ApiResponse<SubscriptionRecord>;
export type VerifySubscriptionResponse = ApiResponse<SubscriptionRecord>;
export type PauseSubscriptionResponse = ApiResponse<SubscriptionRecord>;
export type ResumeSubscriptionResponse = ApiResponse<SubscriptionRecord>;
export type CancelSubscriptionResponse = ApiResponse<SubscriptionRecord>;

export interface GetDonationsParams {
  page?: number;
  size?: number;
  status?: string;
}

export type GetDonationsResponse = ApiResponse<PaginatedData<DonationRecord>>;
export type GetDonationByIdResponse = ApiResponse<DonationRecord>;
export type CreateDonationResponse = ApiResponse<DonationRecord>;
export type VerifyDonationResponse = ApiResponse<DonationRecord>;
