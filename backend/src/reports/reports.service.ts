import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service';
import { ReportStatus } from '../common/enums';
import { paginate } from '../common/utils/paginate.util';
import { ContentTargetsService } from './content-targets.service';
import { CreateReportDto } from './dto/create-report.dto';
import { ListReportsQueryDto } from './dto/list-reports-query.dto';
import { ResolveReportDto } from './dto/resolve-report.dto';
import { Report, ReportDocument } from './schemas/report.schema';

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(Report.name)
    private readonly reportModel: Model<ReportDocument>,
    private readonly targets: ContentTargetsService,
    private readonly auditService: AuditService,
  ) {}

  // GEN-09: report content, once per item
  async create(userId: string, dto: CreateReportDto) {
    const type = this.targets.normalizeType(dto.targetType);
    const targetId = new Types.ObjectId(dto.targetId);
    const found = await this.targets.exists(type, targetId);
    if (!found) throw new NotFoundException('Content not found');

    try {
      return await this.reportModel.create({
        reporterId: new Types.ObjectId(userId),
        targetType: type,
        targetId,
        reason: dto.reason,
      });
    } catch (e: any) {
      if (e?.code === 11000) {
        throw new ConflictException('You already reported this content');
      }
      throw e;
    }
  }

  // GEN-10: admin list
  async list(query: ListReportsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const filter: Record<string, any> = {};
    if (query.status) filter.status = query.status;
    if (query.targetType) {
      filter.targetType = String(query.targetType).toLowerCase();
    }

    const [items, total] = await Promise.all([
      this.reportModel
        .find(filter)
        .populate('reporterId', 'fullName')
        .sort({ createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.reportModel.countDocuments(filter),
    ]);
    const mapped = items.map((r: any) => {
      const { reporterId, ...rest } = r;
      return {
        ...rest,
        reporter: {
          id: reporterId?._id ?? reporterId,
          fullName: reporterId?.fullName ?? null,
        },
      };
    });
    return paginate(mapped, total, page, pageSize);
  }

  // GEN-10: admin resolves one report
  async resolve(id: Types.ObjectId, adminId: string, dto: ResolveReportDto) {
    const report = await this.reportModel.findById(id);
    if (!report) throw new NotFoundException('Report not found');
    report.status = dto.status;
    report.resolvedBy = new Types.ObjectId(adminId);
    report.resolvedAt = new Date();
    report.resolutionNote = dto.resolutionNote ?? '';
    await report.save();
    await this.auditService.logAction(
      adminId,
      'RESOLVE_REPORT',
      'report',
      String(report._id),
      { status: dto.status, note: dto.resolutionNote ?? '' },
    );
    return report;
  }

  // when an admin hides or deletes content, its open reports are closed
  async resolveForTarget(
    type: string,
    targetId: Types.ObjectId,
    adminId: string,
    note: string,
  ) {
    await this.reportModel.updateMany(
      { targetType: type, targetId, status: ReportStatus.PENDING },
      {
        $set: {
          status: ReportStatus.RESOLVED,
          resolvedBy: new Types.ObjectId(adminId),
          resolvedAt: new Date(),
          resolutionNote: note,
        },
      },
    );
  }
}