import { apiClient } from "@/lib/api";
import type { ReelsResponse } from "@/models/temple/reels.model";

export const reelsService = {
  getReels: async (page = 1, size = 10): Promise<ReelsResponse> => {
    return apiClient<ReelsResponse>(`/api/customer/reels?page=${page}&size=${size}`, {
      method: "GET",
    });
  },

  likeReel: async (id: number): Promise<boolean> => {
    const res = await apiClient<{ success: boolean }>(`/api/customer/reels/${id}/like`, {
      method: "POST",
    });
    return res.success;
  },

  unlikeReel: async (id: number): Promise<boolean> => {
    const res = await apiClient<{ success: boolean }>(`/api/customer/reels/${id}/unlike`, {
      method: "POST",
    });
    return res.success;
  },

  viewReel: async (id: number): Promise<boolean> => {
    const res = await apiClient<{ success: boolean }>(`/api/customer/reels/${id}/view`, {
      method: "POST",
    });
    return res.success;
  },
};
