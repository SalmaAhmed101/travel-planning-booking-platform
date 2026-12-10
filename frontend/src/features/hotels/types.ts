// Owner: M4 (Req: HTL-11, HTL-12)
// Shape returned by GET /api/hotels/search (differs from the kit's Paginated<T>).
export interface HotelSearchResult {
  hotelId: string;
  name: string;
  city_id: string;
  country_code: string;
  starClass?: number;
  averageRating?: number;
  ratingCount?: number;
  photo?: string | { url?: string } | null;
  freeRooms: number;
  nights: number;
  pricePerNight: number;
  totalPrice: number;
}

export interface HotelSearchResponse {
  data: HotelSearchResult[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
