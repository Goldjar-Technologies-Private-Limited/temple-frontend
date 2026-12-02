export interface NotificationUpdate {
  id: number;
  adminId: number | null;
  title: string;
  shortDescription: string;
  description: string;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
}

export interface UpdatesPagination {
  currentPage: number;
  totalPages: number;
  totalElements: number;
  pageSize: number;
}

export interface UpdatesResponse {
  data: NotificationUpdate[];
  pagination: UpdatesPagination;
}

export interface GetUpdatesParams {
  page: number;
  size: number;
}
