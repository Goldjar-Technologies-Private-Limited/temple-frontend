import { ApiResponse, PaginatedData } from "./prasad.model";

export type PaymentGateway = "CASHFREE";

export type PaymentEnvironment = "SANDBOX" | "PRODUCTION";

export type DonationPaymentStatus =
  | "SUCCESS"
  | "PENDING"
  | "FAILED"
  | "CANCELLED";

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
}

export interface DonationRecord {
  id: number;
  donationNumber: string;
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
}

export interface GetDonationsParams {
  page?: number;
  size?: number;
  status?: string;
}

export type GetDonationsResponse = ApiResponse<PaginatedData<DonationRecord>>;
export type GetDonationByIdResponse = ApiResponse<DonationRecord>;
export type CreateDonationResponse = ApiResponse<DonationRecord>;
export type VerifyDonationResponse = ApiResponse<DonationRecord>;
