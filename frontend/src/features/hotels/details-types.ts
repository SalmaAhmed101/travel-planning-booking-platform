// Owner: M4 (Req: HTL-02, HTL-15)
// GET /api/hotels/:id
export interface HotelDetails {
  _id: string;
  name: string;
  address: string;
  city_id: string;
  country_code: string;
  description: string;
  photos: string[];
  starClass: number;
  amenities: string[];
  isActive: boolean;
  averageRating: number;
  ratingCount: number;
}

// GET /api/hotels/:id/policies
export interface CancellationTier {
  minDaysBefore: number;
  refundPercentage: number;
  description?: string;
}

export interface HotelPolicies {
  checkInTime?: string | null;
  checkOutTime?: string | null;
  hotelNotes?: string;
  cancellationTiers?: CancellationTier[];
  cancellationNotes?: string;
}

// GET /api/hotels/:id/rooms/available
export interface AvailableRoom {
  roomId: string;
  roomNumber: string;
  type: string;
  beds: number;
  maxOccupancy: number;
  pricePerNight: number;
  nights: number;
  totalPrice: number;
}

export interface AvailableRoomsResponse {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  data: AvailableRoom[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// GET /api/hotels/:id/reviews (M7)
export interface HotelReview {
  _id: string;
  rating: number;
  comment: string;
  createdAt: string;
  author: { id: string; fullName: string | null };
}

export interface HotelReviewsResponse {
  stats: {
    average: number;
    count: number;
    distribution: Record<string, number>;
  };
  reviews: {
    items: HotelReview[];
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
