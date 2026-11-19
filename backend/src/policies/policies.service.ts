import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProviderType } from '../common/enums';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import {
  CancellationTier,
  ProviderPolicy,
  ProviderPolicyDocument,
} from './schemas/policy.schema';
import {
  CancellationTierDto,
  UpdateAirlineBaggagePolicyDto,
  UpdateAirlineCancellationPolicyDto,
  UpdateHotelPoliciesDto,
} from './dto/policy.dto';

export interface RefundEvaluation {
  refundAmount: number;
  refundPercentage: number;
  matchedTier: CancellationTier | null;
}

@Injectable()
export class PoliciesService {
  constructor(
    @InjectModel(ProviderPolicy.name)
    private readonly policyModel: Model<ProviderPolicyDocument>,
  ) {}

  // Cross-module contract (used by M3 Flights, M4 Hotels, and M5 Bookings)
  async getFor(
    type: 'airline' | 'hotel',
    providerId: string,
  ): Promise<Record<string, any>> {
    if (!Types.ObjectId.isValid(providerId)) {
      throw new BadRequestException(`Invalid ${type} id: ${providerId}`);
    }

    const providerType: ProviderType =
      type === 'airline' ? ProviderType.AIRLINE : ProviderType.HOTEL;
    const providerObjectId = new Types.ObjectId(providerId);

    const doc = await this.policyModel
      .findOne({ providerType, providerId: providerObjectId })
      .lean();

    if (doc) {
      return { ...doc, isDefault: false };
    }

    // Safe default policy when provider hasn't saved custom rules yet
    if (providerType === ProviderType.AIRLINE) {
      return {
        providerType: ProviderType.AIRLINE,
        providerId: providerObjectId,
        isDefault: true,
        baggagePolicy: {
          extraBagFee: 0,
          extraKgFee: 0,
          maxExtraBags: 3,
          maxExtraWeightKg: 23,
          currency: APP_CONSTANTS.PLATFORM_CURRENCY,
          notes: '',
        },
        cancellationTiers: [],
        cancellationNotes: '',
      };
    }

    return {
      providerType: ProviderType.HOTEL,
      providerId: providerObjectId,
      isDefault: true,
      checkInTime: '15:00',
      checkOutTime: '11:00',
      hotelNotes: '',
      cancellationTiers: [],
      cancellationNotes: '',
    };
  }

  // Cross-module contract: shared refund calculation rule (FLT-09, HTL-10)
  async computeRefund(
    tiers: any[],
    daysLeft: number,
    amount: number,
  ): Promise<number> {
    const evaluation = this.evaluateRefundTier(tiers, daysLeft, amount);
    return evaluation.refundAmount;
  }

  // Detailed tier evaluation used by M5 Bookings & Refunds
  evaluateRefundTier(
    tiers: CancellationTier[] | undefined,
    daysLeft: number,
    amount: number,
  ): RefundEvaluation {
    if (
      !Array.isArray(tiers) ||
      tiers.length === 0 ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isFinite(daysLeft) ||
      daysLeft < 0
    ) {
      return { refundAmount: 0, refundPercentage: 0, matchedTier: null };
    }

    const sorted = [...tiers].sort((a, b) => b.minDaysBefore - a.minDaysBefore);
    const matched = sorted.find((t) => daysLeft >= t.minDaysBefore) ?? null;

    if (!matched) {
      return { refundAmount: 0, refundPercentage: 0, matchedTier: null };
    }

    const refundAmount =
      Math.round(amount * (matched.refundPercentage / 100) * 100) / 100;

    return {
      refundAmount,
      refundPercentage: matched.refundPercentage,
      matchedTier: matched,
    };
  }

  // FLT-04, FLT-08: PUT /api/airlines/:id/baggage-policy
  async upsertAirlineBaggagePolicy(
    airlineId: Types.ObjectId,
    dto: UpdateAirlineBaggagePolicyDto,
    updatedByUserId: string,
  ) {
    const baggagePolicy = {
      extraBagFee: dto.extraBagFee,
      extraKgFee: dto.extraKgFee ?? 0,
      maxExtraBags: dto.maxExtraBags ?? 3,
      maxExtraWeightKg: dto.maxExtraWeightKg ?? 23,
      currency: APP_CONSTANTS.PLATFORM_CURRENCY,
      notes: dto.notes ?? '',
    };

    return this.policyModel
      .findOneAndUpdate(
        { providerType: ProviderType.AIRLINE, providerId: airlineId },
        {
          $set: {
            baggagePolicy,
            updatedBy: new Types.ObjectId(updatedByUserId),
          },
          $setOnInsert: {
            providerType: ProviderType.AIRLINE,
            providerId: airlineId,
            cancellationTiers: [],
          },
        },
        { new: true, upsert: true, runValidators: true },
      )
      .lean();
  }

  // FLT-09: PUT /api/airlines/:id/cancellation-policy
  async upsertAirlineCancellationPolicy(
    airlineId: Types.ObjectId,
    dto: UpdateAirlineCancellationPolicyDto,
    updatedByUserId: string,
  ) {
    const normalizedTiers = this.normalizeAndValidateTiers(
      dto.cancellationTiers,
    );

    return this.policyModel
      .findOneAndUpdate(
        { providerType: ProviderType.AIRLINE, providerId: airlineId },
        {
          $set: {
            cancellationTiers: normalizedTiers,
            cancellationNotes: dto.cancellationNotes ?? '',
            updatedBy: new Types.ObjectId(updatedByUserId),
          },
          $setOnInsert: {
            providerType: ProviderType.AIRLINE,
            providerId: airlineId,
          },
        },
        { new: true, upsert: true, runValidators: true },
      )
      .lean();
  }

  // HTL-09, HTL-10: PUT /api/hotels/:id/policies
  async upsertHotelPolicies(
    hotelId: Types.ObjectId,
    dto: UpdateHotelPoliciesDto,
    updatedByUserId: string,
  ) {
    const normalizedTiers = this.normalizeAndValidateTiers(
      dto.cancellationTiers,
    );

    return this.policyModel
      .findOneAndUpdate(
        { providerType: ProviderType.HOTEL, providerId: hotelId },
        {
          $set: {
            checkInTime: dto.checkInTime,
            checkOutTime: dto.checkOutTime,
            cancellationTiers: normalizedTiers,
            hotelNotes: dto.hotelNotes ?? '',
            cancellationNotes: dto.cancellationNotes ?? '',
            updatedBy: new Types.ObjectId(updatedByUserId),
          },
          $setOnInsert: {
            providerType: ProviderType.HOTEL,
            providerId: hotelId,
          },
        },
        { new: true, upsert: true, runValidators: true },
      )
      .lean();
  }

  private normalizeAndValidateTiers(
    tiers: CancellationTierDto[],
  ): CancellationTier[] {
    const seenDays = new Set<number>();
    for (const tier of tiers) {
      if (seenDays.has(tier.minDaysBefore)) {
        throw new BadRequestException(
          `Duplicate cancellation tier for minDaysBefore=${tier.minDaysBefore}`,
        );
      }
      seenDays.add(tier.minDaysBefore);
    }

    // Sort from earliest cancellation (most days before) to latest (fewest days before)
    const sorted = [...tiers]
      .sort((a, b) => b.minDaysBefore - a.minDaysBefore)
      .map((t) => ({
        minDaysBefore: t.minDaysBefore,
        refundPercentage: t.refundPercentage,
        description: t.description ?? '',
      }));

    // Cancelling earlier must never yield a lower refund than cancelling later
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].refundPercentage > sorted[i - 1].refundPercentage) {
        throw new BadRequestException(
          'Cancellation tiers must have non-increasing refund percentages as days before departure/check-in decrease',
        );
      }
    }

    return sorted;
  }
}

//Implements the policy business logic and preserves the exact getFor() and computeRefund()
// cross-module signatures that Members 3 and 4 call.
// Validates cancellation tiers (no duplicate day thresholds, monotonic refund percentages)
// and calculates exact tier-based refunds.
