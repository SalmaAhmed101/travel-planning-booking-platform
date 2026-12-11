import type { Connection } from 'mongoose';
import {
  type INestApplication,
  Logger,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { PassportModule } from '@nestjs/passport';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { model, mongo, Types } from 'mongoose';
import type { PipelineStage } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AirlinesService } from '../airlines/airlines.service';
import { Airline } from '../airlines/schemas/airline.schema';
import { ACCESS_COOKIE } from '../auth/auth.constants';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { FlightBooking } from '../bookings/schemas/flight-booking.schema';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import {
  AccountStatus,
  BookingStatus,
  CabinClass,
  FlightStatus,
  PassengerType,
  ProviderType,
  Role,
  Visibility,
} from '../common/enums';
import type { HotelSearchService } from '../hotels/hotel-search.service';
import { ItineraryLookupsService } from '../itineraries/itinerary-lookups.service';
import type { ItinerariesService } from '../itineraries/itineraries.service';
import { Notification } from '../notifications/schemas/notification.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { PoliciesService } from '../policies/policies.service';
import { ProviderPolicy } from '../policies/schemas/policy.schema';
import { Airport } from '../reference-data/schemas/reference-data.schema';
import { User } from '../users/schemas/user.schema';
import { FlightSearchService } from './flight-search.service';
import { FlightsModule } from './flights.module';
import { FlightsService } from './flights.service';
import { Flight, FlightSchema } from './schemas/flight.schema';
import type { FlightSearchResultDto } from './dto/search-flights.dto';
jest.setTimeout(30_000);
const FlightDocument = model<Flight>('Flt03HttpSpecFlight', FlightSchema);
const airlineId = new Types.ObjectId();
const depId = new Types.ObjectId();
const arrId = new Types.ObjectId();
const path = '/api/flights';
const searchPath = `${path}/search`;
const flightId = new Types.ObjectId();
const flightPath = `${path}/${flightId.toHexString()}`;
const cancelPath = `${flightPath}/cancel`;
const alternativeAirportId = new Types.ObjectId();
const cabinId = new Types.ObjectId();
const cabinsPath = `${path}/${flightId.toHexString()}/cabins`;
const cabinPath = `${cabinsPath}/${cabinId.toHexString()}`;
const cabinPayload = {
  cabinClass: CabinClass.ECONOMY,
  seatCount: 120,
  price: 249.5,
  freeBaggageCount: 1,
  maxBagWeightKg: 23,
};
const payload = {
  flightNumber: '  ms543  ',
  departureAirportId: depId.toHexString(),
  arrivalAirportId: arrId.toHexString(),
  departureDateTime: '2027-07-01T14:00:00',
  arrivalDateTime: '2027-07-01T17:20:00',
};
const rowFixtures = [
  {
    _id: depId,
    time_zone: 'Africa/Cairo',
    iata_code: 'CAI',
    name: 'Cairo International Airport',
    city_id: 'cairo',
  },
  {
    _id: arrId,
    time_zone: 'Europe/London',
    iata_code: 'LHR',
    name: 'Heathrow Airport',
    city_id: 'london',
  },
  {
    _id: alternativeAirportId,
    time_zone: 'Asia/Dubai',
    iata_code: 'DXB',
    name: 'Dubai International Airport',
    city_id: 'dubai',
  },
];
const existingFlight = {
  _id: flightId,
  airlineId,
  flightNumber: 'MS543',
  status: FlightStatus.SCHEDULED,
  departureAirportId: depId,
  arrivalAirportId: arrId,
  departureTime: new Date('2027-07-01T11:00:00Z'),
  arrivalTime: new Date('2027-07-01T16:20:00Z'),
  departureLocalDate: '2027-07-01',
};

function account(
  role: Role,
  providerId: Types.ObjectId | null = null,
  accountStatus = AccountStatus.ACTIVE,
) {
  return {
    _id: new Types.ObjectId(),
    fullName: 'Test Account',
    email: 'flt03@example.test',
    role,
    providerType: providerId ? ProviderType.AIRLINE : null,
    providerId,
    accountStatus,
    mustChangePassword: false,
    preferredCurrency: 'USD',
    lastActivityAt: new Date('2026-12-01T00:00:00Z'),
  };
}

const assigned = account(Role.AIRLINE_MODERATOR, airlineId);
const otherAirlineModerator = account(
  Role.AIRLINE_MODERATOR,
  new Types.ObjectId(),
);
const unassigned = account(Role.AIRLINE_MODERATOR);
const suspended = account(
  Role.AIRLINE_MODERATOR,
  airlineId,
  AccountStatus.SUSPENDED,
);
const traveler = account(Role.USER);
const admin = account(Role.ADMIN);
const hotelModerator = {
  ...account(Role.HOTEL_MODERATOR, new Types.ObjectId()),
  providerType: ProviderType.HOTEL,
};
const accounts = [
  assigned,
  otherAirlineModerator,
  unassigned,
  suspended,
  traveler,
  admin,
  hotelModerator,
];
const secret = 'local-jest-test-fixture-for-flight-create';
const signer = new JwtService({ secret });

function cookie(user: ReturnType<typeof account>) {
  const token = signer.sign({
    sub: user._id.toHexString(),
    role: user.role,
    typ: 'access',
  });
  return `${ACCESS_COOKIE}=${token}`;
}

describe('Flights HTTP endpoints', () => {
  let app: INestApplication<App>;
  let flightSearch: FlightSearchService;
  let flights: FlightsService;
  const create = jest.fn();
  const createIndexes = jest.fn();
  const airportRows = jest.fn();
  const airportFilter = jest.fn();
  const aggregateSearch = jest.fn();
  const aggregateDetails = jest.fn();
  const passengerFlights = jest.fn();
  const getPolicy = jest.fn();
  const findAirline = jest.fn();
  const findFlight = jest.fn();
  const writeCabins = jest.fn();
  const writeSchedule = jest.fn();
  const writeCancellation = jest.fn();
  const cabinExists = jest.fn();
  const bookingExists = jest.fn();
  const findBookingRows = jest.fn();
  const pageBookingRows = jest.fn();
  const streamBookingRows = jest.fn();
  const countBookingRows = jest.fn();
  const recipients = jest.fn();
  const notify = jest.fn();
  let emitCancellation: jest.SpiedFunction<EventEmitter2['emitAsync']>;

  function projectedQuery(exec: () => Promise<unknown>) {
    const lean = () => ({ exec });
    return { lean, select: () => ({ lean }) };
  }

  beforeAll(async () => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-01T00:00:00Z'));
    const module = await Test.createTestingModule({
      imports: [
        FlightsModule,
        PassportModule,
        EventEmitterModule.forRoot(),
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [
            () => ({ JWT_ACCESS_SECRET: secret, PLATFORM_CURRENCY: 'USD' }),
          ],
        }),
      ],
      providers: [
        JwtStrategy,
        {
          provide: getModelToken(User.name),
          useValue: {
            findById: (id: string) => ({
              lean: async () =>
                accounts.find((user) => user._id.equals(id)) ?? null,
            }),
            updateOne: jest.fn(),
          },
        },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    })
      .overrideProvider(getModelToken(Airline.name))
      .useValue({ collection: { name: 'airlines' } })
      .overrideProvider(AirlinesService)
      .useValue({ findOne: findAirline })
      .overrideProvider(getModelToken(Airport.name))
      .useValue({
        find: (filter: object) => {
          airportFilter(filter);
          return projectedQuery(airportRows);
        },
      })
      .overrideProvider(getModelToken(Flight.name))
      .useValue({
        create,
        createIndexes,
        collection: { name: 'flights' },
        aggregate: (pipeline: PipelineStage[]) => ({
          exec: () => {
            const [firstStage] = pipeline;
            if (
              firstStage &&
              '$match' in firstStage &&
              '_id' in firstStage.$match
            ) {
              return firstStage.$match._id instanceof Types.ObjectId
                ? aggregateDetails(pipeline)
                : passengerFlights(pipeline);
            }
            return aggregateSearch(pipeline);
          },
        }),
        findById: () => projectedQuery(findFlight),
        findOneAndUpdate: (
          filter: unknown,
          changes: { $set?: object },
          options: unknown,
        ) =>
          projectedQuery(() => {
            if (changes.$set && 'status' in changes.$set) {
              return writeCancellation(filter, changes, options);
            }
            if (changes.$set && 'departureTime' in changes.$set) {
              return writeSchedule(filter, changes, options);
            }
            return writeCabins(filter, changes, options);
          }),
        exists: cabinExists,
      })
      .overrideProvider(getModelToken(FlightBooking.name))
      .useValue({
        exists: bookingExists,
        distinct: (...args: unknown[]) => ({ exec: () => recipients(...args) }),
        find: (filter: object, projection: string) => {
          findBookingRows(filter, projection);
          return {
            sort: (order: object) => ({
              skip: (skip: number) => ({
                limit: (limit: number) => ({
                  lean: () => ({
                    exec: () => pageBookingRows(skip, limit, order),
                  }),
                }),
              }),
              lean: () => ({ cursor: () => streamBookingRows() }),
            }),
          };
        },
        countDocuments: (filter: object) => ({
          exec: () => countBookingRows(filter),
        }),
      })
      .overrideProvider(getModelToken(Notification.name))
      .useValue({})
      .overrideProvider(NotificationsService)
      .useValue({ notify })
      .overrideProvider(getModelToken(ProviderPolicy.name))
      .useValue({})
      .overrideProvider(PoliciesService)
      .useValue({ getFor: getPolicy })
      .compile();

    emitCancellation = jest.spyOn(module.get(EventEmitter2), 'emitAsync');
    flightSearch = module.get(FlightSearchService);
    flights = module.get(FlightsService);
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  beforeEach(() => {
    create
      .mockReset()
      .mockImplementation(
        async (values: Partial<Flight>) => new FlightDocument(values),
      );
    airportRows.mockReset().mockResolvedValue(rowFixtures);
    airportFilter.mockReset();
    aggregateSearch.mockReset().mockResolvedValue([{ data: [], count: [] }]);
    aggregateDetails.mockReset().mockResolvedValue([]);
    passengerFlights.mockReset().mockResolvedValue([]);
    getPolicy.mockReset().mockResolvedValue({ cancellationTiers: [] });
    findAirline
      .mockReset()
      .mockResolvedValue({ id: airlineId.toHexString(), isActive: true });
    findFlight.mockReset().mockResolvedValue(existingFlight);
    writeCabins.mockReset();
    writeCancellation.mockReset().mockResolvedValue({
      ...existingFlight,
      status: FlightStatus.CANCELLED,
    });
    emitCancellation.mockReset().mockResolvedValue([undefined]);
    writeSchedule
      .mockReset()
      .mockImplementation(
        async (_filter, update: { $set: Partial<typeof existingFlight> }) => ({
          ...existingFlight,
          ...update.$set,
        }),
      );
    cabinExists.mockReset();
    bookingExists.mockReset().mockResolvedValue(null);
    findBookingRows.mockReset();
    pageBookingRows.mockReset().mockResolvedValue([]);
    countBookingRows.mockReset().mockResolvedValue(0);
    streamBookingRows.mockReset().mockImplementation(() => ({
      close: jest.fn(),
      async *[Symbol.asyncIterator]() {},
    }));
    recipients.mockReset().mockResolvedValue([]);
    notify.mockReset().mockResolvedValue(undefined);
  });

  it('creates a flight for the signed-in airline and returns the persisted UTC values', async () => {
    const { body } = await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookie(assigned))
      .send(payload)
      .expect(201);
    expect(body).toEqual({
      id: expect.stringMatching(/^[a-f0-9]{24}$/),
      airlineId: airlineId.toHexString(),
      flightNumber: 'MS543',
      departureAirportId: depId.toHexString(),
      arrivalAirportId: arrId.toHexString(),
      departureTime: '2027-07-01T11:00:00.000Z',
      arrivalTime: '2027-07-01T16:20:00.000Z',
      departureLocalDate: '2027-07-01',
      status: 'SCHEDULED',
    });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        airlineId,
        departureTime: new Date(body.departureTime),
      }),
    );
  });

  it('rejects requests without an access cookie', async () => {
    await request(app.getHttpServer()).post(path).send(payload).expect(401);
    expect(create).not.toHaveBeenCalled();
  });

  it.each([traveler, admin, hotelModerator, unassigned])(
    'forbids ineligible accounts with role $role',
    async (user) => {
      await request(app.getHttpServer())
        .post(path)
        .set('Cookie', cookie(user))
        .send(payload)
        .expect(403);
      expect(create).not.toHaveBeenCalled();
    },
  );

  it('rejects a suspended moderator', async () => {
    await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookie(suspended))
      .send(payload)
      .expect(401);
  });

  it.each([
    { flightNumber: '' },
    { flightNumber: 123 },
    { departureAirportId: 'CAI' },
    { arrivalAirportId: 'LHR' },
    { departureDateTime: '2027-07-01' },
    { arrivalDateTime: '2027-07-01T10:00:00+01:00' },
    { arrivalDateTime: '2027-02-30T18:00:00' },
    { airlineId: new Types.ObjectId().toHexString() },
    { status: 'DEPARTED' },
    { timeZone: 'UTC' },
  ])('rejects invalid or client-controlled fields %j', async (overrides) => {
    await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookie(assigned))
      .send({ ...payload, ...overrides })
      .expect(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects a body with missing required fields', async () => {
    await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookie(assigned))
      .send({})
      .expect(400);
  });

  it('reports a missing airport as 404', async () => {
    airportRows.mockResolvedValue([rowFixtures[0]]);
    await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookie(assigned))
      .send(payload)
      .expect(404);
  });

  it('reports a stale airline assignment as 404', async () => {
    findAirline.mockRejectedValue(new NotFoundException('Airline not found'));
    await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookie(assigned))
      .send(payload)
      .expect(404);
  });

  it('reports a duplicate-key error as 409', async () => {
    create.mockRejectedValue(
      new mongo.MongoServerError({ code: 11000, errmsg: 'duplicate' }),
    );
    await request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookie(assigned))
      .send(payload)
      .expect(409);
  });

  it('registers the authenticated POST and documented responses in Swagger', () => {
    const spec = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addCookieAuth(ACCESS_COOKIE).build(),
    );
    const operation = spec.paths[path]?.post;
    expect(operation?.summary).toContain('FLT-03');
    expect(operation?.security).toContainEqual({ cookie: [] });
    expect(Object.keys(operation?.responses ?? {})).toEqual(
      expect.arrayContaining(['201', '400', '401', '403', '404', '409']),
    );
  });

  describe('FLT-05 flight edits', () => {
    const laterDeparture = { departureDateTime: '2027-07-01T15:00:00' };
    const changeOrigin = {
      departureAirportId: alternativeAirportId.toHexString(),
      departureDateTime: '2027-07-02T00:10:00',
      arrivalDateTime: '2027-07-01T22:00:00',
    };
    const legs = { $or: [{ flightId }, { returnFlightId: flightId }] };
    const patchFlight = (body: object, user = assigned) =>
      request(app.getHttpServer())
        .patch(flightPath)
        .set('Cookie', cookie(user))
        .send(body);

    it('saves a partial local-time edit and notifies confirmed booking owners on either leg', async () => {
      const users = [new Types.ObjectId(), new Types.ObjectId()];
      recipients.mockResolvedValue(users);

      const { body } = await patchFlight(laterDeparture).expect(200);

      expect(body).toMatchObject({
        id: flightId.toHexString(),
        airlineId: airlineId.toHexString(),
        flightNumber: existingFlight.flightNumber,
        departureAirportId: depId.toHexString(),
        arrivalAirportId: arrId.toHexString(),
        departureTime: '2027-07-01T12:00:00.000Z',
        arrivalTime: existingFlight.arrivalTime.toISOString(),
        departureLocalDate: '2027-07-01',
      });
      expect(writeSchedule).toHaveBeenCalledWith(
        expect.objectContaining({
          _id: flightId,
          airlineId,
          status: FlightStatus.SCHEDULED,
          departureAirportId: depId,
          arrivalAirportId: arrId,
          departureTime: {
            $eq: existingFlight.departureTime,
            $gt: new Date(Date.now()),
          },
          arrivalTime: existingFlight.arrivalTime,
          departureLocalDate: existingFlight.departureLocalDate,
        }),
        {
          $set: {
            departureAirportId: depId,
            arrivalAirportId: arrId,
            departureTime: new Date(body.departureTime),
            arrivalTime: existingFlight.arrivalTime,
            departureLocalDate: '2027-07-01',
          },
        },
        { returnDocument: 'after', runValidators: true },
      );
      expect(bookingExists).not.toHaveBeenCalled();
      expect(recipients).toHaveBeenCalledWith('userId', {
        ...legs,
        status: BookingStatus.CONFIRMED,
      });
      expect(notify).toHaveBeenCalledTimes(2);
      for (const user of users) {
        expect(notify).toHaveBeenCalledWith(
          user.toHexString(),
          'FLIGHT_SCHEDULE_CHANGED',
          expect.objectContaining({
            flightId: flightId.toHexString(),
            departureTime: body.departureTime,
            arrivalTime: body.arrivalTime,
          }),
        );
      }
      expect(writeSchedule.mock.invocationCallOrder[0]).toBeLessThan(
        notify.mock.invocationCallOrder[0],
      );
    });

    it('uses the new origin time zone and recomputes the local departure date', async () => {
      const { body } = await patchFlight(changeOrigin).expect(200);
      expect(body).toMatchObject({
        departureAirportId: alternativeAirportId.toHexString(),
        departureTime: '2027-07-01T20:10:00.000Z',
        departureLocalDate: '2027-07-02',
      });
      expect(bookingExists).toHaveBeenCalledWith(legs);
    });

    it.each([
      { departureDateTime: payload.departureDateTime },
      {
        departureAirportId: alternativeAirportId.toHexString(),
        departureDateTime: '2027-07-01T15:00:00',
      },
    ])(
      'skips notification when the saved times are unchanged (%#)',
      async (body) => {
        await patchFlight(body).expect(200);
        expect(recipients).not.toHaveBeenCalled();
        expect(notify).not.toHaveBeenCalled();
      },
    );

    it('returns the saved edit if notification delivery fails', async () => {
      const warn = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => {});
      try {
        recipients.mockResolvedValue([new Types.ObjectId()]);
        notify.mockRejectedValue(new Error('Temporary delivery failure'));
        const { body } = await patchFlight(laterDeparture).expect(200);
        expect(body.departureTime).toBe('2027-07-01T12:00:00.000Z');
        expect(warn).toHaveBeenCalledWith(
          expect.stringContaining('delivery failed'),
        );
      } finally {
        warn.mockRestore();
      }
    });

    it('rejects an airport change when a booking exists on either leg, regardless of status', async () => {
      bookingExists.mockResolvedValue({ _id: new Types.ObjectId() });
      const { body } = await patchFlight(changeOrigin).expect(409);
      expect(body.message).toContain('after a booking exists');
      expect(bookingExists).toHaveBeenCalledWith(legs);
      expect(writeSchedule).not.toHaveBeenCalled();
      expect(notify).not.toHaveBeenCalled();
    });

    it('checks booked and held seats in the airport-changing write', async () => {
      writeSchedule.mockResolvedValue(null);
      const { body } = await patchFlight(changeOrigin).expect(409);
      expect(body.message).toContain('booked or held seats');
      expect(writeSchedule.mock.calls[0][0]).toMatchObject({
        $nor: [
          { 'cabins.bookedSeats': { $gt: 0 } },
          { 'cabins.heldSeats': { $gt: 0 } },
        ],
      });
      expect(recipients).not.toHaveBeenCalled();
    });

    it('returns 409 without notifying if the schedule or status changed before saving', async () => {
      writeSchedule.mockResolvedValue(null);
      await patchFlight(laterDeparture).expect(409);
      expect(recipients).not.toHaveBeenCalled();
    });

    it('translates a database uniqueness violation to 409 without notifying', async () => {
      writeSchedule.mockRejectedValue(
        new mongo.MongoServerError({ code: 11000, errmsg: 'duplicate' }),
      );
      const { body } = await patchFlight(laterDeparture).expect(409);
      expect(body.message).toContain('departure-local date');
      expect(recipients).not.toHaveBeenCalled();
    });

    it('uses the same access and identifier conventions as the cabin route', async () => {
      await request(app.getHttpServer())
        .patch(flightPath)
        .send(laterDeparture)
        .expect(401);
      await patchFlight(laterDeparture, admin).expect(403);
      await patchFlight(laterDeparture, otherAirlineModerator).expect(404);
      await request(app.getHttpServer())
        .patch(`${path}/invalid`)
        .set('Cookie', cookie(assigned))
        .send(laterDeparture)
        .expect(400);
      expect(writeSchedule).not.toHaveBeenCalled();
      expect(recipients).not.toHaveBeenCalled();
    });

    it.each([
      { status: FlightStatus.CANCELLED },
      { status: FlightStatus.DEPARTED },
      { departureTime: new Date('2026-11-30T12:00:00Z') },
    ])(
      'rejects a flight that is no longer scheduled (%#)',
      async (overrides) => {
        findFlight.mockResolvedValue({ ...existingFlight, ...overrides });
        await patchFlight(laterDeparture).expect(409);
        expect(writeSchedule).not.toHaveBeenCalled();
        expect(recipients).not.toHaveBeenCalled();
      },
    );

    it.each([
      {},
      { departureDateTime: null },
      { departureDateTime: '2027-07-01T15:00:00Z' },
      { departureDateTime: '2027-02-30T15:00:00' },
      { departureDateTime: '2026-11-30T15:00:00' },
      { departureDateTime: '2027-07-01T20:00:00' },
      { arrivalDateTime: '2027-07-01T12:00:00' },
      { departureAirportId: alternativeAirportId.toHexString() },
      { arrivalAirportId: alternativeAirportId.toHexString() },
      { ...laterDeparture, departureAirportId: arrId.toHexString() },
      { ...laterDeparture, airlineId: airlineId.toHexString() },
      { ...laterDeparture, flightNumber: 'MS999' },
      { ...laterDeparture, status: FlightStatus.CANCELLED },
      { ...laterDeparture, bookedSeats: 0 },
      { ...laterDeparture, cabins: [] },
    ])('rejects invalid or protected edits %j', async (body) => {
      await patchFlight(body).expect(400);
      expect(writeSchedule).not.toHaveBeenCalled();
      expect(recipients).not.toHaveBeenCalled();
    });

    it('reports a missing replacement airport as 404', async () => {
      airportRows.mockResolvedValue(rowFixtures.slice(0, 2));
      await patchFlight(changeOrigin).expect(404);
      expect(writeSchedule).not.toHaveBeenCalled();
    });

    it('documents the update route, allowed properties, and status codes', () => {
      const spec = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().addCookieAuth(ACCESS_COOKIE).build(),
      );
      const operation = spec.paths['/api/flights/{id}']?.patch;
      expect(operation?.summary).toContain('FLT-05');
      expect(operation?.security).toContainEqual({ cookie: [] });
      expect(Object.keys(operation?.responses ?? {})).toEqual(
        expect.arrayContaining(['200', '400', '401', '403', '404', '409']),
      );
      const schema = spec.components?.schemas?.UpdateFlightDto;
      expect(
        Object.keys(
          schema && 'properties' in schema ? (schema.properties ?? {}) : {},
        ).sort(),
      ).toEqual([
        'arrivalAirportId',
        'arrivalDateTime',
        'departureAirportId',
        'departureDateTime',
      ]);
    });
  });

  describe('FLT-06 flight cancellation', () => {
    const cancelledFlight = {
      ...existingFlight,
      status: FlightStatus.CANCELLED,
    };
    const requestCancellation = (
      body: object = { confirm: true },
      user = assigned,
    ) =>
      request(app.getHttpServer())
        .post(cancelPath)
        .set('Cookie', cookie(user))
        .send(body);

    it('persists CANCELLED and dispatches the agreed event afterwards', async () => {
      const { body } = await requestCancellation({
        confirm: true,
        reason: ' Aircraft maintenance ',
      }).expect(200);

      expect(body).toMatchObject({
        id: flightId.toHexString(),
        flightNumber: existingFlight.flightNumber,
        status: FlightStatus.CANCELLED,
      });
      expect(writeCancellation).toHaveBeenCalledWith(
        {
          _id: flightId,
          airlineId,
          status: FlightStatus.SCHEDULED,
          departureTime: { $gt: new Date(Date.now()) },
        },
        { $set: { status: FlightStatus.CANCELLED } },
        { returnDocument: 'after', runValidators: true },
      );
      expect(emitCancellation).toHaveBeenCalledWith(
        APP_CONSTANTS.EVENTS.FLIGHT_CANCELLED,
        { flightId: flightId.toHexString(), reason: 'Aircraft maintenance' },
      );
      expect(writeCancellation.mock.invocationCallOrder[0]).toBeLessThan(
        emitCancellation.mock.invocationCallOrder[0],
      );
      expect(notify).not.toHaveBeenCalled();
    });

    it('accepts omitted reasons and returns 409 on retry without dispatching again', async () => {
      await requestCancellation().expect(200);
      findFlight.mockResolvedValue(cancelledFlight);
      await requestCancellation().expect(409);
      expect(writeCancellation).toHaveBeenCalledTimes(1);
      expect(emitCancellation).toHaveBeenCalledTimes(1);
      expect(emitCancellation).toHaveBeenCalledWith(
        APP_CONSTANTS.EVENTS.FLIGHT_CANCELLED,
        { flightId: flightId.toHexString() },
      );
    });

    it('lets only the winner of simultaneous conditional writes dispatch effects', async () => {
      writeCancellation
        .mockResolvedValueOnce(cancelledFlight)
        .mockResolvedValueOnce(null);

      const responses = await Promise.all([
        requestCancellation(),
        requestCancellation(),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 409,
      ]);
      expect(writeCancellation).toHaveBeenCalledTimes(2);
      expect(emitCancellation).toHaveBeenCalledTimes(1);
    });

    it('keeps the saved status on downstream failure and denies replay', async () => {
      const log = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => {});
      try {
        emitCancellation.mockRejectedValue(
          new Error('Booking consumer failed'),
        );

        const { body } = await requestCancellation().expect(200);
        expect(body.status).toBe(FlightStatus.CANCELLED);
        expect(log).toHaveBeenCalledWith(
          expect.stringContaining('after saving flight'),
        );

        findFlight.mockResolvedValue(cancelledFlight);
        await requestCancellation().expect(409);
        expect(emitCancellation).toHaveBeenCalledTimes(1);
      } finally {
        log.mockRestore();
      }
    });

    it('denies requests without ownership or the active moderator role', async () => {
      await request(app.getHttpServer())
        .post(cancelPath)
        .send({ confirm: true })
        .expect(401);
      await requestCancellation({ confirm: true }, suspended).expect(401);
      await requestCancellation({ confirm: true }, admin).expect(403);
      await requestCancellation(
        { confirm: true },
        otherAirlineModerator,
      ).expect(404);
      expect(writeCancellation).not.toHaveBeenCalled();
      expect(emitCancellation).not.toHaveBeenCalled();
    });

    it('returns 404 when there is no flight to cancel', async () => {
      findFlight.mockResolvedValue(null);
      await requestCancellation().expect(404);
      expect(writeCancellation).not.toHaveBeenCalled();
      expect(emitCancellation).not.toHaveBeenCalled();
    });

    it.each([
      { status: FlightStatus.CANCELLED },
      { status: FlightStatus.DEPARTED },
      { departureTime: new Date('2026-11-30T12:00:00Z') },
    ])(
      'returns 409 with no effects for an ineligible flight (%#)',
      async (overrides) => {
        findFlight.mockResolvedValue({ ...existingFlight, ...overrides });
        await requestCancellation().expect(409);
        expect(writeCancellation).not.toHaveBeenCalled();
        expect(emitCancellation).not.toHaveBeenCalled();
      },
    );

    it.each([
      {},
      { confirm: false },
      { confirm: 'true' },
      { confirm: true, reason: null },
      { confirm: true, reason: '  ' },
      { confirm: true, reason: 'x'.repeat(501) },
      { confirm: true, status: FlightStatus.DEPARTED },
    ])('validates confirmation and the request body (%#)', async (body) => {
      await requestCancellation(body).expect(400);
      expect(writeCancellation).not.toHaveBeenCalled();
      expect(emitCancellation).not.toHaveBeenCalled();
    });

    it('returns 400 for a malformed flight ID before dispatching', async () => {
      await request(app.getHttpServer())
        .post(`${path}/invalid/cancel`)
        .set('Cookie', cookie(assigned))
        .send({ confirm: true })
        .expect(400);
      expect(writeCancellation).not.toHaveBeenCalled();
      expect(emitCancellation).not.toHaveBeenCalled();
    });

    it('documents the cancellation body, status codes, and auth in Swagger', () => {
      const spec = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().addCookieAuth(ACCESS_COOKIE).build(),
      );
      const operation = spec.paths['/api/flights/{id}/cancel']?.post;
      expect(operation?.summary).toContain('FLT-06');
      expect(operation?.security).toContainEqual({ cookie: [] });
      expect(Object.keys(operation?.responses ?? {})).toEqual(
        expect.arrayContaining(['200', '400', '401', '403', '404', '409']),
      );
      const schema = spec.components?.schemas?.CancelFlightDto;
      expect(schema).toMatchObject({
        required: ['confirm'],
        properties: {
          confirm: { type: 'boolean', example: true },
          reason: { type: 'string', maxLength: 500 },
        },
      });
    });
  });

  describe('FLT-11 flight search', () => {
    const query = {
      origin: 'DXB',
      destination: 'LHR',
      departureDate: '2027-07-01',
      passengers: 2,
    };
    const cabin = {
      id: cabinId.toHexString(),
      cabinClass: CabinClass.ECONOMY,
      availableSeats: 2,
      price: cabinPayload.price,
      currency: 'USD',
    };
    const flightRow = {
      ...existingFlight,
      departureAirportId: alternativeAirportId,
      departureTime: new Date('2027-06-30T20:05:00Z'),
      arrivalTime: new Date('2027-06-30T23:15:00Z'),
      airline: { name: 'Example Airlines', code: 'M3' },
      cabins: [cabin],
    };
    const search = (filters: object) =>
      request(app.getHttpServer()).get(searchPath).query(filters);

    it('lets a guest search by origin-local date and returns the matching cabin', async () => {
      aggregateSearch.mockResolvedValue([
        { data: [flightRow], count: [{ total: 1 }] },
      ]);
      const { body } = await search({ ...query, origin: ' dxb ' }).expect(200);

      expect(body).toMatchObject({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
        data: [
          {
            id: flightId.toHexString(),
            airline: flightRow.airline,
            departureAirport: { iataCode: 'DXB', timeZone: 'Asia/Dubai' },
            arrivalAirport: { iataCode: 'LHR', timeZone: 'Europe/London' },
            departureTime: '2027-06-30T20:05:00.000Z',
            departureLocalDate: '2027-07-01',
            departureLocalTime: '2027-07-01T00:05:00+04:00',
            arrivalLocalTime: '2027-07-01T00:15:00+01:00',
            cabins: [cabin],
          },
        ],
      });
      const pipeline = aggregateSearch.mock.calls[0][0];
      expect(pipeline[0]).toEqual({
        $match: {
          departureAirportId: alternativeAirportId,
          arrivalAirportId: { $in: [arrId] },
          departureLocalDate: '2027-07-01',
          status: FlightStatus.SCHEDULED,
          departureTime: { $gt: new Date(Date.now()) },
        },
      });
      expect(pipeline).toContainEqual({
        $lookup: expect.objectContaining({
          from: 'airlines',
          pipeline: expect.arrayContaining([{ $match: { isActive: true } }]),
        }),
      });
      expect(pipeline).toContainEqual({ $unwind: '$airline' });
      expect(pipeline).toContainEqual({
        $set: {
          cabins: {
            $filter: {
              input: '$cabins',
              as: 'cabin',
              cond: { $and: [{ $gte: ['$$cabin.availableSeats', 2] }] },
            },
          },
        },
      });
    });

    it('preserves an empty page and supports signed-in travelers', async () => {
      const { body } = await search({ ...query, page: 2 })
        .set('Cookie', cookie(traveler))
        .expect(200);
      expect(body).toEqual({
        data: [],
        page: 2,
        limit: 10,
        total: 0,
        totalPages: 0,
      });
      expect(aggregateSearch.mock.calls[0][0]).toContainEqual({
        $facet: {
          data: [
            { $sort: { departureTime: 1, _id: 1 } },
            { $skip: 10 },
            { $limit: 10 },
          ],
          count: [{ $count: 'total' }],
        },
      });
    });

    it.each([
      { origin: 'DXBA' },
      { destination: 'DXB' },
      { departureDate: '2027-02-29' },
      { departureDate: '2027-07-01T00:00:00Z' },
      { passengers: 0 },
      { passengers: 1.5 },
      { passengers: undefined },
      { page: 0 },
      { cabinClass: 'UNKNOWN' },
      { maxDuration: 20 },
    ])('rejects invalid or out-of-scope public filters %j', async (invalid) => {
      await search({ ...query, ...invalid }).expect(400);
      expect(aggregateSearch).not.toHaveBeenCalled();
    });

    it('returns 404 when a well-formed airport code is absent from reference data', async () => {
      await search({ ...query, destination: 'ZZZ' }).expect(404);
      expect(aggregateSearch).not.toHaveBeenCalled();
    });

    /*it('accepts the actual ITN-26 city lookup and only counts passengers occupying seats', async () => {
      const id = new Types.ObjectId();
      const getOwned = jest.fn().mockResolvedValue({
        _id: id,
        startDate: '2027-07-01',
        visibility: Visibility.PRIVATE,
        days: [{ _id: new Types.ObjectId(), city: 'london' }],
      });
      const connection = {
        collection: () => ({
          find: () => ({
            toArray: async () => [{ iata_code: 'LHR', city_id: 'london' }],
          }),
        }),
      } as unknown as Connection;
      const lookups = new ItineraryLookupsService(
        { getOwned } as unknown as ItinerariesService,
        {} as HotelSearchService,
        flightSearch,
        connection,
      );
      const result = await lookups.flights(id, traveler._id.toHexString(), {
        origin: 'DXB',
        adults: 1,
        children: 1,
        infants: 1,
        cabinClass: CabinClass.ECONOMY,
      });

            expect(airportFilter).toHaveBeenCalledWith({
        $or: [{ iata_code: 'DXB' }, { iata_code: 'LHR' }],
      });

expect((result.results.data[0] as FlightSearchResultDto).id).toBe(
  flightId.toHexString());    

  expect(aggregateSearch.mock.calls[0][0]).toContainEqual({
        $set: {
          cabins: {
            $filter: {
              input: '$cabins',
              as: 'cabin',
              cond: {
                $and: [
                  { $gte: ['$$cabin.availableSeats', 2] },
                  { $eq: ['$$cabin.cabinClass', CabinClass.ECONOMY] },
                ],
              },
            },
          },
        },
      });
    });
*/

    it('accepts the actual ITN-26 city lookup and passes the passenger counts through', async () => {
      const id = new Types.ObjectId();
      const getOwned = jest.fn().mockResolvedValue({
        _id: id,
        startDate: '2027-07-01',
        visibility: Visibility.PRIVATE,
        days: [{ _id: new Types.ObjectId(), city: 'london' }],
      });
      // fake airports collection: London resolves to LHR
      const connection = {
        collection: () => ({
          find: () => ({
            toArray: async () => [{ iata_code: 'LHR', city_id: 'london' }],
          }),
        }),
      } as unknown as Connection;
      // fake flight search: we only check what the lookup sends to it
      const searchResult = {
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
        data: [],
      };
      const search = jest.fn().mockResolvedValue(searchResult);
      const lookups = new ItineraryLookupsService(
        { getOwned } as unknown as ItinerariesService,
        {} as HotelSearchService,
        { search } as unknown as FlightSearchService,
        connection,
      );

      const result = await lookups.flights(id, traveler._id.toHexString(), {
        origin: 'DXB',
        adults: 1,
        children: 1,
        infants: 1,
        cabinClass: CabinClass.ECONOMY,
      });

      expect(result.firstCity).toBe('london');
      expect(result.destinationSource).toBe('first-city-airports');
      expect(result.candidateAirports).toEqual(['LHR']);
      expect(search).toHaveBeenCalledTimes(1);
      expect(search).toHaveBeenCalledWith(
        expect.objectContaining({
          origin: 'DXB',
          destination: 'LHR',
          departureDate: '2027-07-01',
          adults: 1,
          children: 1,
          infants: 1,
          cabinClass: CabinClass.ECONOMY,
        }),
      );
      expect(result.results).toBe(searchResult);
    });
    it('documents the public search filters and both response shapes in Swagger', () => {
      const spec = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().build(),
      );
      const operation = spec.paths[searchPath]?.get;
      expect(operation?.summary).toContain('FLT-11');
      expect(operation?.summary).toContain('FLT-12');
      expect(operation?.summary).toContain('FLT-15');
      expect(operation?.security).toBeUndefined();
      expect(operation?.parameters).toHaveLength(14);
      expect(operation?.parameters).toEqual(
        expect.arrayContaining(
          [
            'origin',
            'destination',
            'departureDate',
            'returnDate',
            'passengers',
            'adults',
            'children',
            'infants',
            'cabinClass',
            'minPrice',
            'maxPrice',
            'sortBy',
            'order',
            'page',
          ].map((name) => expect.objectContaining({ name, in: 'query' })),
        ),
      );
      expect(operation?.responses['200']).toMatchObject({
        content: {
          'application/json': {
            schema: {
              anyOf: [
                { $ref: '#/components/schemas/FlightSearchPageDto' },
                { $ref: '#/components/schemas/RoundTripFlightSearchPageDto' },
              ],
            },
          },
        },
      });
    });

    describe('FLT-15 search fare and sorting', () => {
      const resultFare = { amountMinor: 24950, cabinId: cabin.id };

      function stages() {
        return aggregateSearch.mock.calls[0][0] as PipelineStage[];
      }

      it('selects an eligible cabin inside both inclusive bounds before pagination', async () => {
        aggregateSearch.mockResolvedValue([
          {
            data: [{ ...flightRow, searchFare: resultFare }],
            count: [{ total: 1 }],
          },
        ]);
        const { body } = await search({
          ...query,
          minPrice: 249.5,
          maxPrice: 249.5,
          sortBy: 'price',
        }).expect(200);

        expect(body.data[0].searchFare).toEqual({
          amount: 249.5,
          currency: 'USD',
          cabinId: cabin.id,
        });
        const pipeline = stages();
        const availableCabins = pipeline.findIndex(
          (stage) => '$match' in stage && 'cabins.0' in stage.$match,
        );
        const priceStage = pipeline.findIndex(
          (stage) => '$set' in stage && 'searchFare' in stage.$set,
        );
        expect(availableCabins).toBeGreaterThan(0);
        expect(priceStage).toBeGreaterThan(availableCabins);
        expect(pipeline[availableCabins - 1]).toMatchObject({
          $set: {
            cabins: {
              $filter: {
                cond: {
                  $and: [
                    { $gte: ['$$cabin.availableSeats', 2] },
                    { $eq: ['$$cabin.currency', 'USD'] },
                  ],
                },
              },
            },
          },
        });
        expect(pipeline[priceStage]).toMatchObject({
          $set: {
            searchFare: {
              $reduce: {
                input: {
                  $filter: {
                    input: { $map: { input: '$cabins' } },
                    cond: {
                      $and: [
                        { $gte: ['$$fare.amountMinor', 24950] },
                        { $lte: ['$$fare.amountMinor', 24950] },
                      ],
                    },
                  },
                },
              },
            },
          },
        });
        expect(pipeline[priceStage + 1]).toEqual({
          $match: { 'searchFare.amountMinor': { $exists: true } },
        });
      });

      it.each([
        [
          'price',
          'desc',
          { 'searchFare.amountMinor': -1, departureTime: 1, _id: 1 },
        ],
        ['duration', 'asc', { searchDurationMs: 1, departureTime: 1, _id: 1 }],
        ['departureTime', 'desc', { departureTime: -1, _id: 1 }],
      ])(
        'applies %s %s sorting before skipping a page with stable ties',
        async (sortBy, order, sort) => {
          await search({ ...query, sortBy, order, page: 2 }).expect(200);
          const pipeline = stages();
          expect(pipeline.at(-1)).toEqual({
            $facet: {
              data: [{ $sort: sort }, { $skip: 10 }, { $limit: 10 }],
              count: [{ $count: 'total' }],
            },
          });
          if (sortBy === 'duration') {
            expect(pipeline).toContainEqual({
              $set: {
                searchDurationMs: {
                  $subtract: ['$arrivalTime', '$departureTime'],
                },
              },
            });
          }
        },
      );

      it('filters a combined fare and sorts by the elapsed time of both flights', async () => {
        const returnCabinId = new Types.ObjectId().toHexString();
        aggregateSearch.mockResolvedValue([
          {
            data: [
              {
                ...flightRow,
                returnLeg: { ...flightRow, _id: new Types.ObjectId() },
                searchFare: {
                  amountMinor: 50000,
                  cabinId: cabin.id,
                  returnCabinId,
                },
                searchDurationMs: 35_400_000,
              },
            ],
            count: [{ total: 1 }],
          },
        ]);
        const { body } = await search({
          ...query,
          returnDate: '2027-07-04',
          minPrice: 500,
          maxPrice: 500,
          sortBy: 'duration',
        }).expect(200);

        expect(body.data[0]).toMatchObject({
          searchFare: {
            amount: 500,
            currency: 'USD',
            outboundCabinId: cabin.id,
            returnCabinId,
          },
          durationMinutes: 590,
        });
        expect(body.data[0].outbound).not.toHaveProperty('searchFare');
        expect(body.data[0].return).not.toHaveProperty('durationMinutes');
        const pipeline = stages();
        const pairStage = pipeline.findIndex(
          (stage) => '$unwind' in stage && stage.$unwind === '$returnLeg',
        );
        expect(pairStage).toBeGreaterThan(0);
        expect(pipeline[pairStage + 1]).toMatchObject({
          $set: {
            searchFare: {
              $reduce: {
                input: {
                  $filter: {
                    input: { $reduce: { input: '$cabins' } },
                    cond: {
                      $and: [
                        { $gte: ['$$fare.amountMinor', 50000] },
                        { $lte: ['$$fare.amountMinor', 50000] },
                      ],
                    },
                  },
                },
              },
            },
          },
        });
        expect(pipeline).toContainEqual({
          $set: {
            searchDurationMs: {
              $add: [
                { $subtract: ['$arrivalTime', '$departureTime'] },
                {
                  $subtract: [
                    '$returnLeg.arrivalTime',
                    '$returnLeg.departureTime',
                  ],
                },
              ],
            },
          },
        });
      });

      it.each([
        { minPrice: 200, maxPrice: 100 },
        { minPrice: -1 },
        { minPrice: '' },
        { maxPrice: 249.501 },
        { maxPrice: 1e-7 },
        { maxPrice: 1e15 },
        { maxPrice: 'Infinity' },
        { sortBy: 'arrivalTime' },
        { order: 'up' },
      ])('rejects invalid price bounds or sort options %j', async (invalid) => {
        await search({ ...query, ...invalid }).expect(400);
        expect(aggregateSearch).not.toHaveBeenCalled();
      });
    });

    describe('FLT-12 round-trip search', () => {
      const pairedQuery = {
        origin: 'DXB',
        destination: 'LHR',
        departureDate: '2027-07-01',
        returnDate: '2027-06-30',
        adults: 1,
        children: 1,
        infants: 1,
        cabinClass: CabinClass.ECONOMY,
      };
      const returnId = new Types.ObjectId();
      const returnLeg = {
        ...flightRow,
        _id: returnId,
        flightNumber: 'MS544',
        departureAirportId: arrId,
        arrivalAirportId: alternativeAirportId,
        departureLocalDate: '2027-06-30',
        departureTime: new Date('2027-06-30T22:55:00Z'),
        arrivalTime: new Date('2027-07-01T04:00:00Z'),
      };

      it('paginates reverse legs with a strictly later UTC departure, even on an earlier local day', async () => {
        aggregateSearch.mockResolvedValue([
          {
            data: [
              {
                ...flightRow,
                arrivalTime: new Date('2027-06-30T22:50:00Z'),
                returnLeg,
              },
            ],
            count: [{ total: 1 }],
          },
        ]);

        const { body } = await search(pairedQuery).expect(200);
        expect(body).toMatchObject({
          page: 1,
          limit: 10,
          total: 1,
          totalPages: 1,
          data: [
            {
              outbound: {
                id: flightId.toHexString(),
                departureAirport: { iataCode: 'DXB' },
                arrivalAirport: { iataCode: 'LHR' },
                departureLocalDate: '2027-07-01',
                arrivalTime: '2027-06-30T22:50:00.000Z',
                cabins: [cabin],
              },
              return: {
                id: returnId.toHexString(),
                departureAirport: { iataCode: 'LHR' },
                arrivalAirport: { iataCode: 'DXB' },
                departureLocalDate: '2027-06-30',
                departureLocalTime: '2027-06-30T23:55:00+01:00',
                departureTime: '2027-06-30T22:55:00.000Z',
                cabins: [cabin],
              },
            },
          ],
        });

        const pipeline = aggregateSearch.mock.calls[0][0] as PipelineStage[];
        expect(pipeline).toContainEqual({
          $lookup: {
            from: 'flights',
            let: {
              outboundArrival: '$arrivalTime',
              outboundAirline: '$airlineId',
            },
            as: 'returnLeg',
            pipeline: expect.arrayContaining([
              {
                $match: expect.objectContaining({
                  departureAirportId: arrId,
                  arrivalAirportId: { $in: [alternativeAirportId] },
                  departureLocalDate: '2027-06-30',
                  status: FlightStatus.SCHEDULED,
                  departureTime: { $gt: new Date(Date.now()) },
                  $expr: expect.any(Object),
                }),
              },
            ]),
          },
        });
        const reverseStages = pipeline.find(
          (stage): stage is PipelineStage.Lookup =>
            '$lookup' in stage && stage.$lookup.as === 'returnLeg',
        )?.$lookup.pipeline;
        expect(reverseStages?.[0]).toMatchObject({
          $match: {
            $expr: {
              $and: [
                { $gt: ['$departureTime', '$$outboundArrival'] },
                { $eq: ['$airlineId', '$$outboundAirline'] },
              ],
            },
          },
        });
        const cabinFilter = {
          $set: {
            cabins: {
              $filter: {
                input: '$cabins',
                as: 'cabin',
                cond: {
                  $and: [
                    { $gte: ['$$cabin.availableSeats', 2] },
                    { $eq: ['$$cabin.cabinClass', CabinClass.ECONOMY] },
                  ],
                },
              },
            },
          },
        };
        expect(pipeline).toContainEqual(cabinFilter);
        expect(reverseStages).toContainEqual(cabinFilter);
        expect(pipeline).toContainEqual({ $unwind: '$returnLeg' });
      });

      it('returns an empty page when there are no compatible pairs', async () => {
        const { body } = await search({ ...pairedQuery, page: 2 }).expect(200);
        expect(body).toEqual({
          data: [],
          page: 2,
          limit: 10,
          total: 0,
          totalPages: 0,
        });
      });

      it('supports typed counts and cabin filtering on a one-way request', async () => {
        aggregateSearch.mockResolvedValue([
          { data: [flightRow], count: [{ total: 1 }] },
        ]);
        const { body } = await search({
          ...pairedQuery,
          returnDate: undefined,
        }).expect(200);
        expect(body.data[0]).toMatchObject({
          id: flightId.toHexString(),
          cabins: [cabin],
        });
        expect(body.data[0]).not.toHaveProperty('outbound');
        const pipeline = aggregateSearch.mock.calls[0][0] as PipelineStage[];
        expect(
          pipeline.find(
            (stage) => '$lookup' in stage && stage.$lookup.as === 'returnLeg',
          ),
        ).toBeUndefined();
      });

      it.each([
        { returnDate: '2027-02-29' },
        { returnDate: '2027-06-30T00:00:00Z' },
        { adults: 0 },
        { adults: undefined },
        { infants: 2 },
        { infants: -1 },
        { children: 0.5 },
        { children: '' },
        { passengers: 2 },
        { adults: Number.MAX_SAFE_INTEGER },
      ])(
        'rejects invalid dates or typed passenger counts %j',
        async (invalid) => {
          await search({ ...pairedQuery, ...invalid }).expect(400);
          expect(aggregateSearch).not.toHaveBeenCalled();
        },
      );
    });
  });

  describe('FLT-17 public flight details', () => {
    const economy = {
      id: cabinId.toHexString(),
      cabinClass: CabinClass.ECONOMY,
      availableSeats: 2,
      price: 249.5,
      currency: 'USD',
      freeBaggageCount: 1,
      maxBagWeightKg: 23,
    };
    const soldOut = {
      ...economy,
      id: new Types.ObjectId().toHexString(),
      cabinClass: CabinClass.BUSINESS,
      availableSeats: 0,
      freeBaggageCount: 2,
      maxBagWeightKg: 32,
    };
    const detailRow = {
      ...existingFlight,
      airline: { name: 'Example Airlines', code: 'M3' },
      durationMs: 19_200_000,
      cabins: [economy, soldOut],
    };

    it('serves a guest the shared schedule and all cabins plus the airline’s public policy fields', async () => {
      aggregateDetails.mockResolvedValue([detailRow]);
      getPolicy.mockResolvedValue({
        providerId: airlineId,
        updatedBy: admin._id,
        baggagePolicy: {
          extraBagFee: 35,
          maxExtraBags: 2,
          currency: 'USD',
          maxExtraWeightKg: 40,
          extraKgFee: 10,
          notes: 'Per checked bag',
        },
        cancellationTiers: [
          {
            minDaysBefore: 7,
            refundPercentage: 80,
            description: 'Advance cancellation',
            _id: new Types.ObjectId(),
          },
        ],
        cancellationNotes: 'Original payment method',
      });

      const { body } = await request(app.getHttpServer())
        .get(flightPath)
        .expect(200);
      expect(body).toEqual({
        id: flightId.toHexString(),
        flightNumber: 'MS543',
        airlineId: airlineId.toHexString(),
        airline: detailRow.airline,
        status: FlightStatus.SCHEDULED,
        departureAirport: {
          id: depId.toHexString(),
          iataCode: 'CAI',
          name: 'Cairo International Airport',
          timeZone: 'Africa/Cairo',
        },
        arrivalAirport: {
          id: arrId.toHexString(),
          iataCode: 'LHR',
          name: 'Heathrow Airport',
          timeZone: 'Europe/London',
        },
        departureTime: '2027-07-01T11:00:00.000Z',
        arrivalTime: '2027-07-01T16:20:00.000Z',
        departureLocalDate: '2027-07-01',
        departureLocalTime: '2027-07-01T14:00:00+03:00',
        arrivalLocalTime: '2027-07-01T17:20:00+01:00',
        durationMinutes: 320,
        cabins: [economy, soldOut],
        extraBaggagePolicy: {
          extraBagFee: 35,
          maxExtraBags: 2,
          currency: 'USD',
          notes: 'Per checked bag',
        },
        cancellationPolicy: {
          tiers: [
            {
              minDaysBefore: 7,
              refundPercentage: 80,
              description: 'Advance cancellation',
            },
          ],
          notes: 'Original payment method',
        },
      });
      expect(getPolicy).toHaveBeenCalledWith(
        'airline',
        airlineId.toHexString(),
      );
      const pipeline = aggregateDetails.mock.calls[0][0];
      expect(pipeline[0]).toEqual({
        $match: {
          _id: flightId,
          status: FlightStatus.SCHEDULED,
          departureTime: { $gt: new Date(Date.now()) },
        },
      });
      expect(pipeline).toContainEqual({
        $lookup: expect.objectContaining({
          from: 'airlines',
          pipeline: expect.arrayContaining([{ $match: { isActive: true } }]),
        }),
      });
      expect(pipeline).toContainEqual({ $unwind: '$airline' });
      expect(pipeline.at(-1)).toMatchObject({
        $project: {
          cabins: {
            $map: {
              in: {
                availableSeats: {
                  $max: [
                    0,
                    {
                      $subtract: [
                        '$$cabin.seatCount',
                        {
                          $add: [
                            { $ifNull: ['$$cabin.bookedSeats', 0] },
                            { $ifNull: ['$$cabin.heldSeats', 0] },
                          ],
                        },
                      ],
                    },
                  ],
                },
                freeBaggageCount: '$$cabin.freeBaggageCount',
                maxBagWeightKg: '$$cabin.maxBagWeightKg',
              },
            },
          },
        },
      });
    });

    it('keeps a fully sold-out flight visible and handles an absent baggage policy', async () => {
      aggregateDetails.mockResolvedValue([{ ...detailRow, cabins: [soldOut] }]);
      getPolicy.mockResolvedValue({
        baggagePolicy: null,
        cancellationTiers: [],
      });
      const { body } = await request(app.getHttpServer())
        .get(flightPath)
        .set('Cookie', cookie(traveler))
        .expect(200);
      expect(body).toMatchObject({
        cabins: [soldOut],
        extraBaggagePolicy: null,
        cancellationPolicy: { tiers: [], notes: '' },
      });
    });

    it('returns 404 for a missing or filtered-out flight without looking up policies', async () => {
      const { body } = await request(app.getHttpServer())
        .get(flightPath)
        .expect(404);
      expect(body.message).toBe('Flight not found');
      expect(getPolicy).not.toHaveBeenCalled();
    });

    it('returns 400 for a malformed flight ID', async () => {
      await request(app.getHttpServer()).get(`${path}/invalid-id`).expect(400);
      expect(aggregateDetails).not.toHaveBeenCalled();
    });

    it('still routes the literal search path to flight search', async () => {
      await request(app.getHttpServer())
        .get(searchPath)
        .query({
          origin: 'CAI',
          destination: 'LHR',
          departureDate: '2027-07-01',
          passengers: 1,
        })
        .expect(200);
      expect(aggregateSearch).toHaveBeenCalledTimes(1);
      expect(aggregateDetails).not.toHaveBeenCalled();
    });

    it('documents the public details schema and ID errors in Swagger', () => {
      const spec = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().build(),
      );
      const operation = spec.paths['/api/flights/{id}']?.get;
      expect(operation?.summary).toContain('FLT-17');
      expect(operation?.security).toBeUndefined();
      expect(Object.keys(operation?.responses ?? {})).toEqual(
        expect.arrayContaining(['200', '400', '404']),
      );
      expect(operation?.responses['200']).toMatchObject({
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/FlightDetailsDto' },
          },
        },
      });
    });
  });

  describe('FLT-30 departure cutoff', () => {
    const moderator = {
      ...assigned,
      id: assigned._id.toHexString(),
      providerId: airlineId.toHexString(),
    };
    const departureAt = existingFlight.departureTime.getTime();
    const originalActivity = assigned.lastActivityAt;

    beforeEach(() => {
      assigned.lastActivityAt = new Date(departureAt - 1);
    });

    afterEach(() => {
      assigned.lastActivityAt = originalActivity;
      jest.mocked(Date.now).mockReturnValue(Date.parse('2026-12-01T00:00:00Z'));
    });

    it.each([
      [-1, FlightStatus.SCHEDULED],
      [0, FlightStatus.DEPARTED],
      [1, FlightStatus.DEPARTED],
    ])('derives effective status at offset %i ms', async (offset, status) => {
      jest.mocked(Date.now).mockReturnValue(departureAt + offset);
      await expect(
        flights.findAssignedFlight(flightId, moderator),
      ).resolves.toMatchObject({ status });
      expect(existingFlight.status).toBe(FlightStatus.SCHEDULED);
    });

    it('preserves a cancellation after departure', async () => {
      jest.mocked(Date.now).mockReturnValue(departureAt + 1);
      findFlight.mockResolvedValue({
        ...existingFlight,
        status: FlightStatus.CANCELLED,
      });
      await expect(
        flights.findAssignedFlight(flightId, moderator),
      ).resolves.toMatchObject({
        status: FlightStatus.CANCELLED,
      });
    });

    it.each([0, 1])(
      'rejects all moderator writes at offset %i ms',
      async (offset) => {
        jest.mocked(Date.now).mockReturnValue(departureAt + offset);
        const auth = cookie(assigned);
        await request(app.getHttpServer())
          .patch(flightPath)
          .set('Cookie', auth)
          .send({ arrivalDateTime: '2027-07-01T18:00:00' })
          .expect(409);
        await request(app.getHttpServer())
          .post(cancelPath)
          .set('Cookie', auth)
          .send({ confirm: true })
          .expect(409);
        await request(app.getHttpServer())
          .post(cabinsPath)
          .set('Cookie', auth)
          .send(cabinPayload)
          .expect(409);
        await request(app.getHttpServer())
          .patch(cabinPath)
          .set('Cookie', auth)
          .send({ price: 300 })
          .expect(409);
        expect(writeSchedule).not.toHaveBeenCalled();
        expect(writeCancellation).not.toHaveBeenCalled();
        expect(writeCabins).not.toHaveBeenCalled();
      },
    );

    it('rechecks the old departure at write time after an earlier lookup', async () => {
      jest.mocked(Date.now).mockReturnValue(departureAt - 1);
      const auth = cookie(assigned);
      airportRows.mockImplementation(async () => {
        jest.mocked(Date.now).mockReturnValue(departureAt);
        return rowFixtures;
      });
      writeSchedule.mockResolvedValue(null);
      await request(app.getHttpServer())
        .patch(flightPath)
        .set('Cookie', auth)
        .send({ departureDateTime: '2027-07-01T15:00:00' })
        .expect(409);
      expect(writeSchedule).toHaveBeenCalledWith(
        expect.objectContaining({
          departureTime: {
            $eq: existingFlight.departureTime,
            $gt: existingFlight.departureTime,
          },
        }),
        expect.anything(),
        expect.anything(),
      );
    });
  });

  describe('FLT-29 flight bookings and passenger export', () => {
    const listPath = flightPath + '/bookings';
    const exportPath = flightPath + '/passengers/export';
    const first = {
      flightId,
      bookingReference: 'FLT-DEMO1',
      status: BookingStatus.CONFIRMED,
      cabinClass: CabinClass.ECONOMY,
      passengers: [
        {
          firstName: 'ليلى, "Demo"',
          lastName: 'Traveler\nTwo',
          seatNumber: '12A',
          type: PassengerType.ADULT,
          passportNumber: 'TEST_SECRET',
          dateOfBirth: '1988-01-01',
        },
        { firstName: 'Demo', lastName: 'Infant', type: PassengerType.INFANT },
      ],
    };
    const returning = {
      ...first,
      flightId: new Types.ObjectId(),
      returnFlightId: flightId,
      bookingReference: 'FLT-DEMO2',
      status: BookingStatus.CANCELLED,
      passengers: [{ firstName: '  =1+1', lastName: '＋2', seatNumber: '23B' }],
    };
    const csvHeader =
      'bookingReference,status,cabinClass,firstName,lastName,seatNumber\r\n';
    const filter = {
      airlineId,
      status: { $in: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED] },
      $or: [{ flightId }, { returnFlightId: flightId }],
    };

    function get(route: string, moderator = assigned) {
      return request(app.getHttpServer())
        .get(route)
        .set('Cookie', cookie(moderator));
    }

    it('lists both legs with fixed pagination, seat counts, and only the required fields', async () => {
      findFlight.mockResolvedValue({
        ...existingFlight,
        cabins: [
          {
            cabinClass: CabinClass.ECONOMY,
            seatCount: 10,
            heldSeats: 2,
            bookedSeats: 3,
          },
        ],
      });
      pageBookingRows.mockResolvedValue([first, returning]);
      countBookingRows.mockResolvedValue(12);
      const result = await get(listPath + '?page=2')
        .expect(200)
        .expect('Cache-Control', 'private, no-store');

      expect(result.body).toEqual({
        items: [
          {
            bookingReference: 'FLT-DEMO1',
            cabinClass: CabinClass.ECONOMY,
            status: BookingStatus.CONFIRMED,
            seats: 1,
            passengers: [
              {
                firstName: first.passengers[0].firstName,
                lastName: first.passengers[0].lastName,
                seatNumber: '12A',
              },
              { firstName: 'Demo', lastName: 'Infant', seatNumber: null },
            ],
          },
          {
            bookingReference: 'FLT-DEMO2',
            cabinClass: CabinClass.ECONOMY,
            status: BookingStatus.CANCELLED,
            seats: 1,
            passengers: [
              { firstName: '  =1+1', lastName: '＋2', seatNumber: null },
            ],
          },
        ],
        cabins: [{ cabinClass: CabinClass.ECONOMY, availableSeats: 5 }],
        total: 12,
        page: 2,
        pageSize: 10,
        totalPages: 2,
      });
      expect(pageBookingRows).toHaveBeenCalledWith(10, 10, {
        createdAt: -1,
        _id: -1,
      });
      expect(findBookingRows).toHaveBeenCalledWith(
        filter,
        expect.not.stringMatching(/passportNumber|dateOfBirth|userId/),
      );
      expect(countBookingRows).toHaveBeenCalledWith(filter);
    });

    it.each([listPath, exportPath])(
      'denies non-owners and validates the flight ID on %s',
      async (route) => {
        await get(route, otherAirlineModerator).expect(404);
        await get(route, admin).expect(403);
        await request(app.getHttpServer()).get(route).expect(401);
        await get(route.replace(flightId.toHexString(), 'bad-id')).expect(400);
        findFlight.mockResolvedValue(null);
        await get(route).expect(404);
        expect(findBookingRows).not.toHaveBeenCalled();
      },
    );

    it('returns an empty page and a header-only CSV', async () => {
      const result = await get(listPath).expect(200);
      expect(result.body).toEqual({
        items: [],
        cabins: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      });
      const file = await get(exportPath).expect(200);
      expect(file.text).toBe('\uFEFF' + csvHeader);
      await get(listPath + '?page=0').expect(400);
      await get(listPath + '?page=1.5').expect(400);
    });

    it('downloads UTF-8 escaped CSV for all qualifying passengers and closes its cursor', async () => {
      const close = jest.fn();
      streamBookingRows.mockReturnValue({
        close,
        async *[Symbol.asyncIterator]() {
          yield first;
          yield returning;
        },
      });
      const file = await get(exportPath)
        .expect(200)
        .expect('Content-Type', 'text/csv; charset=utf-8')
        .expect('Cache-Control', 'private, no-store')
        .expect(
          'Content-Disposition',
          `attachment; filename="flight-${flightId.toHexString()}-passengers.csv"`,
        );
      expect(file.text).toBe(
        '\uFEFF' +
          csvHeader +
          'FLT-DEMO1,CONFIRMED,ECONOMY,"ليلى, ""Demo""","Traveler\nTwo",12A\r\n' +
          'FLT-DEMO1,CONFIRMED,ECONOMY,Demo,Infant,\r\n' +
          "FLT-DEMO2,CANCELLED,ECONOMY,'  =1+1,'＋2,\r\n",
      );
      expect(findBookingRows).toHaveBeenCalledWith(filter, expect.any(String));
      expect(close).toHaveBeenCalledTimes(1);
      expect(pageBookingRows).not.toHaveBeenCalled();
    });

    it('documents both FLT-29 routes and their 200 content', () => {
      const spec = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().addCookieAuth(ACCESS_COOKIE).build(),
      );
      expect(
        spec.paths['/api/flights/{id}/bookings']?.get?.responses['200'],
      ).toMatchObject({
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/FlightBookingsResponseDto' },
          },
        },
      });
      expect(
        spec.paths['/api/flights/{id}/passengers/export']?.get?.responses[
          '200'
        ],
      ).toMatchObject({
        content: {
          'text/csv': { schema: { type: 'string', format: 'binary' } },
        },
      });
    });
  });

  describe('FLT-19 passenger details and FLT-21 booking summary', () => {
    const bookingPath = '/api/flight-bookings';
    const outboundCabin = {
      id: cabinId.toHexString(),
      cabinClass: CabinClass.ECONOMY,
      availableSeats: 2,
      currency: 'USD',
      price: 200,
      freeBaggageCount: 1,
      maxBagWeightKg: 23,
    };
    const airline = { name: 'Example Airlines', code: 'M3' };
    const outbound = { ...existingFlight, airline, cabins: [outboundCabin] };
    const returnCabin = {
      ...outboundCabin,
      id: new Types.ObjectId().toHexString(),
      price: 159.95,
      freeBaggageCount: 2,
      maxBagWeightKg: 20,
    };
    const inbound = {
      ...outbound,
      _id: new Types.ObjectId(),
      flightNumber: 'MS544',
      departureAirportId: arrId,
      arrivalAirportId: depId,
      departureTime: new Date('2027-07-04T08:00:00Z'),
      arrivalTime: new Date('2027-07-04T13:00:00Z'),
      departureLocalDate: '2027-07-04',
      cabins: [returnCabin],
    };
    const selection = {
      outbound: { flightId: flightId.toHexString(), cabinId: outboundCabin.id },
      return: { flightId: inbound._id.toHexString(), cabinId: returnCabin.id },
    };
    const adult = {
      firstName: 'Demo',
      lastName: 'Traveler',
      dateOfBirth: '1988-01-01',
      type: PassengerType.ADULT,
      passportNumber: 'TEST_DOCUMENT',
    };
    const child = {
      ...adult,
      dateOfBirth: '2019-01-01',
      type: PassengerType.CHILD,
    };
    const infant = {
      ...adult,
      dateOfBirth: '2026-02-01',
      type: PassengerType.INFANT,
    };

    beforeEach(() => {
      passengerFlights.mockResolvedValue([outbound, inbound]);
      getPolicy.mockResolvedValue({
        baggagePolicy: {
          extraBagFee: 35,
          maxExtraBags: 2,
          maxExtraWeightKg: 45,
          extraKgFee: 99,
          currency: 'USD',
        },
      });
    });

    function submit(body: object) {
      return request(app.getHttpServer())
        .post(bookingPath)
        .set('Cookie', cookie(traveler))
        .send(body);
    }

    it('previews the one-way party total without exposing passenger identity', async () => {
      const { body, text } = await submit({
        outbound: selection.outbound,
        passengers: [
          { ...adult, outboundExtraBagWeightsKg: [23] },
          child,
          infant,
        ],
      }).expect(200);
      expect(body).toMatchObject({
        outbound: {
          ...selection.outbound,
          airline,
          flightNumber: 'MS543',
          departureAirport: { iataCode: 'CAI', timeZone: 'Africa/Cairo' },
          arrivalAirport: { iataCode: 'LHR', timeZone: 'Europe/London' },
          departureTime: '2027-07-01T11:00:00.000Z',
          departureLocalTime: '2027-07-01T14:00:00+03:00',
          cabinClass: CabinClass.ECONOMY,
          freeBaggageCount: 1,
          maxBagWeightKg: 23,
          extraBaggage: [{ passengerNumber: 1, bagWeightsKg: [23] }],
          cabinFare: 200,
          infantFare: 20,
          basePrice: 420,
          baggageFee: 35,
        },
        tripType: 'ONE_WAY',
        passengerBreakdown: { adults: 1, children: 1, infants: 1 },
        passengerCount: 3,
        seatedPassengers: 2,
        basePrice: 420,
        baggageFee: 35,
        totalAmount: 455,
        currency: 'USD',
      });
      expect(body).not.toHaveProperty('return');
      expect(body).not.toHaveProperty('bookingId');
      expect(text).not.toMatch(
        /passportNumber|TEST_DOCUMENT|dateOfBirth|firstName|lastName/,
      );
      expect(getPolicy).toHaveBeenCalledWith(
        'airline',
        airlineId.toHexString(),
      );
    });

    it('uses both cabin fares and baggage allowances for a round trip', async () => {
      const { body } = await submit({
        ...selection,
        passengers: [
          {
            ...adult,
            outboundExtraBagWeightsKg: [23],
            returnExtraBagWeightsKg: [20, 18],
          },
          { ...child, returnExtraBagWeightsKg: [12] },
          infant,
        ],
      }).expect(200);
      expect(body).toMatchObject({
        tripType: 'ROUND_TRIP',
        passengerBreakdown: { adults: 1, children: 1, infants: 1 },
        outbound: {
          cabinFare: 200,
          basePrice: 420,
          freeBaggageCount: 1,
          baggageFee: 35,
        },
        return: {
          ...selection.return,
          flightNumber: 'MS544',
          departureAirport: { iataCode: 'LHR' },
          arrivalAirport: { iataCode: 'CAI' },
          freeBaggageCount: 2,
          maxBagWeightKg: 20,
          extraBaggage: [
            { passengerNumber: 1, bagWeightsKg: [20, 18] },
            { passengerNumber: 2, bagWeightsKg: [12] },
          ],
          cabinFare: 159.95,
          infantFare: 16,
          basePrice: 335.9,
          baggageFee: 105,
        },
        basePrice: 755.9,
        baggageFee: 140,
        totalAmount: 895.9,
      });
      expect(getPolicy).toHaveBeenCalledTimes(1);
    });

    it('accepts no extras without a configured baggage policy', async () => {
      getPolicy.mockResolvedValue({ baggagePolicy: null });
      const { body } = await submit({
        outbound: selection.outbound,
        passengers: [adult],
      }).expect(200);
      expect(body.baggageFee).toBe(0);
      expect(body.basePrice).toBe(200);
      expect(body.totalAmount).toBe(200);
      expect(body.outbound.extraBaggage).toEqual([]);
      expect(getPolicy).not.toHaveBeenCalled();
    });

    it('rejects client-supplied prices before loading any fare', async () => {
      await submit({
        outbound: selection.outbound,
        passengers: [adult],
        basePrice: 0.01,
        totalAmount: 0.01,
        currency: 'XXX',
      }).expect(400);
      expect(passengerFlights).not.toHaveBeenCalled();
    });

    it('rejects an invalid stored fare or a missing itinerary airport', async () => {
      const submission = { outbound: selection.outbound, passengers: [adult] };
      passengerFlights.mockResolvedValue([
        { ...outbound, cabins: [{ ...outboundCabin, price: 0 }] },
      ]);
      await submit(submission).expect(409);
      passengerFlights.mockResolvedValue([outbound]);
      airportRows.mockResolvedValue([rowFixtures[0]]);
      await submit(submission).expect(404);
    });

    it.each([
      { name: 'empty party', passengers: [] },
      { name: 'no adults', passengers: [child] },
      { name: 'more infants than adults', passengers: [adult, infant, infant] },
      { name: 'blank name', passengers: [{ ...adult, firstName: '   ' }] },
      {
        name: 'missing document',
        passengers: [{ ...adult, passportNumber: undefined }],
      },
      {
        name: 'missing date of birth',
        passengers: [{ ...adult, dateOfBirth: undefined }],
      },
      {
        name: 'impossible date',
        passengers: [{ ...adult, dateOfBirth: '1988-02-30' }],
      },
      {
        name: 'type does not match age',
        passengers: [{ ...adult, dateOfBirth: '2020-01-01' }],
      },
      {
        name: 'birth date in the future',
        passengers: [adult, { ...infant, dateOfBirth: '2027-01-01' }],
      },
      {
        name: 'non-positive bag weight',
        passengers: [{ ...adult, outboundExtraBagWeightsKg: [0] }],
      },
      {
        name: 'string bag weight',
        passengers: [{ ...adult, outboundExtraBagWeightsKg: ['5'] }],
      },
      {
        name: 'too many bags',
        passengers: [{ ...adult, outboundExtraBagWeightsKg: [1, 1, 1] }],
      },
      {
        name: 'overweight outbound bag',
        passengers: [{ ...adult, outboundExtraBagWeightsKg: [23.1] }],
      },
      {
        name: 'return bags on a one-way booking',
        passengers: [{ ...adult, returnExtraBagWeightsKg: [1] }],
      },
    ])('rejects invalid submission with $name', async ({ passengers }) => {
      const { text } = await submit({
        outbound: selection.outbound,
        passengers,
      }).expect(400);
      expect(text).not.toContain('TEST_DOCUMENT');
    });

    it.each([
      ['2025-07-03', infant],
      ['2015-07-03', child],
    ] as const)(
      'rejects a passenger whose type changes between legs',
      async (dateOfBirth, passenger) => {
        const { body } = await submit({
          ...selection,
          passengers: [adult, { ...passenger, dateOfBirth }],
        }).expect(400);
        expect(body.message).toContain('Passenger 2 type does not match');
      },
    );

    it('checks the return cabin weight limit, even when the outbound limit is higher', async () => {
      await submit({
        ...selection,
        passengers: [{ ...adult, returnExtraBagWeightsKg: [21] }],
      }).expect(400);
    });

    it('requires enough seats in the selected cabin on both legs', async () => {
      passengerFlights.mockResolvedValue([
        outbound,
        {
          ...inbound,
          cabins: [{ ...returnCabin, availableSeats: 1 }, outboundCabin],
        },
      ]);
      await submit({ ...selection, passengers: [adult, child, infant] }).expect(
        409,
      );
    });

    it.each([
      {
        name: 'a different airline',
        changes: { airlineId: new Types.ObjectId() },
      },
      {
        name: 'a different cabin class',
        changes: {
          cabins: [{ ...returnCabin, cabinClass: CabinClass.BUSINESS }],
        },
      },
      {
        name: 'an airport outside the reverse route',
        changes: { arrivalAirportId: alternativeAirportId },
      },
      {
        name: 'an invalid UTC sequence',
        changes: { departureTime: outbound.arrivalTime },
      },
    ])('rejects a return leg with $name', async ({ changes }) => {
      passengerFlights.mockResolvedValue([
        outbound,
        { ...inbound, ...changes },
      ]);
      await submit({ ...selection, passengers: [adult] }).expect(400);
    });

    it('rejects a cabin from another flight and a missing flight', async () => {
      await submit({
        outbound: { ...selection.outbound, cabinId: returnCabin.id },
        passengers: [adult],
      }).expect(404);
      passengerFlights.mockResolvedValue([outbound]);
      await submit({ ...selection, passengers: [adult] }).expect(404);
    });

    it('requires traveler authentication and rejects client-supplied references or fees', async () => {
      const body = { outbound: selection.outbound, passengers: [adult] };
      await request(app.getHttpServer())
        .post(bookingPath)
        .send(body)
        .expect(401);
      await request(app.getHttpServer())
        .post(bookingPath)
        .set('Cookie', cookie(assigned))
        .send(body)
        .expect(403);
      await submit({
        ...body,
        bookingId: new Types.ObjectId().toHexString(),
        holdId: new Types.ObjectId().toHexString(),
        userId: new Types.ObjectId().toHexString(),
        baggageFee: 0,
      }).expect(400);
      expect(passengerFlights).not.toHaveBeenCalled();
    });

    it('documents the redacted 200 response without identifying examples', () => {
      const spec = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().addCookieAuth('access_token').build(),
      );
      expect(spec.paths[bookingPath]?.post?.responses?.['200']).toMatchObject({
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/FlightBookingSummaryDto',
            },
          },
        },
      });
      expect(spec.components?.schemas?.FlightBookingPassengerDto).toMatchObject(
        {
          properties: {
            passportNumber: { writeOnly: true },
            dateOfBirth: { writeOnly: true },
          },
        },
      );
      expect(
        JSON.stringify(spec.components?.schemas?.FlightBookingPassengerDto),
      ).not.toContain('TEST_DOCUMENT');
    });
  });

  describe('FLT-04 cabin routes', () => {
    it('adds a unique cabin with a stable ID, configured currency and zero inventory counters', async () => {
      writeCabins.mockImplementation(
        async (_filter, update: { $push: { cabins: unknown } }) => ({
          cabins: [update.$push.cabins],
        }),
      );

      const { body } = await request(app.getHttpServer())
        .post(cabinsPath)
        .set('Cookie', cookie(assigned))
        .send(cabinPayload)
        .expect(201);

      expect(body).toEqual({
        ...cabinPayload,
        id: expect.stringMatching(/^[0-9a-f]{24}$/),
        currency: 'USD',
        bookedSeats: 0,
        heldSeats: 0,
      });
      expect(writeCabins).toHaveBeenCalledWith(
        {
          _id: flightId,
          airlineId,
          status: FlightStatus.SCHEDULED,
          departureTime: { $gt: new Date(Date.now()) },
          'cabins.cabinClass': { $ne: CabinClass.ECONOMY },
        },
        {
          $push: {
            cabins: expect.objectContaining({
              _id: new Types.ObjectId(body.id),
            }),
          },
        },
        { returnDocument: 'after', runValidators: true },
      );
    });

    it('patches only the supplied fields and returns the same cabin ID and counters', async () => {
      writeCabins.mockResolvedValue({
        cabins: [
          {
            ...cabinPayload,
            _id: cabinId,
            currency: 'USD',
            price: 279.99,
            bookedSeats: 20,
            heldSeats: 10,
          },
        ],
      });
      const { body } = await request(app.getHttpServer())
        .patch(cabinPath)
        .set('Cookie', cookie(assigned))
        .send({ price: 279.99 })
        .expect(200);

      expect(body).toEqual({
        ...cabinPayload,
        id: cabinId.toHexString(),
        currency: 'USD',
        price: 279.99,
        bookedSeats: 20,
        heldSeats: 10,
      });
      expect(writeCabins).toHaveBeenCalledWith(
        {
          _id: flightId,
          airlineId,
          status: FlightStatus.SCHEDULED,
          departureTime: { $gt: new Date(Date.now()) },
          'cabins._id': cabinId,
        },
        { $set: { 'cabins.$.price': 279.99 } },
        { returnDocument: 'after', runValidators: true },
      );
    });

    it('returns 409 when the atomic class check prevents a second cabin', async () => {
      writeCabins.mockResolvedValue(null);
      await request(app.getHttpServer())
        .post(cabinsPath)
        .set('Cookie', cookie(assigned))
        .send(cabinPayload)
        .expect(409);
    });

    it('returns 409 when selected-cabin capacity would be below booked plus held seats', async () => {
      writeCabins.mockResolvedValue(null);
      cabinExists.mockResolvedValue({ _id: flightId });
      const response = await request(app.getHttpServer())
        .patch(cabinPath)
        .set('Cookie', cookie(assigned))
        .send({ seatCount: 29 })
        .expect(409);

      expect(response.body.message).toContain('booked and held');
      expect(writeCabins.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          'cabins._id': cabinId,
          $expr: {
            $anyElementTrue: [
              {
                $map: {
                  input: { $ifNull: ['$cabins', []] },
                  as: 'cabin',
                  in: {
                    $and: [
                      { $eq: ['$$cabin._id', cabinId] },
                      {
                        $lte: [
                          {
                            $add: [
                              { $ifNull: ['$$cabin.bookedSeats', 0] },
                              { $ifNull: ['$$cabin.heldSeats', 0] },
                            ],
                          },
                          29,
                        ],
                      },
                    ],
                  },
                },
              },
            ],
          },
        }),
      );
    });

    it('returns 404 when the cabin ID belongs to a different flight', async () => {
      writeCabins.mockResolvedValue(null);
      cabinExists.mockResolvedValue(null);
      await request(app.getHttpServer())
        .patch(cabinPath)
        .set('Cookie', cookie(assigned))
        .send({ price: 279.99 })
        .expect(404);

      expect(cabinExists).toHaveBeenCalledWith({
        _id: flightId,
        airlineId,
        'cabins._id': cabinId,
      });
    });

    it.each([
      [undefined, 401],
      [suspended, 401],
      [traveler, 403],
      [admin, 403],
      [unassigned, 404],
      [otherAirlineModerator, 404],
    ] as const)(
      'denies ineligible accounts before either write (%#)',
      async (user, status) => {
        const createCabin = request(app.getHttpServer()).post(cabinsPath);
        const updateCabin = request(app.getHttpServer()).patch(cabinPath);
        if (user) {
          createCabin.set('Cookie', cookie(user));
          updateCabin.set('Cookie', cookie(user));
        }
        await createCabin.send(cabinPayload).expect(status);
        await updateCabin.send({ price: 279.99 }).expect(status);
        expect(writeCabins).not.toHaveBeenCalled();
      },
    );

    it.each([
      { cabinClass: 'INVALID' },
      { seatCount: 0 },
      { seatCount: 1.5 },
      { price: 0 },
      { price: 1e-7 },
      { price: 120.125 },
      { price: '120' },
      { freeBaggageCount: -1 },
      { freeBaggageCount: 0.5 },
      { maxBagWeightKg: -1 },
      { airlineId: airlineId.toHexString() },
      { _id: cabinId.toHexString() },
      { bookedSeats: 10 },
    ])('rejects invalid creation data %j', async (invalid) => {
      await request(app.getHttpServer())
        .post(cabinsPath)
        .set('Cookie', cookie(assigned))
        .send({ ...cabinPayload, ...invalid })
        .expect(400);
      expect(writeCabins).not.toHaveBeenCalled();
    });

    it.each([
      { cabinClass: CabinClass.FIRST },
      { id: cabinId.toHexString() },
      { currency: 'EUR' },
      { heldSeats: 10 },
      { seatCount: null },
      {},
    ])('rejects protected or invalid updates %j', async (invalid) => {
      await request(app.getHttpServer())
        .patch(cabinPath)
        .set('Cookie', cookie(assigned))
        .send(invalid)
        .expect(400);
      expect(writeCabins).not.toHaveBeenCalled();
    });

    it('returns 400 for malformed route IDs', async () => {
      await request(app.getHttpServer())
        .post(`${path}/invalid/cabins`)
        .set('Cookie', cookie(assigned))
        .send(cabinPayload)
        .expect(400);
      await request(app.getHttpServer())
        .patch(`${cabinsPath}/invalid`)
        .set('Cookie', cookie(assigned))
        .send({ price: 279.99 })
        .expect(400);
      expect(writeCabins).not.toHaveBeenCalled();
    });

    it('documents both FLT-04 operations with their cookie auth and responses', () => {
      const spec = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().addCookieAuth(ACCESS_COOKIE).build(),
      );
      for (const [operation, success] of [
        [spec.paths['/api/flights/{id}/cabins']?.post, '201'],
        [spec.paths['/api/flights/{id}/cabins/{cabinId}']?.patch, '200'],
      ] as const) {
        expect(operation?.summary).toContain('FLT-04');
        expect(operation?.security).toContainEqual({ cookie: [] });
        expect(Object.keys(operation?.responses ?? {})).toEqual(
          expect.arrayContaining([success, '400', '401', '403', '404', '409']),
        );
      }
    });
  });
});
