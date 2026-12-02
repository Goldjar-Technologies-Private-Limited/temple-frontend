import { apiClient } from "@/lib/api";
import type {
  GetUpdatesParams,
  UpdatesResponse,
} from "@/models/temple/notifications.model";

export const notificationsService = {
  getUpdates: async ({
    page = 1,
    size = 20,
  }: GetUpdatesParams): Promise<UpdatesResponse> => {
    return apiClient<UpdatesResponse>(
      `/api/customer-website/updates?page=${page}&size=${size}`,
      {
        method: "GET",
      },
    );
  },
};
