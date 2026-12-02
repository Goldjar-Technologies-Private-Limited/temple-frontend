"use client";

import { useState, useEffect, useCallback } from "react";
import { donationService } from "@/services/temple/donation.service";
import {
  DonationRecord,
  CreateDonationPayload,
  GetDonationsParams,
} from "@/models/temple/donation.model";
import { PaginationMeta } from "@/models/temple/prasad.model";

export function useDonations(params?: GetDonationsParams) {
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDonations = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await donationService.getDonations(params);
      if (res && res.data) {
        setDonations(res.data.data || []);
        setPagination(res.data.pagination || null);
      } else {
        setDonations([]);
      }
    } catch (err: any) {
      console.error("Failed to fetch donations:", err);
      setError(err?.response?.data?.message || err?.message || "Failed to load donations");
    } finally {
      setIsLoading(false);
    }
  }, [params?.page, params?.size, params?.status]);

  useEffect(() => {
    fetchDonations();
  }, [fetchDonations]);

  const createDonation = async (payload: CreateDonationPayload): Promise<DonationRecord> => {
    const res = await donationService.createDonation(payload);
    if (!res.success || !res.data) {
      throw new Error(res.message || "Failed to process donation");
    }
    fetchDonations().catch(() => {});
    return res.data;
  };

  return {
    donations,
    pagination,
    isLoading,
    error,
    refetch: fetchDonations,
    createDonation,
  };
}

export function useDonationDetail(id: number | string | undefined | null) {
  const [donation, setDonation] = useState<DonationRecord | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDonation = useCallback(async () => {
    if (!id) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await donationService.getDonationById(id);
      if (res && res.data) {
        setDonation(res.data);
      } else {
        setDonation(null);
      }
    } catch (err: any) {
      console.error(`Failed to fetch donation #${id}:`, err);
      setError(err?.response?.data?.message || err?.message || "Failed to load donation details");
      setDonation(null);
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchDonation();
  }, [fetchDonation]);

  return {
    donation,
    isLoading,
    error,
    refetch: fetchDonation,
  };
}
