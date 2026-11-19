import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Error as MongooseError, model, mongo, Types } from 'mongoose';
import { Readable } from 'node:stream';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { AccountStatus, ProviderType, Role } from '../common/enums';
import { AirlineLogoService } from './airline-logo.service';
import { AirlinesService } from './airlines.service';
import { Airline, AirlineSchema } from './schemas/airline.schema';

const AirlineDocument = model<Airline>('AirlineServiceTest', AirlineSchema);
const airlineId = new Types.ObjectId();
const otherAirlineId = new Types.ObjectId();
const moderatorId = new Types.ObjectId();
const moderator: AuthUser = {
  _id: moderatorId,
  id: String(moderatorId),
  email: 'moderator@example.com',
  fullName: 'Airline Moderator',
  role: Role.AIRLINE_MODERATOR,
  accountStatus: AccountStatus.ACTIVE,
  providerType: ProviderType.AIRLINE,
  providerId: String(airlineId),
  mustChangePassword: false,
  preferredCurrency: 'USD',
};

const profile = { name: 'Nile Air', code: 'NP' };
const originalAirline = {
  _id: airlineId,
  ...profile,
  isActive: true,
  logoFilename: null,
};
const filename = 'cb630229-987a-4cd9-8c8c-0c93a9a8ec91.png';
const oldFilename = 'fb108a8c-fe5b-4bdc-8fb9-e425edb21300.png';
const logoUrl = `http://localhost:3000/uploads/airlines/${filename}`;
const logo: Express.Multer.File = {
  buffer: Buffer.from('test file passed to mocked storage'),
  destination: '',
  encoding: '7bit',
  fieldname: 'logo',
  filename: '',
  mimetype: 'image/png',
  originalname: 'logo.png',
  path: '',
  size: 34,
  stream: Readable.from([]),
};

function leanResult<T>(result: T) {
  return { lean: () => ({ exec: () => Promise.resolve(result) }) };
}

function failedLeanResult(error: Error) {
  return { lean: () => ({ exec: () => Promise.reject(error) }) };
}

describe('AirlinesService', () => {
  let service: AirlinesService;
  let modelMock: {
    create: jest.Mock;
    findById: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    exists: jest.Mock;
  };
  let logos: {
    save: jest.Mock;
    publicUrl: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    modelMock = {
      create: jest
        .fn()
        .mockImplementation((fields: Partial<Airline>) =>
          Promise.resolve(new AirlineDocument({ _id: airlineId, ...fields })),
        ),
      findById: jest.fn().mockReturnValue(leanResult(originalAirline)),
      findByIdAndUpdate: jest.fn(),
      exists: jest.fn(),
    };
    logos = {
      save: jest.fn().mockResolvedValue(filename),
      publicUrl: jest
        .fn()
        .mockImplementation((logoFilename: string | null) =>
          logoFilename ? logoUrl : null,
        ),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    const module = await Test.createTestingModule({
      providers: [
        AirlinesService,
        { provide: getModelToken(Airline.name), useValue: modelMock },
        { provide: AirlineLogoService, useValue: logos },
      ],
    }).compile();
    service = module.get(AirlinesService);
  });

  it('creates an airline with the schema default active status', async () => {
    await expect(service.create(profile)).resolves.toEqual({
      id: String(airlineId),
      ...profile,
      logoUrl: null,
      isActive: true,
    });
    expect(modelMock.create).toHaveBeenCalledWith({
      ...profile,
      logoFilename: null,
    });
    expect(logos.save).not.toHaveBeenCalled();
  });

  it('retrieves an airline for internal consumers', async () => {
    await expect(service.findOne(String(airlineId))).resolves.toEqual({
      id: String(airlineId),
      ...profile,
      logoUrl: null,
      isActive: true,
    });
    expect(modelMock.findById).toHaveBeenCalledWith(String(airlineId));
  });

  it('throws when the airline is missing', async () => {
    modelMock.findById.mockReturnValue(leanResult(null));

    await expect(service.findOne(String(airlineId))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('preserves the internal existence check', async () => {
    modelMock.exists
      .mockReturnValueOnce({ exec: () => Promise.resolve({ _id: airlineId }) })
      .mockReturnValueOnce({ exec: () => Promise.resolve(null) });

    await expect(service.exists(String(airlineId))).resolves.toBe(true);
    await expect(service.exists(String(otherAirlineId))).resolves.toBe(false);
  });

  it('updates only supplied profile fields', async () => {
    modelMock.findByIdAndUpdate.mockReturnValue(leanResult(originalAirline));

    await expect(
      service.update(String(airlineId), { name: 'Nile Airways' }, moderator),
    ).resolves.toMatchObject({
      name: 'Nile Airways',
      code: 'NP',
      isActive: true,
    });
    expect(modelMock.findByIdAndUpdate).toHaveBeenCalledWith(
      String(airlineId),
      { $set: { name: 'Nile Airways' } },
      { returnDocument: 'before', runValidators: true },
    );
  });

  it.each(['isActive', '_id', 'providerId', 'logoFilename'])(
    'rejects an attempt to update protected field %s',
    async (field) => {
      const body = { name: 'Changed name', [field]: 'client value' };

      await expect(
        service.update(String(airlineId), body, moderator),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(modelMock.findByIdAndUpdate).not.toHaveBeenCalled();
    },
  );

  it('rejects another airline before looking up or changing the record', async () => {
    await expect(
      service.update(String(otherAirlineId), { code: 'ZZ' }, moderator, logo),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(modelMock.findById).not.toHaveBeenCalled();
    expect(modelMock.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(logos.save).not.toHaveBeenCalled();
  });

  it('replaces a logo and cleans up the file returned by the update', async () => {
    modelMock.findByIdAndUpdate.mockReturnValue(
      leanResult({ ...originalAirline, logoFilename: oldFilename }),
    );

    await expect(
      service.update(String(airlineId), {}, moderator, logo),
    ).resolves.toMatchObject({ logoUrl });
    expect(logos.save).toHaveBeenCalledWith(logo);
    expect(modelMock.findByIdAndUpdate).toHaveBeenCalledWith(
      String(airlineId),
      { $set: { logoFilename: filename } },
      { returnDocument: 'before', runValidators: true },
    );
    expect(logos.remove).toHaveBeenCalledWith(oldFilename);
  });

  it('keeps the latest logo when overlapping replacements finish out of order', async () => {
    const latestFilename = 'b28f25b1-21a4-43fb-af1b-cf54388fd3ff.png';
    logos.save
      .mockResolvedValueOnce(filename)
      .mockResolvedValueOnce(latestFilename);
    let storedAirline = { ...originalAirline, logoFilename: oldFilename };

    let markFirstWriteApplied!: () => void;
    const firstWriteApplied = new Promise<void>((resolve) => {
      markFirstWriteApplied = resolve;
    });
    let finishFirstReply!: () => void;
    const firstReply = new Promise<void>((resolve) => {
      finishFirstReply = resolve;
    });
    modelMock.findByIdAndUpdate.mockImplementation(
      (_id: string, { $set }: { $set: { logoFilename: string } }) => ({
        lean: () => ({
          exec: async () => {
            const previous = storedAirline;
            storedAirline = { ...previous, ...$set };
            if ($set.logoFilename === filename) {
              markFirstWriteApplied();
              await firstReply;
            }
            return previous;
          },
        }),
      }),
    );

    const firstUpdate = service.update(String(airlineId), {}, moderator, logo);
    await firstWriteApplied;
    try {
      await service.update(String(airlineId), {}, moderator, logo);
      expect(logos.remove.mock.calls).toEqual([[filename]]);
    } finally {
      finishFirstReply();
    }
    await firstUpdate;

    expect(storedAirline.logoFilename).toBe(latestFilename);
    expect(logos.remove.mock.calls).toEqual([[filename], [oldFilename]]);
  });

  it('removes only the fresh logo when MongoDB rejects the updated document', async () => {
    const failure = new mongo.MongoServerError({
      code: 121,
      errmsg: 'Document failed validation with collection details',
    });
    modelMock.findByIdAndUpdate.mockReturnValue(failedLeanResult(failure));

    await expect(
      service.update(String(airlineId), {}, moderator, logo),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Invalid airline profile',
    });
    expect(logos.remove.mock.calls).toEqual([[filename]]);
  });

  it.each([
    [
      'network failure',
      new mongo.MongoNetworkError('Connection closed before reply'),
    ],
    [
      'write concern failure',
      new mongo.MongoWriteConcernError({
        ok: 1,
        writeConcernError: {
          code: 64,
          errmsg: 'Waiting for replication timed out',
        },
      }),
    ],
  ])('preserves both files after an ambiguous %s', async (_kind, failure) => {
    modelMock.findByIdAndUpdate.mockReturnValue(failedLeanResult(failure));

    await expect(
      service.update(String(airlineId), {}, moderator, logo),
    ).rejects.toBe(failure);
    expect(logos.remove).not.toHaveBeenCalled();
  });

  it('removes the fresh logo when the driver confirms no writes were performed', async () => {
    const failure = new mongo.MongoServerError({
      code: 91,
      errmsg: 'Server is shutting down',
      errorLabels: [mongo.MongoErrorLabel.NoWritesPerformed],
    });
    modelMock.findByIdAndUpdate.mockReturnValue(failedLeanResult(failure));

    await expect(
      service.update(String(airlineId), {}, moderator, logo),
    ).rejects.toBe(failure);
    expect(logos.remove.mock.calls).toEqual([[filename]]);
  });

  it('removes an unused upload when the target airline is missing', async () => {
    modelMock.findByIdAndUpdate.mockReturnValue(leanResult(null));

    await expect(
      service.update(String(airlineId), {}, moderator, logo),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(logos.remove).toHaveBeenCalledWith(filename);
  });

  it('turns schema validation failures into a safe 400 and removes the unused upload', async () => {
    modelMock.create.mockRejectedValue(new MongooseError.ValidationError());

    await expect(service.create(profile, logo)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(logos.remove).toHaveBeenCalledWith(filename);
  });

  it('keeps the fresh upload when a failed response leaves the write outcome unknown', async () => {
    const failure = new Error('Write outcome unknown');
    modelMock.create.mockRejectedValue(failure);

    await expect(service.create(profile, logo)).rejects.toBe(failure);
    expect(logos.remove).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'sets isActive to %s and only updates the airline status',
    async (isActive) => {
      modelMock.findByIdAndUpdate.mockReturnValue(
        leanResult({ ...originalAirline, isActive }),
      );

      await expect(
        service.setActive(String(airlineId), isActive),
      ).resolves.toEqual({
        id: String(airlineId),
        ...profile,
        logoUrl: null,
        isActive,
      });
      expect(modelMock.findByIdAndUpdate).toHaveBeenCalledWith(
        String(airlineId),
        { $set: { isActive } },
        { returnDocument: 'after', runValidators: true },
      );
      expect(logos.remove).not.toHaveBeenCalled();
    },
  );

  it('throws when status is set for a missing airline', async () => {
    modelMock.findByIdAndUpdate.mockReturnValue(leanResult(null));

    await expect(
      service.setActive(String(airlineId), false),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
