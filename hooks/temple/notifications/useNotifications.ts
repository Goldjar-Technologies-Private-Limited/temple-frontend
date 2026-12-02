import { useCallback, useEffect, useState } from "react";
import { notificationsService } from "@/services/temple/notifications.service";
import type { NotificationUpdate } from "@/models/temple/notifications.model";

export const useNotifications = (page = 1, size = 20) => {
  const [updates, setUpdates] = useState<NotificationUpdate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchUpdates = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await notificationsService.getUpdates({ page, size });
      setUpdates(Array.isArray(res?.data) ? res.data : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load notifications");
      setUpdates([]);
    } finally {
      setIsLoading(false);
    }
  }, [page, size]);

  useEffect(() => {
    fetchUpdates();
  }, [fetchUpdates]);

  return { updates, isLoading, error, refetch: fetchUpdates };
};
