// Owner: M4 (Req: HTL-08)
export type SegmentStatus = 'AVAILABLE' | 'BOOKED' | 'BLOCKED' | 'NOT_OFFERED';

export interface AvailabilitySegment {
  from: string;
  to: string;
  status: SegmentStatus;
  reference?: string;
  reservationStatus?: 'Confirmed' | 'Pending Payment';
  reason?: string;
}

export interface AvailabilityRoom {
  roomId: string;
  roomNumber: string;
  type: string;
  isActive: boolean;
  segments: AvailabilitySegment[];
}

// GET /api/hotels/:id/availability
export interface HotelAvailabilityResponse {
  hotelId: string;
  from: string;
  to: string;
  data: AvailabilityRoom[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
