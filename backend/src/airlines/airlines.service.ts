import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Error as MongooseError, Model, mongo, Types } from 'mongoose';
import { AUTH_ERRORS } from '../auth/auth.constants';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { assertModeratorOf } from '../auth/utils/moderator.util';
import { ProviderType, Role } from '../common/enums';
import { AirlineLogoService } from './airline-logo.service';
import type { AirlineResponseDto } from './dto/airline-response.dto';
import type { CreateAirlineDto } from './dto/create-airline.dto';
import type { UpdateAirlineDto } from './dto/update-airline.dto';
import { Airline } from './schemas/airline.schema';

const DOCUMENT_VALIDATION_FAILURE = 121;

type AirlineRecord = Pick<
  Airline,
  'name' | 'code' | 'logoFilename' | 'isActive'
> & {
  _id: Types.ObjectId;
};

@Injectable()
export class AirlinesService {
  constructor(
    @InjectModel(Airline.name) private readonly airlineModel: Model<Airline>,
    private readonly airlineLogos: AirlineLogoService,
  ) {}

  async create(
    dto: CreateAirlineDto,
    logo?: Express.Multer.File,
  ): Promise<AirlineResponseDto> {
    const uploadedFilename = logo
      ? await this.airlineLogos.save(logo)
      : undefined;
    const storedLogo = uploadedFilename ?? dto.logoUrl ?? null;
    const airline = await this.persistProfile(uploadedFilename, () =>
      this.airlineModel.create({
        name: dto.name,
        code: dto.code,
        logoFilename: storedLogo,
      }),
    );
    return this.toResponse(airline);
  }

  async findOne(id: string): Promise<AirlineResponseDto> {
    const airline = await this.airlineModel
      .findById(id)
      .lean<AirlineRecord>()
      .exec();
    if (!airline) {
      throw new NotFoundException('Airline not found');
    }
    return this.toResponse(airline);
  }

  async exists(id: string): Promise<boolean> {
    return (await this.airlineModel.exists({ _id: id }).exec()) !== null;
  }

  getProfile(id: string, user: AuthUser): Promise<AirlineResponseDto> {
    this.assertProfileAccess(user, id, 'view');
    return this.findOne(id);
  }

  async update(
    id: string,
    dto: UpdateAirlineDto,
    user: AuthUser,
    logo?: Express.Multer.File,
  ): Promise<AirlineResponseDto> {
    this.assertProfileAccess(user, id, 'edit');

    const { name, code, logoUrl, ...unexpectedFields } = dto;
    if (Object.keys(unexpectedFields).length > 0) {
      throw new BadRequestException(
        'Only airline profile fields can be updated',
      );
    }
    if (
      name === undefined &&
      code === undefined &&
      logoUrl === undefined &&
      !logo
    ) {
      throw new BadRequestException('No airline profile fields to update');
    }

    const changes: Partial<Pick<Airline, 'name' | 'code' | 'logoFilename'>> =
      {};
    if (name !== undefined) changes.name = name.trim();
    if (code !== undefined) changes.code = code.trim();
    const logoFilename = logo ? await this.airlineLogos.save(logo) : undefined;
    if (logoFilename) {
      changes.logoFilename = logoFilename;
    } else if (logoUrl !== undefined) {
      changes.logoFilename = logoUrl.trim();
    }

    // Use the pre-update document so concurrent replacements each clean up
    // only the file that their own atomic update replaced.
    const previous = await this.persistProfile(logoFilename, async () => {
      const airline = await this.airlineModel
        .findByIdAndUpdate(
          id,
          { $set: changes },
          { returnDocument: 'before', runValidators: true },
        )
        .lean<AirlineRecord>()
        .exec();
      if (!airline) {
        throw new NotFoundException('Airline not found');
      }
      return airline;
    });
    if (
      changes.logoFilename &&
      previous.logoFilename &&
      previous.logoFilename !== changes.logoFilename
    ) {
      await this.airlineLogos.remove(previous.logoFilename);
    }
    return this.toResponse({ ...previous, ...changes });
  }

  // ACC-15 uses this without altering moderator accounts or historical records.
  async setActive(id: string, isActive: boolean): Promise<AirlineResponseDto> {
    const airline = await this.airlineModel
      .findByIdAndUpdate(
        id,
        { $set: { isActive } },
        { returnDocument: 'after', runValidators: true },
      )
      .lean<AirlineRecord>()
      .exec();
    if (!airline) {
      throw new NotFoundException('Airline not found');
    }
    return this.toResponse(airline);
  }

  private assertProfileAccess(
    user: AuthUser,
    id: string,
    action: 'view' | 'edit',
  ): void {
    if (action === 'view' || user.role !== Role.ADMIN) {
      try {
        assertModeratorOf(user, ProviderType.AIRLINE, id);
        return;
      } catch (error) {
        // FLT-01 returns 403 for an assignment mismatch before looking up the airline.
        if (!(error instanceof NotFoundException)) throw error;
      }
    }
    throw new ForbiddenException({
      statusCode: 403,
      error: 'Forbidden',
      code: AUTH_ERRORS.FORBIDDEN,
      message: `You do not have permission to ${action} this airline`,
    });
  }

  private async persistProfile<Result>(
    newLogoFilename: string | undefined,
    write: () => Promise<Result>,
  ): Promise<Result> {
    try {
      return await write();
    } catch (error) {
      const validationFailed =
        error instanceof MongooseError.ValidationError ||
        (error instanceof mongo.MongoServerError &&
          !(error instanceof mongo.MongoWriteConcernError) &&
          error.code === DOCUMENT_VALIDATION_FAILURE);
      // A network or write-concern failure can leave a committed update.
      const writeRejected =
        validationFailed ||
        error instanceof NotFoundException ||
        (error instanceof mongo.MongoError &&
          error.hasErrorLabel('NoWritesPerformed'));
      if (newLogoFilename && writeRejected) {
        await this.airlineLogos.remove(newLogoFilename);
      }
      if (validationFailed) {
        throw new BadRequestException('Invalid airline profile');
      }
      throw error;
    }
  }

  private toResponse(airline: AirlineRecord): AirlineResponseDto {
    return {
      id: String(airline._id),
      name: airline.name,
      code: airline.code,
      logoUrl: this.airlineLogos.publicUrl(airline.logoFilename),
      isActive: airline.isActive,
    };
  }
}
