import {
  BadRequestException,
  type INestApplication,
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
import { Types } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ACCESS_COOKIE, AUTH_ERRORS } from '../auth/auth.constants';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ModeratorGuard } from '../auth/guards/moderator.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { AccountStatus, ProviderType, Role } from '../common/enums';
import { User } from '../users/schemas/user.schema';
import { MAX_AIRLINE_LOGO_BYTES } from './airline-logo.service';
import { AirlinesModule } from './airlines.module';
import { Airline } from './schemas/airline.schema';

jest.setTimeout(30_000);

type TestAccount = Pick<
  User,
  | 'role'
  | 'accountStatus'
  | 'providerType'
  | 'providerId'
  | 'mustChangePassword'
  | 'fullName'
  | 'email'
  | 'preferredCurrency'
> & { _id: Types.ObjectId };

type TestAirline = {
  _id: Types.ObjectId;
  name: string;
  code: string;
  logoFilename: string | null;
  isActive: boolean;
};

function pngAtSize(size: number): Buffer {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
    'base64',
  );
  const contents = Buffer.alloc(size);
  png.copy(contents);
  return contents;
}

async function removeTestUploads(directory: string): Promise<void> {
  const resolvedDirectory = await realpath(directory);
  if (
    dirname(resolvedDirectory) !== (await realpath(__dirname)) ||
    !basename(resolvedDirectory).startsWith('.http-test-')
  ) {
    throw new Error('Logo test directory resolved outside the test scope');
  }
  await rm(resolvedDirectory, { recursive: true });
}

function account(
  role: Role,
  airlineId: Types.ObjectId | null = null,
  accountStatus = AccountStatus.ACTIVE,
): TestAccount {
  const _id = new Types.ObjectId();
  return {
    _id,
    role,
    accountStatus,
    providerId: airlineId,
    providerType: airlineId ? ProviderType.AIRLINE : null,
    mustChangePassword: false,
    email: `${_id}@example.com`,
    fullName: 'Test Account',
    preferredCurrency: 'USD',
  };
}

describe('Airline profiles HTTP (FLT-01)', () => {
  const path = '/api/airlines';
  const airlineId = new Types.ObjectId();
  const otherAirlineId = new Types.ObjectId();
  const profilePath = `${path}/${airlineId}`;
  const secret = randomUUID();
  const signer = new JwtService({ secret });
  const admin = account(Role.ADMIN);
  const traveler = account(Role.USER);
  const moderator = account(Role.AIRLINE_MODERATOR, airlineId);
  const otherModerator = account(Role.AIRLINE_MODERATOR, otherAirlineId);
  const suspendedModerator = account(
    Role.AIRLINE_MODERATOR,
    airlineId,
    AccountStatus.SUSPENDED,
  );
  const accounts = new Map(
    [admin, traveler, moderator, otherModerator, suspendedModerator].map(
      (record) => [String(record._id), record],
    ),
  );
  const airlines = new Map<string, TestAirline>();
  const userModel = {
    findById: jest.fn((id: string) => ({
      lean: async () => {
        const user = accounts.get(id);
        return user ? { ...user, lastActivityAt: new Date() } : null;
      },
    })),
    updateOne: jest.fn(),
  };
  const airlineModel = {
    create: jest.fn(
      async (
        input: Pick<TestAirline, 'name' | 'code'> & Partial<TestAirline>,
      ) => {
        const record: TestAirline = {
          _id: new Types.ObjectId(),
          name: input.name,
          code: input.code,
          logoFilename: input.logoFilename ?? null,
          isActive: input.isActive ?? true,
        };
        airlines.set(String(record._id), record);
        return { ...record, toObject: () => record };
      },
    ),
    findById: jest.fn((id: string) => ({
      lean: () => ({ exec: async () => airlines.get(String(id)) ?? null }),
    })),
    findByIdAndUpdate: jest.fn(
      (
        id: string,
        changes: { $set: Partial<TestAirline> },
        options: { returnDocument: 'before' | 'after' },
      ) => ({
        lean: () => ({
          exec: async () => {
            const previous = airlines.get(String(id));
            if (!previous) return null;
            const updated = { ...previous, ...changes.$set };
            airlines.set(String(id), updated);
            return options.returnDocument === 'before' ? previous : updated;
          },
        }),
      }),
    ),
  };

  const originalUploadDirectory = process.env.UPLOAD_DIR;
  let app: INestApplication<App>;
  let uploadDirectory: string | undefined;

  function accessCookie(user: TestAccount, role = user.role): string {
    const token = signer.sign({ sub: String(user._id), role, typ: 'access' });
    return `${ACCESS_COOKIE}=${token}`;
  }

  beforeAll(async () => {
    uploadDirectory = await mkdtemp(join(__dirname, '.http-test-'));
    process.env.UPLOAD_DIR = relative(process.cwd(), uploadDirectory);

    const module = await Test.createTestingModule({
      imports: [
        AirlinesModule,
        PassportModule,
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [() => ({ JWT_ACCESS_SECRET: secret })],
        }),
      ],
      providers: [
        JwtStrategy,
        { provide: getModelToken(User.name), useValue: userModel },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: APP_GUARD, useClass: ModeratorGuard },
      ],
    })
      .overrideProvider(getModelToken(Airline.name))
      .useValue(airlineModel)
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        exceptionFactory: (errors) =>
          new BadRequestException({
            statusCode: 400,
            error: 'Bad Request',
            message: 'Validation failed',
            details: errors.map(({ property, constraints }) => ({
              property,
              constraints,
            })),
            timestamp: new Date().toISOString(),
          }),
      }),
    );
    await app.listen(0, '127.0.0.1');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    airlines.clear();
    airlines.set(String(airlineId), {
      _id: airlineId,
      name: 'Example Air',
      code: 'EA',
      logoFilename: null,
      isActive: true,
    });
    airlines.set(String(otherAirlineId), {
      _id: otherAirlineId,
      name: 'Another Air',
      code: 'AA',
      logoFilename: null,
      isActive: true,
    });
  });

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      if (originalUploadDirectory === undefined) {
        delete process.env.UPLOAD_DIR;
      } else {
        process.env.UPLOAD_DIR = originalUploadDirectory;
      }
      if (uploadDirectory) await removeTestUploads(uploadDirectory);
    }
  });

  describe('POST /api/airlines', () => {
    it('creates an active airline for an administrator and trims profile fields', async () => {
      const { body } = await request(app.getHttpServer())
        .post(path)
        .set('Cookie', accessCookie(admin))
        .send({ name: '  Example Airlines  ', code: '  EX  ' })
        .expect(201);

      expect(body).toEqual({
        id: expect.any(String),
        name: 'Example Airlines',
        code: 'EX',
        logoUrl: null,
        isActive: true,
      });
    });

    it('accepts multipart profile fields and rejects an unsupported logo', async () => {
      await request(app.getHttpServer())
        .post(path)
        .set('Cookie', accessCookie(admin))
        .field('name', 'Multipart Air')
        .field('code', 'MA')
        .expect(201);

      airlineModel.create.mockClear();
      await request(app.getHttpServer())
        .post(path)
        .set('Cookie', accessCookie(admin))
        .field('name', 'Invalid Logo Air')
        .field('code', 'IL')
        .attach('logo', Buffer.from('invalid test image'), {
          filename: 'logo.txt',
          contentType: 'text/plain',
        })
        .expect(400);
      expect(airlineModel.create).not.toHaveBeenCalled();
    });

    it('stores a PNG at the inclusive logo size limit', async () => {
      const image = pngAtSize(MAX_AIRLINE_LOGO_BYTES);
      const { body } = await request(app.getHttpServer())
        .post(path)
        .set('Cookie', accessCookie(admin))
        .field('name', 'Image Air')
        .field('code', 'IA')
        .attach('logo', image, {
          filename: 'original.png',
          contentType: 'image/png',
        })
        .expect(201);

      const filename = airlines.get(body.id)?.logoFilename;
      if (!filename || !uploadDirectory) {
        throw new Error('The logo filename was not persisted');
      }
      expect(filename).not.toBe('original.png');
      expect(body.logoUrl).toContain(`/uploads/airlines/${filename}`);
      const storedImage = await readFile(
        join(uploadDirectory, 'airlines', filename),
      );
      expect(storedImage.equals(image)).toBe(true);
    });

    it('rejects a PNG one byte above the logo size limit before writing the profile', async () => {
      await request(app.getHttpServer())
        .post(path)
        .set('Cookie', accessCookie(admin))
        .field('name', 'Oversized Logo Air')
        .field('code', 'OL')
        .attach('logo', pngAtSize(MAX_AIRLINE_LOGO_BYTES + 1), {
          filename: 'oversized.png',
          contentType: 'image/png',
        })
        .expect(413);
      expect(airlineModel.create).not.toHaveBeenCalled();
    });

    it('requires an authenticated account', async () => {
      await request(app.getHttpServer())
        .post(path)
        .send({ name: 'Example Airlines', code: 'EX' })
        .expect(401);
      expect(airlineModel.create).not.toHaveBeenCalled();
    });

    it.each([traveler, moderator])(
      'forbids $role using the server-side account role',
      async (user) => {
        await request(app.getHttpServer())
          .post(path)
          .set('Cookie', accessCookie(user, Role.ADMIN))
          .send({ name: 'Example Airlines', code: 'EX' })
          .expect(403);
        expect(airlineModel.create).not.toHaveBeenCalled();
      },
    );

    it.each([
      { name: 'Example Airlines' },
      { name: '   ', code: 'EX' },
      { name: 'Example Airlines', code: 55 },
      { name: 'Example Airlines', code: 'EX', isActive: false },
    ])('rejects invalid creation input %j', async (body) => {
      await request(app.getHttpServer())
        .post(path)
        .set('Cookie', accessCookie(admin))
        .send(body)
        .expect(400);
      expect(airlineModel.create).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/airlines/:id', () => {
    it.each([admin, moderator])(
      'returns the profile for $role',
      async (user) => {
        const { body } = await request(app.getHttpServer())
          .get(profilePath)
          .set('Cookie', accessCookie(user))
          .expect(200);

        expect(body).toEqual({
          id: String(airlineId),
          name: 'Example Air',
          code: 'EA',
          logoUrl: null,
          isActive: true,
        });
      },
    );

    it('requires authentication and restricts other roles and providers', async () => {
      const server = request(app.getHttpServer());
      await server.get(profilePath).expect(401);
      await server
        .get(profilePath)
        .set('Cookie', accessCookie(traveler))
        .expect(403);
      await server
        .get(profilePath)
        .set('Cookie', accessCookie(otherModerator))
        .expect(403);
      expect(airlineModel.findById).not.toHaveBeenCalled();
    });

    it('returns a clear validation error for a malformed id', async () => {
      const { body } = await request(app.getHttpServer())
        .get(`${path}/invalid-id`)
        .set('Cookie', accessCookie(admin))
        .expect(400);
      expect(body.message).toContain('Invalid MongoDB ObjectId');
      expect(airlineModel.findById).not.toHaveBeenCalled();
    });

    it('returns 404 for a missing airline', async () => {
      await request(app.getHttpServer())
        .get(`${path}/${new Types.ObjectId()}`)
        .set('Cookie', accessCookie(admin))
        .expect(404);
    });

    it('returns 404 if the assigned airline no longer exists', async () => {
      airlines.delete(String(airlineId));
      await request(app.getHttpServer())
        .get(profilePath)
        .set('Cookie', accessCookie(moderator))
        .expect(404);
      expect(airlineModel.findById).toHaveBeenCalledWith(String(airlineId));
    });
  });

  describe('PATCH /api/airlines/:id', () => {
    it('updates only the submitted profile fields for the assigned moderator', async () => {
      const { body } = await request(app.getHttpServer())
        .patch(profilePath)
        .set('Cookie', accessCookie(moderator))
        .send({ name: '  Updated Air  ' })
        .expect(200);

      expect(body).toEqual({
        id: String(airlineId),
        name: 'Updated Air',
        code: 'EA',
        logoUrl: null,
        isActive: true,
      });
      expect(airlines.get(String(airlineId))?.name).toBe('Updated Air');
    });

    it('removes the previous logo after a moderator replaces it', async () => {
      const server = request(app.getHttpServer());
      await server
        .patch(profilePath)
        .set('Cookie', accessCookie(moderator))
        .attach('logo', pngAtSize(128), {
          filename: 'previous.png',
          contentType: 'image/png',
        })
        .expect(200);
      const previousFilename = airlines.get(String(airlineId))?.logoFilename;
      if (!previousFilename || !uploadDirectory) {
        throw new Error('The initial logo filename was not persisted');
      }
      const previousPath = join(uploadDirectory, 'airlines', previousFilename);
      expect((await readFile(previousPath)).length).toBe(128);

      const newImage = pngAtSize(256);
      await server
        .patch(profilePath)
        .set('Cookie', accessCookie(moderator))
        .attach('logo', newImage, {
          filename: 'replacement.png',
          contentType: 'image/png',
        })
        .expect(200);
      const newFilename = airlines.get(String(airlineId))?.logoFilename;
      if (!newFilename)
        throw new Error('The new logo filename was not persisted');
      expect(newFilename).not.toBe(previousFilename);
      const storedImage = await readFile(
        join(uploadDirectory, 'airlines', newFilename),
      );
      expect(storedImage.equals(newImage)).toBe(true);
      await expect(readFile(previousPath)).rejects.toMatchObject({
        code: 'ENOENT',
      });
    });

    it('forbids a moderator assigned to another airline before accessing its record', async () => {
      await request(app.getHttpServer())
        .patch(profilePath)
        .set('Cookie', accessCookie(otherModerator))
        .send({ name: 'Unauthorized update' })
        .expect(403);
      expect(airlineModel.findById).not.toHaveBeenCalled();
      expect(airlineModel.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it('denies a suspended moderator with an otherwise valid cookie', async () => {
      const { body } = await request(app.getHttpServer())
        .patch(profilePath)
        .set('Cookie', accessCookie(suspendedModerator))
        .send({ name: 'Unauthorized update' })
        .expect(401);
      expect(body.code).toBe(AUTH_ERRORS.ACCOUNT_INACTIVE);
      expect(airlineModel.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it('rejects unauthenticated requests and other roles', async () => {
      const server = request(app.getHttpServer());
      const body = { name: 'Unauthorized update' };
      await server.patch(profilePath).send(body).expect(401);
      await server
        .patch(profilePath)
        .set('Cookie', accessCookie(admin))
        .send(body)
        .expect(403);
      await server
        .patch(profilePath)
        .set('Cookie', accessCookie(traveler))
        .send(body)
        .expect(403);
      expect(airlineModel.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it.each([
      { isActive: false },
      { airlineId: String(otherAirlineId) },
      { providerId: String(otherAirlineId) },
      { moderatorId: String(otherModerator._id) },
      { _id: String(otherAirlineId) },
      { logoFilename: 'client-controlled.png' },
      { name: null },
      { code: '  ' },
      { code: 55 },
    ])('rejects protected fields and invalid values %j', async (input) => {
      await request(app.getHttpServer())
        .patch(profilePath)
        .set('Cookie', accessCookie(moderator))
        .send({ name: 'Valid name', ...input })
        .expect(400);
      expect(airlineModel.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it('returns 404 if the assigned airline no longer exists', async () => {
      airlines.delete(String(airlineId));
      await request(app.getHttpServer())
        .patch(profilePath)
        .set('Cookie', accessCookie(moderator))
        .send({ name: 'Missing airline update' })
        .expect(404);
    });
  });

  it('registers and documents the three authenticated endpoints in Swagger', () => {
    const config = new DocumentBuilder().addCookieAuth('jwt').build();
    const document = SwaggerModule.createDocument(app, config);
    const create = document.paths[path]?.post;
    const retrieve = document.paths[`${path}/{id}`]?.get;
    const update = document.paths[`${path}/{id}`]?.patch;

    for (const operation of [create, retrieve, update]) {
      expect(operation?.summary).toContain('FLT-01');
      expect(operation?.security).toContainEqual({ cookie: [] });
    }
    expect(create?.requestBody).toBeDefined();
    expect(create?.responses['201']).toBeDefined();
    expect(retrieve?.responses['403']).toBeDefined();
    expect(retrieve?.responses['404']).toBeDefined();
    expect(update?.requestBody).toBeDefined();
    expect(update?.responses['403']).toBeDefined();
  });
});
