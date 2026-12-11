import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ItinerariesService } from './itineraries.service';
import { TransportCost } from './schemas/transport-cost.schema';
import {
  CreateTransportCostDto,
  UpdateTransportCostDto,
} from './dto/transport-cost.dto';
import { TransportCostLean, toTransportCostResponse } from './itinerary.mapper';

@Injectable()
export class TransportCostsService {
  constructor(
    @InjectModel(TransportCost.name)
    private readonly transportModel: Model<TransportCost>,
    private readonly itinerariesService: ItinerariesService,
  ) {}

  private async loadOwnedCost(
    id: Types.ObjectId,
    userId: string,
  ): Promise<TransportCostLean> {
    const cost = await this.transportModel.findById(id).lean();
    if (!cost) {
      throw new NotFoundException('Transport cost not found');
    }
    await this.itinerariesService.getOwned(String(cost.itineraryId), userId);
    return cost as unknown as TransportCostLean;
  }

  private assertDifferentCities(from: string, to: string): void {
    if (from === to) {
      throw new BadRequestException('fromCity and toCity must be different');
    }
  }

  async create(
    itineraryId: Types.ObjectId,
    userId: string,
    dto: CreateTransportCostDto,
  ) {
    const it = await this.itinerariesService.getOwned(
      String(itineraryId),
      userId,
    );
    this.assertDifferentCities(dto.fromCity, dto.toCity);

    const created = await this.transportModel.create({
      itineraryId: it._id,
      fromCity: dto.fromCity,
      toCity: dto.toCity,
      mode: dto.mode,
      amount: dto.amount,
      currency: dto.currency,
      description: dto.description,
    });
    await this.itinerariesService.touch(it._id);
    return toTransportCostResponse(
      created.toObject() as unknown as TransportCostLean,
    );
  }

  async update(
    id: Types.ObjectId,
    userId: string,
    dto: UpdateTransportCostDto,
  ) {
    const cost = await this.loadOwnedCost(id, userId);

    const set: Record<string, unknown> = {};
    if (dto.fromCity !== undefined) set.fromCity = dto.fromCity;
    if (dto.toCity !== undefined) set.toCity = dto.toCity;
    if (dto.mode !== undefined) set.mode = dto.mode;
    if (dto.amount !== undefined) set.amount = dto.amount;
    if (dto.currency !== undefined) set.currency = dto.currency;
    if (dto.description !== undefined) set.description = dto.description;
    if (Object.keys(set).length === 0) {
      throw new BadRequestException('Provide at least one field to update');
    }

    this.assertDifferentCities(
      dto.fromCity ?? cost.fromCity,
      dto.toCity ?? cost.toCity,
    );

    await this.transportModel.updateOne({ _id: cost._id }, { $set: set });
    await this.itinerariesService.touch(cost.itineraryId);
    const fresh = await this.transportModel.findById(cost._id).lean();
    return toTransportCostResponse(fresh as unknown as TransportCostLean);
  }

  async remove(id: Types.ObjectId, userId: string) {
    const cost = await this.loadOwnedCost(id, userId);
    await this.transportModel.deleteOne({ _id: cost._id });
    await this.itinerariesService.touch(cost.itineraryId);
    return { message: 'Transport cost deleted' };
  }
}
