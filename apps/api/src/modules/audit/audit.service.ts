import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { AuditLogDto } from '@job-portal/shared';
import { AuditLog, AuditLogDocument } from '../../database/schemas/platform.schema';
import { scrubSensitiveFields } from '../../common/utils/sanitize.util';

export interface RecordAuditInput {
  actorId: string | Types.ObjectId;
  actorEmail?: string | null;
  companyId?: string | Types.ObjectId | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  oldState?: unknown;
  newState?: unknown;
  reason?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  constructor(
    @InjectModel(AuditLog.name)
    private readonly auditModel: Model<AuditLogDocument>,
  ) {}

  async record(
    input: RecordAuditInput,
    session?: ClientSession,
  ): Promise<void> {
    const doc = {
      actorId:
        typeof input.actorId === 'string'
          ? new Types.ObjectId(input.actorId)
          : input.actorId,
      actorEmail: input.actorEmail ?? null,
      companyId: input.companyId
        ? typeof input.companyId === 'string'
          ? new Types.ObjectId(input.companyId)
          : input.companyId
        : null,
      action: input.action,
      resource: input.resource,
      resourceId: input.resourceId ?? null,
      oldState: scrubSensitiveFields(input.oldState ?? null),
      newState: scrubSensitiveFields(input.newState ?? null),
      reason: input.reason ?? null,
      requestId: input.requestId ?? null,
      metadata: scrubSensitiveFields(input.metadata ?? {}),
      createdAt: new Date(),
    };

    await this.auditModel.create([doc], session ? { session } : undefined);
  }

  async search(params: {
    companyId?: string;
    actorId?: string;
    action?: string;
    resource?: string;
    page: number;
    limit: number;
  }): Promise<{ items: AuditLogDto[]; total: number }> {
    const filter: Record<string, unknown> = {};
    if (params.companyId && Types.ObjectId.isValid(params.companyId)) {
      filter.companyId = new Types.ObjectId(params.companyId);
    }
    if (params.actorId && Types.ObjectId.isValid(params.actorId)) {
      filter.actorId = new Types.ObjectId(params.actorId);
    }
    if (params.action) {
      filter.action = params.action;
    }
    if (params.resource) {
      filter.resource = params.resource;
    }

    const skip = (params.page - 1) * params.limit;
    const [rows, total] = await Promise.all([
      this.auditModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(params.limit)
        .lean(),
      this.auditModel.countDocuments(filter),
    ]);

    return {
      items: rows.map((r) => ({
        id: r._id.toString(),
        actorId: r.actorId.toString(),
        actorEmail: r.actorEmail ?? null,
        companyId: r.companyId ? r.companyId.toString() : null,
        action: r.action,
        resource: r.resource,
        resourceId: r.resourceId ?? null,
        oldState: r.oldState,
        newState: r.newState,
        reason: r.reason ?? null,
        requestId: r.requestId ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
    };
  }
}
