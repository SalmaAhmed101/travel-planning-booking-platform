import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiPayloadTooLargeResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { ACCESS_COOKIE } from '../auth/auth.constants';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { MAX_AIRLINE_LOGO_BYTES } from './airline-logo.service';
import { AirlinesService } from './airlines.service';
import { AirlineResponseDto } from './dto/airline-response.dto';
import { CreateAirlineDto } from './dto/create-airline.dto';
import { UpdateAirlineDto } from './dto/update-airline.dto';

const AirlineLogoInterceptor = FileInterceptor('logo', {
  limits: { fields: 3, files: 1, fileSize: MAX_AIRLINE_LOGO_BYTES },
});

const airlineIdParameter = {
  name: 'id',
  type: String,
  description: 'Airline MongoDB ObjectId',
  example: '507f1f77bcf86cd799439011',
};

const logoFormField = {
  type: 'object',
  properties: {
    logo: {
      type: 'string',
      format: 'binary',
      description: 'Optional airline logo image file',
    },
  },
};

@ApiTags('Airlines')
@ApiCookieAuth()
@ApiExtraModels(CreateAirlineDto, UpdateAirlineDto)
@ApiUnauthorizedResponse({
  description: `Log in to obtain a valid ${ACCESS_COOKIE} cookie.`,
})
@Controller('airlines')
export class AirlinesController {
  constructor(private readonly airlinesService: AirlinesService) {}

  @Post()
  @Roles(Role.ADMIN)
  @UseInterceptors(AirlineLogoInterceptor)
  @ApiOperation({
    summary: 'Create an airline profile (FLT-01)',
    description:
      'Administrators only. Send multipart/form-data to include a logo, or application/json with name and code for a text-only profile.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      allOf: [{ $ref: getSchemaPath(CreateAirlineDto) }, logoFormField],
    },
  })
  @ApiCreatedResponse({
    type: AirlineResponseDto,
    description: 'Airline created and active.',
  })
  @ApiBadRequestResponse({
    description: 'Invalid profile fields or logo file.',
  })
  @ApiForbiddenResponse({
    description: 'An active administrator account is required.',
  })
  @ApiPayloadTooLargeResponse({
    description: 'The logo exceeds the upload size limit.',
  })
  create(
    @Body() dto: CreateAirlineDto,
    @UploadedFile() logo?: Express.Multer.File,
  ): Promise<AirlineResponseDto> {
    return this.airlinesService.create(dto, logo);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.AIRLINE_MODERATOR)
  @ApiOperation({
    summary: 'Retrieve an airline profile (FLT-01)',
    description:
      'Available to administrators and the airline’s assigned moderator.',
  })
  @ApiParam(airlineIdParameter)
  @ApiOkResponse({ type: AirlineResponseDto, description: 'Airline profile.' })
  @ApiBadRequestResponse({ description: 'Invalid airline ObjectId.' })
  @ApiForbiddenResponse({
    description:
      'An administrator or the assigned airline moderator is required.',
  })
  @ApiNotFoundResponse({ description: 'Airline not found.' })
  findOne(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ): Promise<AirlineResponseDto> {
    return this.airlinesService.getProfile(id.toHexString(), user);
  }

  @Patch(':id')
  @Roles(Role.AIRLINE_MODERATOR)
  @UseInterceptors(AirlineLogoInterceptor)
  @ApiOperation({
    summary: 'Update an airline profile (FLT-01)',
    description:
      'Assigned airline moderator only. Supply at least one of name, code, or a replacement logo. Use application/json for text-only changes.',
  })
  @ApiParam(airlineIdParameter)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      allOf: [{ $ref: getSchemaPath(UpdateAirlineDto) }, logoFormField],
    },
  })
  @ApiOkResponse({
    type: AirlineResponseDto,
    description: 'Updated airline profile.',
  })
  @ApiBadRequestResponse({
    description: 'Invalid ObjectId, profile fields, or logo file.',
  })
  @ApiForbiddenResponse({
    description: 'An active moderator assigned to this airline is required.',
  })
  @ApiNotFoundResponse({ description: 'Airline not found.' })
  @ApiPayloadTooLargeResponse({
    description: 'The logo exceeds the upload size limit.',
  })
  update(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateAirlineDto,
    @CurrentUser() user: AuthUser,
    @UploadedFile() logo?: Express.Multer.File,
  ): Promise<AirlineResponseDto> {
    return this.airlinesService.update(id.toHexString(), dto, user, logo);
  }
}
