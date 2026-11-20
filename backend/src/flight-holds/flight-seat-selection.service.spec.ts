import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { FlightBooking } from '../bookings/schemas/flight-booking.schema';
import { BookingStatus, CabinClass, PassengerType } from '../common/enums';
import { Flight } from '../flights/schemas/flight.schema';
import { FlightHold, FlightHoldStatus } from './flight-hold.schema';
import { FlightSeatLeg } from './flight-seat-selection.dto';
import { FlightSeatSelectionService } from './flight-seat-selection.service';

describe('FLT-28 seat selection', () => {
  const id = new Types.ObjectId();
  const userId = new Types.ObjectId();
  const flightId = new Types.ObjectId();
  const cabinId = new Types.ObjectId();
  const airlineId = new Types.ObjectId();
  const session = {};
  const now = Date.parse('2027-07-01T11:00:00Z');
  const expiresAt = new Date(now + 600_000);
  const request = {
    passengerNumber: 1,
    leg: FlightSeatLeg.OUTBOUND,
    seatNumber: 'ECONOMY-2',
  };
  const booking = {
    _id: id,
    userId,
    flightId,
    airlineId,
    status: BookingStatus.PENDING_PAYMENT,
    holdExpiresAt: expiresAt,
    cabinClass: CabinClass.ECONOMY,
    passengers: [{ type: PassengerType.ADULT }],
  };
  const hold = {
    _id: id,
    legs: [{ flightId, cabinId }],
    status: FlightHoldStatus.HELD,
    expiresAt,
  };
  const findBooking = jest.fn();
  const findHold = jest.fn();
  const findFlight = jest.fn();
  const saveFlight = jest.fn();
  const saveBooking = jest.fn();
  let service: FlightSeatSelectionService;

  function query(exec: () => unknown) {
    const chain = {
      select: () => chain,
      session: () => chain,
      lean: () => chain,
      exec,
    };
    return chain;
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        FlightSeatSelectionService,
        {
          provide: getConnectionToken(),
          useValue: {
            transaction: (run: (session: object) => unknown) => run(session),
          },
        },
        {
          provide: getModelToken(FlightBooking.name),
          useValue: {
            findOne: (filter: object) => query(() => findBooking(filter)),
            updateOne: (filter: object, update: object, options: object) =>
              query(() => saveBooking(filter, update, options)),
          },
        },
        {
          provide: getModelToken(FlightHold.name),
          useValue: { findOne: () => query(findHold) },
        },
        {
          provide: getModelToken(Flight.name),
          useValue: {
            findOne: () => query(findFlight),
            updateOne: (filter: object, update: object, options: object) =>
              query(() => saveFlight(filter, update, options)),
          },
        },
      ],
    }).compile();
    service = module.get(FlightSeatSelectionService);
  });

  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(now);
    findBooking.mockReset().mockResolvedValue(booking);
    findHold.mockReset().mockResolvedValue(hold);
    findFlight.mockReset().mockResolvedValue({
      cabins: [{ _id: cabinId, cabinClass: CabinClass.ECONOMY, seatCount: 5 }],
    });
    saveFlight.mockReset().mockResolvedValue({ matchedCount: 1 });
    saveBooking.mockReset().mockResolvedValue({ matchedCount: 1 });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('selects from the booked cabin and saves the existing outbound snapshot', async () => {
    await expect(
      service.select(id, userId.toHexString(), request),
    ).resolves.toEqual({
      ...request,
      bookingId: id.toHexString(),
      flightId: flightId.toHexString(),
      cabinId: cabinId.toHexString(),
    });
    expect(findBooking).toHaveBeenCalledWith({ _id: id, userId });
    expect(saveFlight).toHaveBeenCalledWith(
      expect.objectContaining({
        departureTime: { $gt: new Date(now) },
        cabins: {
          $elemMatch: {
            _id: cabinId,
            cabinClass: CabinClass.ECONOMY,
            seatCount: { $gte: 2 },
          },
        },
        $nor: [
          {
            seatAssignments: {
              $elemMatch: {
                cabinId,
                slot: 2,
                $or: [{ holdId: { $ne: id } }, { passengerNumber: { $ne: 1 } }],
              },
            },
          },
        ],
      }),
      [
        expect.objectContaining({
          $set: expect.objectContaining({
            seatAssignments: expect.any(Object),
          }),
        }),
      ],
      { session, updatePipeline: true },
    );
    expect(saveBooking).toHaveBeenCalledWith(
      {
        _id: id,
        userId,
        status: BookingStatus.PENDING_PAYMENT,
        holdExpiresAt: { $gt: new Date(now) },
      },
      {
        $currentDate: { updatedAt: true },
        $set: { 'passengers.0.seatNumber': 'ECONOMY-2' },
      },
      { session, timestamps: false },
    );
  });

  it('looks up only bookings owned by the caller', async () => {
    const stranger = new Types.ObjectId();
    findBooking.mockResolvedValue(null);
    await expect(
      service.select(id, stranger.toHexString(), request),
    ).rejects.toMatchObject({ status: 404 });
    expect(findBooking).toHaveBeenCalledWith({ _id: id, userId: stranger });
    expect(saveFlight).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...request, seatNumber: 'BUSINESS-2' }, booking, 400],
    [{ ...request, seatNumber: 'ECONOMY-6' }, booking, 400],
    [{ ...request, passengerNumber: 2 }, booking, 400],
    [{ ...request, leg: FlightSeatLeg.RETURN }, booking, 400],
    [
      request,
      { ...booking, passengers: [{ type: PassengerType.INFANT }] },
      400,
    ],
    [request, { ...booking, status: BookingStatus.CANCELLED }, 409],
    [request, { ...booking, holdExpiresAt: new Date(now) }, 409],
  ] as const)(
    'rejects an invalid or ineligible selection (%#)',
    async (dto, document, status) => {
      findBooking.mockResolvedValue(document);
      await expect(
        service.select(id, userId.toHexString(), dto),
      ).rejects.toMatchObject({ status });
      expect(saveFlight).not.toHaveBeenCalled();
    },
  );

  it('leaves the booking snapshot alone when the flight rejects the seat', async () => {
    saveFlight.mockResolvedValue({ matchedCount: 0 });
    await expect(
      service.select(id, userId.toHexString(), request),
    ).rejects.toMatchObject({ status: 409 });
    expect(saveBooking).not.toHaveBeenCalled();
  });
});
