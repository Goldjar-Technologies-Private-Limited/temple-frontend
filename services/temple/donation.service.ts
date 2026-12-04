import { apiClient } from "@/lib/api";
import {
  CreateDonationPayload,
  CreateDonationResponse,
  GetDonationByIdResponse,
  GetDonationsParams,
  GetDonationsResponse,
  VerifyDonationResponse,
} from "@/models/temple/donation.model";

const BASE_URL = "/api/customer/temple/seva/donations";

export const donationService = {
  /**
   * Create / Process a new donation
   */
  async createDonation(
    payload: CreateDonationPayload,
  ): Promise<CreateDonationResponse> {
    return apiClient<CreateDonationResponse>(BASE_URL, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  /**
   * Get user's donations list with optional pagination and status filter
   */
  async getDonations(
    params?: GetDonationsParams,
  ): Promise<GetDonationsResponse> {
    const searchParams = new URLSearchParams();
    if (params?.page !== undefined)
      searchParams.set("page", String(params.page));
    if (params?.size !== undefined)
      searchParams.set("size", String(params.size));
    if (params?.status) searchParams.set("status", params.status);

    const query = searchParams.toString();
    const endpoint = query ? `${BASE_URL}?${query}` : BASE_URL;
    return apiClient<GetDonationsResponse>(endpoint);
  },

  /**
   * Get donation receipt details by donation ID
   */
  async getDonationById(id: number | string): Promise<GetDonationByIdResponse> {
    return apiClient<GetDonationByIdResponse>(`${BASE_URL}/${id}`);
  },

  /**
   * Verify donation payment status with backend
   */
  async verifyDonation(id: number | string): Promise<VerifyDonationResponse> {
    return apiClient<VerifyDonationResponse>(`${BASE_URL}/${id}/verify`, {
      method: "POST",
    });
  },
};
