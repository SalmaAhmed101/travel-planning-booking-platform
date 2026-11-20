import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { model, Model, mongo, Types } from 'mongoose';
import type { AirlinesService } from '../airlines/airlines.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import type { FlightBooking } from '../bookings/schemas/flight-booking.schema';
import {
  AccountStatus,
  FlightStatus,
  ProviderType,
  Role,
} from '../common/enums';
import type { NotificationsService } from '../notifications/notifications.service';
import type { Airport } from '../reference-data/schemas/reference-data.schema';
import { FlightsService } from './flights.service';
import { Flight, FlightSchema } from './schemas/flight.schema';

const FlightDocument = model<Flight>('Flt03ServiceSpecFlight', FlightSchema);
const airlineId = new Types.ObjectId();
const depId = new Types.ObjectId('abcdefabcdefabcdefabcdef');
const arrId = new Types.ObjectId();
const airports = [
  { _id: depId, time_zone: 'Africa/Cairo' },
  { _id: arrId, time_zone: 'Europe/London' },
];
const baseInput = {
  flightNumber: ' ms777 ',
  departureAirportId: depId.toHexString(),
  arrivalAirportId: arrId.toHexString(),
  departureDateTime: '2027-07-01T14:00:00',
  arrivalDateTime: '2027-07-01T17:20:00',
};
const userId = new Types.ObjectId();
const moderator: AuthUser = {
  _id: userId,
  id: userId.toHexString(),
  email: 'moderator@example.test',
  fullName: 'Flight Moderator',
  role: Role.AIRLINE_MODERATOR,
  accountStatus: AccountStatus.ACTIVE,
  providerType: ProviderType.AIRLINE,
  providerId: airlineId.toHexString(),
  mustChangePassword: false,
  preferredCurrency: 'USD',
};

describe('FlightsService', () => {
  const create = jest.fn();
  const createIndexes = jest.fn();
  const airportRows = jest.fn();
  const airportFind = jest.fn();
  const findAirline = jest.fn();
  const service = new FlightsService(
    { create, createIndexes } as unknown as Model<Flight>,
    { find: airportFind } as unknown as Model<Airport>,
    { findOne: findAirline } as unknown as AirlinesService,
    {} as Model<FlightBooking>,
    {} as NotificationsService,
    {} as EventEmitter2,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-01T00:00:00Z'));
    create.mockImplementation(
      async (values: Partial<Flight>) => new FlightDocument(values),
    );
    airportRows.mockResolvedValue(airports);
    airportFind.mockReturnValue({
      select: () => ({ lean: () => ({ exec: airportRows }) }),
    });
    findAirline.mockResolvedValue({
      id: airlineId.toHexString(),
      isActive: true,
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it('waits for index creation and declares the exact database uniqueness scope', async () => {
    await service.onModuleInit();
    expect(createIndexes).toHaveBeenCalledTimes(1);
    expect(FlightSchema.indexes()).toContainEqual([
      { airlineId: 1, flightNumber: 1, departureLocalDate: 1 },
      expect.objectContaining({ unique: true }),
    ]);
  });

  it('stores UTC instants and links the flight to the trusted airline', async () => {
    const result = await service.create(baseInput, moderator);
    expect(findAirline).toHaveBeenCalledWith(airlineId.toHexString());
    expect(airportFind).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      airlineId: airlineId.toHexString(),
      departureAirportId: depId.toHexString(),
      arrivalAirportId: arrId.toHexString(),
      flightNumber: 'MS777',
      departureTime: new Date('2027-07-01T11:00:00Z'),
      arrivalTime: new Date('2027-07-01T16:20:00Z'),
      departureLocalDate: '2027-07-01',
      status: FlightStatus.SCHEDULED,
    });
  });

  it('allows scheduling for the assigned airline when it is deactivated', async () => {
    findAirline.mockResolvedValue({
      id: airlineId.toHexString(),
      isActive: false,
    });
    await expect(service.create(baseInput, moderator)).resolves.toMatchObject({
      airlineId: airlineId.toHexString(),
    });
  });

  it('accepts an earlier arrival wall clock when its UTC instant is later', async () => {
    await expect(
      service.create(
        { ...baseInput, arrivalDateTime: '2027-07-01T13:00:00' },
        moderator,
      ),
    ).resolves.toMatchObject({ arrivalTime: new Date('2027-07-01T12:00:00Z') });
  });

  it('uses the origin day across midnight even when two departures share a UTC date', async () => {
    airportRows.mockResolvedValue([
      { _id: depId, time_zone: 'Asia/Dubai' },
      airports[1],
    ]);
    const early = await service.create(
      { ...baseInput, departureDateTime: '2027-07-01T00:05:00' },
      moderator,
    );
    const late = await service.create(
      { ...baseInput, departureDateTime: '2027-06-30T23:55:00' },
      moderator,
    );
    expect(early).toMatchObject({
      departureLocalDate: '2027-07-01',
      departureTime: new Date('2027-06-30T20:05:00Z'),
    });
    expect(late).toMatchObject({
      departureLocalDate: '2027-06-30',
      departureTime: new Date('2027-06-30T19:55:00Z'),
    });
  });

  it.each([
    { departureDateTime: '2026-01-01T11:00:00' },
    { arrivalDateTime: '2027-07-01T11:59:59' },
    { arrivalDateTime: '2027-07-01T12:00:00' },
    { arrivalAirportId: depId.toHexString().toUpperCase() },
    { departureDateTime: '2027-02-30T14:00:00' },
    { departureDateTime: '2027-07-01T14:00:00Z' },
  ])('rejects an invalid schedule or airport pair %j', async (overrides) => {
    await expect(
      service.create({ ...baseInput, ...overrides }, moderator),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });

  it.each([0, 1])(
    'rejects a missing airport at either endpoint (%s)',
    async (index) => {
      airportRows.mockResolvedValue([airports[index]]);
      await expect(service.create(baseInput, moderator)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(create).not.toHaveBeenCalled();
    },
  );

  it.each([undefined, 'UTC+3', 'Invalid/City'])(
    'rejects missing or invalid airport zone %s',
    async (zone) => {
      airportRows.mockResolvedValue([
        airports[0],
        { _id: arrId, time_zone: zone },
      ]);
      await expect(service.create(baseInput, moderator)).rejects.toThrow(
        'Arrival airport has no valid IANA time zone',
      );
    },
  );

  it.each([
    ['2027-03-14T02:30:00', 'does not exist'],
    ['2027-11-07T01:30:00', 'is ambiguous'],
  ])(
    'rejects rejected DST wall time %s',
    async (departureDateTime, message) => {
      airportRows.mockResolvedValue([
        { _id: depId, time_zone: 'America/New_York' },
        airports[1],
      ]);
      await expect(
        service.create({ ...baseInput, departureDateTime }, moderator),
      ).rejects.toThrow(message);
      expect(create).not.toHaveBeenCalled();
    },
  );

  it('allows another airline to use the same flight number and local day', async () => {
    const otherId = new Types.ObjectId().toHexString();
    const first = await service.create(baseInput, moderator);
    const second = await service.create(baseInput, {
      ...moderator,
      providerId: otherId,
    });
    expect(first.flightNumber).toBe(second.flightNumber);
    expect(first.departureLocalDate).toBe(second.departureLocalDate);
    expect(second.airlineId).toBe(otherId);
  });

  it('maps a duplicate-key rejection to a conflict', async () => {
    create.mockRejectedValue(
      new mongo.MongoServerError({ code: 11000, errmsg: 'duplicate key' }),
    );
    await expect(service.create(baseInput, moderator)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('denies an unassigned moderator before querying the database', async () => {
    await expect(
      service.create(baseInput, { ...moderator, providerId: null }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(findAirline).not.toHaveBeenCalled();
    expect(airportFind).not.toHaveBeenCalled();
  });

  it('passes through an unrelated persistence error', async () => {
    const error = new Error('database connection lost');
    create.mockRejectedValue(error);
    await expect(service.create(baseInput, moderator)).rejects.toBe(error);
  });
});
