// Owner: M4 (Req: HTL-22)
export type ReservationStatus = 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

export type ReservationRoom = {
  roomId: string;
  roomNumber: string;
  type: string;
  adults: number;
  childrenAges: number[];
};

export type HotelReservation = {
  bookingId: string;
  bookingReference: string | null;
  status: ReservationStatus;
  guest: { fullName: string; email: string; phone?: string | null } | null;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: ReservationRoom[];
  totalAmount: number;
  currency: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
};

export type HotelReservationsResponse = {
  items: HotelReservation[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};
