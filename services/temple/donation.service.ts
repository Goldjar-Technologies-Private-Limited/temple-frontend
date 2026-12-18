import { apiClient } from "@/lib/api";
import {
  CancelSubscriptionResponse,
  CreateDonationPayload,
  CreateDonationResponse,
  GetDonationByIdResponse,
  GetDonationsParams,
  GetDonationsResponse,
  GetSubscriptionByIdResponse,
  GetSubscriptionsParams,
  GetSubscriptionsResponse,
  PauseSubscriptionResponse,
  ResumeSubscriptionResponse,
  VerifyDonationResponse,
  VerifySubscriptionResponse,
} from "@/models/temple/donation.model";

const BASE_URL = "/api/customer/temple/seva/donations";
const SUBSCRIPTIONS_URL = "/api/customer/temple/seva/subscriptions";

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

  /**
   * Get user's recurring seva subscriptions list
   */
  async getSubscriptions(
    params?: GetSubscriptionsParams,
  ): Promise<GetSubscriptionsResponse> {
    const searchParams = new URLSearchParams();
    if (params?.page !== undefined)
      searchParams.set("page", String(params.page));
    if (params?.size !== undefined)
      searchParams.set("size", String(params.size));
    if (params?.status) searchParams.set("status", params.status);
    if (params?.frequency) searchParams.set("frequency", params.frequency);
    if (params?.sevaId !== undefined)
      searchParams.set("sevaId", String(params.sevaId));

    const query = searchParams.toString();
    const endpoint = query
      ? `${SUBSCRIPTIONS_URL}?${query}`
      : SUBSCRIPTIONS_URL;
    return apiClient<GetSubscriptionsResponse>(endpoint);
  },

  /**
   * Get recurring seva subscription details by ID
   */
  async getSubscriptionById(
    id: number | string,
  ): Promise<GetSubscriptionByIdResponse> {
    return apiClient<GetSubscriptionByIdResponse>(`${SUBSCRIPTIONS_URL}/${id}`);
  },

  /**
   * Verify/sync recurring seva subscription status with backend
   */
  async verifySubscription(
    id: number | string,
  ): Promise<VerifySubscriptionResponse> {
    return apiClient<VerifySubscriptionResponse>(
      `${SUBSCRIPTIONS_URL}/${id}/verify`,
      {
        method: "POST",
      },
    );
  },

  /**
   * Pause an active recurring seva subscription
   */
  async pauseSubscription(
    id: number | string,
  ): Promise<PauseSubscriptionResponse> {
    return apiClient<PauseSubscriptionResponse>(
      `${SUBSCRIPTIONS_URL}/${id}/pause`,
      {
        method: "POST",
      },
    );
  },

  /**
   * Resume a paused recurring seva subscription
   */
  async resumeSubscription(
    id: number | string,
  ): Promise<ResumeSubscriptionResponse> {
    return apiClient<ResumeSubscriptionResponse>(
      `${SUBSCRIPTIONS_URL}/${id}/resume`,
      {
        method: "POST",
      },
    );
  },

  /**
   * Cancel a recurring seva subscription
   */
  async cancelSubscription(
    id: number | string,
  ): Promise<CancelSubscriptionResponse> {
    return apiClient<CancelSubscriptionResponse>(
      `${SUBSCRIPTIONS_URL}/${id}/cancel`,
      {
        method: "POST",
      },
    );
  },
};
