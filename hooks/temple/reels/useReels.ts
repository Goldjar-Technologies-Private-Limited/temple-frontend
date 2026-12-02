import { useCallback, useEffect, useState } from "react";
import { reelsService } from "@/services/temple/reels.service";
import type { ReelsResponse } from "@/models/temple/reels.model";

export const useReels = (page = 1, size = 10) => {
  const [data, setData] = useState<ReelsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const fetchReels = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await reelsService.getReels(page, size);
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [page, size]);

  useEffect(() => {
    fetchReels();
  }, [fetchReels]);

  return { data, isLoading, error, refetch: fetchReels };
};
