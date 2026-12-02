import { ApiResponse, PaginatedData } from "./prasad.model";

export type DonationPaymentStatus =
  | "SUCCESS"
  | "PENDING"
  | "FAILED"
  | "CANCELLED";

export interface CreateDonationPayload {
  sevaId: number;
  amount: number;
  donorName: string;
  donorEmail: string;
  donorPhone: string;
  panNumber?: string;
  notes?: string;
  paymentStatus: DonationPaymentStatus | string;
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
  paymentGateway?: string | null;
  paymentTransactionId?: string | null;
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
