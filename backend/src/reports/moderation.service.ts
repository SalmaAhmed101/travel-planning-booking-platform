import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { AuditService } from '../audit/audit.service';
import { ContentTargetsService } from './content-targets.service';
import { ReportsService } from './reports.service';

@Injectable()
export class ModerationService {
  constructor(
    private readonly targets: ContentTargetsService,
    private readonly reportsService: ReportsService,
    private readonly auditService: AuditService,
  ) {}

  // GEN-10: hide (or show again) a post, comment, review or itinerary
  async hide(type: string, id: Types.ObjectId, adminId: string, hidden: boolean) {
    const t = this.targets.normalizeType(type);
    await this.targets.setHidden(t, id, hidden);
    await this.auditService.logAction(
      adminId,
      hidden ? 'HIDE_CONTENT' : 'UNHIDE_CONTENT',
      t,
      String(id),
      { hidden },
    );
    if (hidden) {
      await this.reportsService.resolveForTarget(
        t,
        id,
        adminId,
        'Content hidden by admin',
      );
    }
    return { message: hidden ? 'Content hidden' : 'Content visible again', type: t, id };
  }

  // GEN-10: delete a post, comment, review or itinerary
  async remove(type: string, id: Types.ObjectId, adminId: string) {
    const t = this.targets.normalizeType(type);
    await this.targets.remove(t, id);
    await this.auditService.logAction(adminId, 'DELETE_CONTENT', t, String(id), {});
    await this.reportsService.resolveForTarget(
      t,
      id,
      adminId,
      'Content deleted by admin',
    );
    return { message: 'Content deleted', type: t, id };
  }
}