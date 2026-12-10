// Owner: M7 (Req: HTL-23, HTL-24, BLG-12). Types for reviews and author pages.
import type { Paginated } from '@/lib/types';
import type { BlogPost } from './blog-utils';

export interface HotelReview {
  _id: string;
  hotelId: string;
  bookingId: string;
  rating: number;
  comment: string;
  isHidden?: boolean;
  createdAt?: string;
  updatedAt?: string;
  author?: {
    id: string;
    fullName: string | null;
  };
}

export interface HotelReviewStats {
  average: number;
  count: number;
  distribution: Record<string, number>;
}

export interface HotelReviewsResponse {
  stats: HotelReviewStats;
  reviews: Paginated<HotelReview>;
}

export interface AuthorPublicItinerary {
  id: string;
  title: string;
  countries: string[];
  startDate: string;
  daysCount: number;
}

export interface AuthorPageResponse {
  author: {
    id: string;
    fullName: string | null;
    joinDate?: string | null;
  };
  posts: Paginated<BlogPost>;
  itineraries?: AuthorPublicItinerary[];
}