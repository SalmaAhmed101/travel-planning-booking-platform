import {
  type INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { PassportModule } from '@nestjs/passport';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { model, mongo, Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AirlinesService } from '../airlines/airlines.service';
import { Airline } from '../airlines/schemas/airline.schema';
import { ACCESS_COOKIE } from '../auth/auth.constants';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import {
  AccountStatus,
  CabinClass,
  FlightStatus,
  ProviderType,
  Role,
} from '../common/enums';
import { Airport } from '../reference-data/schemas/reference-data.schema';
import { User } from '../users/schemas/user.schema';
import { FlightsModule } from './flights.module';
import { Flight, FlightSchema } from './schemas/flight.schema';

jest.setTimeout(30_000);
const FlightDocument = model<Flight>('Flt03HttpSpecFlight', FlightSchema);
const airlineId = new Types.ObjectId();
const depId = new Types.ObjectId();
const arrId = new Types.ObjectId();
const path = '/api/flights';
const flightId = new Types.ObjectId();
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
  { _id: depId, time_zone: 'Africa/Cairo' },
  { _id: arrId, time_zone: 'Europe/London' },
];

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
  const create = jest.fn();
  const createIndexes = jest.fn();
  const airportRows = jest.fn();
  const findAirline = jest.fn();
  const findFlight = jest.fn();
  const writeCabins = jest.fn();
  const cabinExists = jest.fn();

  function projectedQuery(exec: () => Promise<unknown>) {
    return { select: () => ({ lean: () => ({ exec }) }) };
  }

  beforeAll(async () => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-01T00:00:00Z'));
    const module = await Test.createTestingModule({
      imports: [
        FlightsModule,
        PassportModule,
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
      .useValue({})
      .overrideProvider(AirlinesService)
      .useValue({ findOne: findAirline })
      .overrideProvider(getModelToken(Airport.name))
      .useValue({
        find: () => ({
          select: () => ({ lean: () => ({ exec: airportRows }) }),
        }),
      })
      .overrideProvider(getModelToken(Flight.name))
      .useValue({
        create,
        createIndexes,
        findById: () => projectedQuery(findFlight),
        findOneAndUpdate: (...args: unknown[]) =>
          projectedQuery(() => writeCabins(...args)),
        exists: cabinExists,
      })
      .compile();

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
    findAirline
      .mockReset()
      .mockResolvedValue({ id: airlineId.toHexString(), isActive: true });
    findFlight
      .mockReset()
      .mockResolvedValue({ airlineId, status: FlightStatus.SCHEDULED });
    writeCabins.mockReset();
    cabinExists.mockReset();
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
