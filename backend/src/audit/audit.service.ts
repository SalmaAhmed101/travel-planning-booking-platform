import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuditLog, AuditLogDocument } from './schemas/audit-log.schema';

@Injectable()
export class AuditService {
  constructor(@InjectModel(AuditLog.name) private auditLogModel: Model<AuditLogDocument>) {}

  async logAction(performedBy: string, action: string, targetEntity: string, targetId?: string, metadata?: Record<string, any>) {
    return this.auditLogModel.create({
      performedBy,
      action,
      targetEntity,
      targetId,
      metadata,
    });
  }

  async getAuditLogs() {
    return this.auditLogModel.find().sort({ createdAt: -1 }).populate('performedBy', 'email fullName role');
  }
}
