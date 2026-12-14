import axios, { type AxiosRequestConfig, type Method } from "axios";
import { authService } from "@/services/auth/auth.service";
import { Capacitor } from "@capacitor/core";

/**
 * Resolves API Base URL for Temple Customer Frontend based on NEXT_PUBLIC_ENV
 */
export const getApiBaseUrl = (): string => {
  const env = process.env.NEXT_PUBLIC_ENV || "production";
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (env === "development" || env === "staging") {
    return "https://api-staging.goldjar.in";
  }
  return "https://api.goldjar.in";
};

export const axiosInstance = axios.create();

axiosInstance.interceptors.request.use((config) => {
  console.log("🚀 ACTUAL AXIOS REQUEST", {
    url: config.url,
    method: config.method,
    origin: config.headers?.get("Origin"),
    referer: config.headers?.get("Referer"),
    headers: config.headers,
  });

  return config;
});

export async function apiClient<T>(
  endpoint: string,
  options?: RequestInit,
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl.replace(/\/+$/, "")}/${endpoint.replace(/^\/+/, "")}`;

  const token = authService.getToken();

  const isFormData =
    typeof FormData !== "undefined" && options?.body instanceof FormData;

  const headers: Record<string, string> = {
    Origin: "https://temple.in",
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(options?.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let data: unknown = options?.body;
  if (typeof options?.body === "string" && !isFormData) {
    try {
      data = JSON.parse(options.body);
    } catch {
      data = options.body;
    }
  }

  const config: AxiosRequestConfig = {
    url,
    method: (options?.method || "GET") as Method,
    headers,
    data,
    signal: options?.signal ?? undefined,
    withCredentials: options?.credentials === "include",
  };

  try {
    console.log("🔍 LOGIN API REQUEST DEBUG", {
      url: config.url,
      method: config.method,
      headers: config.headers,
      data: config.data,
      platform: Capacitor.getPlatform(),
      isNative: Capacitor.isNativePlatform(),
    });

    const response = await axiosInstance.request<T>(config);
    return response.data;
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const responseData = error.response?.data as
        | { message?: string }
        | undefined;
      const errorMsg =
        responseData?.message ||
        (status
          ? `Request failed with status ${status}`
          : error.message || "Network request failed");

      if (status === 401 || status === 403) {
        authService.removeToken();
        if (
          typeof window !== "undefined" &&
          !window.location.pathname.startsWith("/login")
        ) {
          window.location.replace("/login");
        }
      }

      throw new Error(errorMsg);
    }

    throw error;
  }
}
