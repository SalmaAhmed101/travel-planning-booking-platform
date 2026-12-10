// Owner: M4 (Req: HTL-03, HTL-04, HTL-05, HTL-06, HTL-08)
export type DateRange = { from: string; to: string; reason?: string };

// GET /api/hotels/:id/rooms (moderator list, includes inactive rooms)
export type ModeratorRoom = {
  _id: string;
  hotelId: string;
  roomNumber: string;
  type: string;
  beds: number;
  maxOccupancy: number;
  pricePerNight: number;
  isActive: boolean;
  bookableRanges: DateRange[];
  blockedRanges: DateRange[];
};

export interface RoomsListResponse {
  data: ModeratorRoom[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
