export interface ReelAPI {
  id: number;
  mediaId: number;
  description: string;
  likes: number;
  views: number;
  isLiked?: boolean;
  productIds: number[];
  products?: any[];
  status: string;
  createdAt: string;
  videoUrl: string | null;
}

export interface ReelsResponse {
  data: {
    data: ReelAPI[];
    pagination: {
      currentPage: number;
      totalPages: number;
      totalElements: number;
      pageSize: number;
    };
  };
  message: string;
  success: boolean;
}
