import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ItinerariesService } from './itineraries.service';
import { BudgetEntry } from './schemas/budget-entry.schema';
import { CreateBudgetDto, UpdateBudgetDto } from './dto/budget.dto';
import { BudgetLean, toBudgetResponse } from './itinerary.mapper';

@Injectable()
export class BudgetsService {
  constructor(
    @InjectModel(BudgetEntry.name)
    private readonly budgetModel: Model<BudgetEntry>,
    private readonly itinerariesService: ItinerariesService,
  ) {}

  private async loadOwnedEntry(
    id: Types.ObjectId,
    userId: string,
  ): Promise<BudgetLean> {
    const entry = await this.budgetModel.findById(id).lean();
    if (!entry) {
      throw new NotFoundException('Budget entry not found');
    }
    await this.itinerariesService.getOwned(String(entry.itineraryId), userId);
    return entry as unknown as BudgetLean;
  }

  async create(
    itineraryId: Types.ObjectId,
    dayId: Types.ObjectId,
    userId: string,
    dto: CreateBudgetDto,
  ) {
    const it = await this.itinerariesService.getOwned(
      String(itineraryId),
      userId,
    );
    if (!it.days.some((d: any) => String(d._id) === String(dayId))) {
      throw new NotFoundException('Day not found in this itinerary');
    }

    const created = await this.budgetModel.create({
      itineraryId: it._id,
      dayId,
      category: dto.category,
      amount: dto.amount,
      currency: dto.currency,
      description: dto.description,
    });
    await this.itinerariesService.touch(it._id);
    return toBudgetResponse(created.toObject() as unknown as BudgetLean);
  }

  async update(id: Types.ObjectId, userId: string, dto: UpdateBudgetDto) {
    const entry = await this.loadOwnedEntry(id, userId);

    const set: Record<string, unknown> = {};
    if (dto.category !== undefined) set.category = dto.category;
    if (dto.amount !== undefined) set.amount = dto.amount;
    if (dto.currency !== undefined) set.currency = dto.currency;
    if (dto.description !== undefined) set.description = dto.description;
    if (Object.keys(set).length === 0) {
      throw new BadRequestException('Provide at least one field to update');
    }

    await this.budgetModel.updateOne({ _id: entry._id }, { $set: set });
    await this.itinerariesService.touch(entry.itineraryId);
    const fresh = await this.budgetModel.findById(entry._id).lean();
    return toBudgetResponse(fresh as unknown as BudgetLean);
  }

  async remove(id: Types.ObjectId, userId: string) {
    const entry = await this.loadOwnedEntry(id, userId);
    await this.budgetModel.deleteOne({ _id: entry._id });
    await this.itinerariesService.touch(entry.itineraryId);
    return { message: 'Budget entry deleted' };
  }
}
