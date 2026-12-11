import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { CurrentUser, ModeratorOf, Public, Roles } from '../common/decorators';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { PoliciesService } from './policies.service';
import {
  UpdateAirlineBaggagePolicyDto,
  UpdateAirlineCancellationPolicyDto,
  UpdateHotelPoliciesDto,
} from './dto/policy.dto';

@ApiTags('Policies')
@Controller()
export class PoliciesController {
  constructor(private readonly policiesService: PoliciesService) {}

  @Get('airlines/:id/policies')
  @Public()
  @ApiOperation({
    summary: 'Get airline baggage and cancellation policies - FLT-08, FLT-09',
  })
  @ApiParam({ name: 'id', type: String, description: 'Airline ObjectId' })
  @ApiOkResponse({ description: 'Airline policies (or default structure)' })
  getAirlinePolicies(@Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return this.policiesService.getFor('airline', String(id));
  }

  @Get('hotels/:id/policies')
  @Public()
  @ApiOperation({
    summary:
      'Get hotel check-in/out times and cancellation policies - HTL-09, HTL-10',
  })
  @ApiParam({ name: 'id', type: String, description: 'Hotel ObjectId' })
  @ApiOkResponse({ description: 'Hotel policies (or default structure)' })
  getHotelPolicies(@Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return this.policiesService.getFor('hotel', String(id));
  }

  @Put('airlines/:id/baggage-policy')
  @Roles(Role.AIRLINE_MODERATOR, Role.ADMIN)
  @ModeratorOf('airline')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Set or update airline extra-baggage policy (assigned airline moderator or admin) - FLT-04, FLT-08',
  })
  @ApiParam({ name: 'id', type: String, description: 'Airline ObjectId' })
  @ApiOkResponse({ description: 'Airline baggage policy saved' })
  @ApiBadRequestResponse({ description: 'Validation failed or invalid id' })
  @ApiForbiddenResponse({ description: 'Forbidden' })
  updateAirlineBaggagePolicy(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateAirlineBaggagePolicyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.policiesService.upsertAirlineBaggagePolicy(id, dto, user.id);
  }

  @Put('airlines/:id/cancellation-policy')
  @Roles(Role.AIRLINE_MODERATOR, Role.ADMIN)
  @ModeratorOf('airline')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Set or update airline cancellation tiers (assigned airline moderator or admin) - FLT-09',
  })
  @ApiParam({ name: 'id', type: String, description: 'Airline ObjectId' })
  @ApiOkResponse({ description: 'Airline cancellation policy saved' })
  @ApiBadRequestResponse({ description: 'Invalid tiers or invalid id' })
  @ApiForbiddenResponse({ description: 'Forbidden' })
  updateAirlineCancellationPolicy(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateAirlineCancellationPolicyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.policiesService.upsertAirlineCancellationPolicy(
      id,
      dto,
      user.id,
    );
  }

  @Put('hotels/:id/policies')
  @Roles(Role.HOTEL_MODERATOR, Role.ADMIN)
  @ModeratorOf('hotel')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Set or update hotel check-in/out times and cancellation tiers (assigned hotel moderator or admin) - HTL-09, HTL-10',
  })
  @ApiParam({ name: 'id', type: String, description: 'Hotel ObjectId' })
  @ApiOkResponse({ description: 'Hotel policies saved' })
  @ApiBadRequestResponse({ description: 'Invalid times/tiers or invalid id' })
  @ApiForbiddenResponse({ description: 'Forbidden' })
  updateHotelPolicies(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateHotelPoliciesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.policiesService.upsertHotelPolicies(id, dto, user.id);
  }
}
