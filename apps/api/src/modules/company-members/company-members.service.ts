import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import {
  ApiErrorCode,
  COMPANY_ROLE_PERMISSIONS,
  CompanyRole,
  MembershipStatus,
  OutboxStatus,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import { runInTransaction, tenantFilter } from '../../common/database/transaction.helper';
import { generateRandomToken, hashToken } from '../../common/utils/crypto.util';
import { normalizeEmail } from '../../common/utils/sanitize.util';
import {
  Company,
  CompanyDocument,
  CompanyInvitation,
  CompanyInvitationDocument,
  CompanyMembership,
  CompanyMembershipDocument,
} from '../../database/schemas/company.schema';
import { User, UserDocument } from '../../database/schemas/user.schema';
import { OutboxEvent, OutboxEventDocument } from '../../database/schemas/platform.schema';
import { AuditService } from '../audit/audit.service';
import {
  InviteMemberDto,
  TransferOwnershipDto,
  UpdateMemberRoleDto,
} from './company-members.dto';

@Injectable()
export class CompanyMembersService {
  private readonly pepper: string;
  private readonly webUrl: string;

  constructor(
    private readonly config: ConfigService,
    private readonly auditService: AuditService,
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(CompanyMembership.name)
    private readonly membershipModel: Model<CompanyMembershipDocument>,
    @InjectModel(CompanyInvitation.name)
    private readonly invitationModel: Model<CompanyInvitationDocument>,
    @InjectModel(Company.name)
    private readonly companyModel: Model<CompanyDocument>,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
  ) {
    this.pepper = this.config.get<string>('TOKEN_HASH_PEPPER', 'dev-pepper');
    this.webUrl = this.config.get<string>('WEB_URL', 'http://localhost:3000');
  }

  async listMembersAndInvitations(companyId: Types.ObjectId) {
    const [memberships, invitations] = await Promise.all([
      this.membershipModel
        .find(tenantFilter(companyId, { status: MembershipStatus.ACTIVE }))
        .lean(),
      this.invitationModel
        .find(
          tenantFilter(companyId, {
            acceptedAt: null,
            revokedAt: null,
          }),
        )
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const userIds = memberships.map((m) => m.userId);
    const users = userIds.length
      ? await this.userModel.find({ _id: { $in: userIds } }).lean()
      : [];
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));

    return {
      members: memberships.map((m) => {
        const u = userMap.get(m.userId.toString());
        return {
          id: m._id.toString(),
          userId: m.userId.toString(),
          name: u?.name ?? 'Unknown',
          email: u?.email ?? '',
          role: m.role,
          status: m.status,
          assignedJobIds: (m.assignedJobIds ?? []).map((id) => id.toString()),
          createdAt: (m as unknown as { createdAt: Date }).createdAt.toISOString(),
        };
      }),
      invitations: invitations.map((inv) => ({
        id: inv._id.toString(),
        email: inv.email,
        role: inv.role,
        assignedJobIds: (inv.assignedJobIds ?? []).map((id) => id.toString()),
        expiresAt: inv.expiresAt.toISOString(),
        isExpired: inv.expiresAt <= new Date(),
      })),
    };
  }

  async inviteMember(
    companyId: Types.ObjectId,
    actorId: string,
    dto: InviteMemberDto,
    requestId?: string,
  ) {
    const emailNormalized = normalizeEmail(dto.email);
    const company = await this.companyModel.findById(companyId).lean();
    if (!company) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Company not found.');
    }

    // Check if user is already an active member
    const existingUser = await this.userModel
      .findOne({ emailNormalized })
      .lean();
    if (existingUser) {
      const existingMembership = await this.membershipModel
        .findOne(
          tenantFilter(companyId, {
            userId: existingUser._id,
            status: MembershipStatus.ACTIVE,
          }),
        )
        .lean();
      if (existingMembership) {
        throw new AppException(
          ApiErrorCode.CONFLICT,
          'This user is already an active member of the company.',
        );
      }
    }

    const rawToken = generateRandomToken(32);
    const tokenHash = hashToken(rawToken, this.pepper);
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

    const invitation = await runInTransaction(this.connection, async (session) => {
      await this.invitationModel.updateMany(
        tenantFilter(companyId, {
          email: emailNormalized,
          acceptedAt: null,
          revokedAt: null,
        }),
        { $set: { revokedAt: new Date() } },
        { session },
      );

      const [created] = await this.invitationModel.create(
        [
          {
            companyId,
            email: emailNormalized,
            role: dto.role,
            assignedJobIds: (dto.assignedJobIds ?? []).map(
              (id) => new Types.ObjectId(id),
            ),
            tokenHash,
            invitedBy: new Types.ObjectId(actorId),
            expiresAt,
          },
        ],
        { session },
      );

      await this.outboxModel.create(
        [
          {
            eventType: 'company.member_invited',
            aggregateType: 'CompanyInvitation',
            aggregateId: created._id.toString(),
            payload: {
              to: emailNormalized,
              companyName: company.name,
              role: dto.role,
              acceptUrl: `${this.webUrl}/invitations/${rawToken}`,
            },
            status: OutboxStatus.PENDING,
            idempotencyKey: `invite:${created._id.toString()}`,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId,
          companyId,
          action: 'company.member_invited',
          resource: 'CompanyInvitation',
          resourceId: created._id.toString(),
          newState: { email: emailNormalized, role: dto.role },
          requestId,
        },
        session,
      );

      return created;
    });

    return {
      id: invitation._id.toString(),
      email: invitation.email,
      role: invitation.role,
      expiresAt: invitation.expiresAt.toISOString(),
    };
  }

  async acceptInvitation(
    rawToken: string,
    actorUserId: string,
    actorEmail: string,
    requestId?: string,
  ) {
    const tokenHash = hashToken(rawToken.trim(), this.pepper);
    const invitation = await this.invitationModel.findOne({
      tokenHash,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!invitation) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Invitation is invalid, revoked, or expired.',
      );
    }

    // Enforce account email-match policy (Module 03)
    if (normalizeEmail(actorEmail) !== normalizeEmail(invitation.email)) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'This invitation was issued for a different email address.',
      );
    }

    await runInTransaction(this.connection, async (session) => {
      invitation.acceptedAt = new Date();
      await invitation.save({ session });

      await this.membershipModel.findOneAndUpdate(
        {
          companyId: invitation.companyId,
          userId: new Types.ObjectId(actorUserId),
        },
        {
          $set: {
            role: invitation.role,
            status: MembershipStatus.ACTIVE,
            permissions: [...(COMPANY_ROLE_PERMISSIONS[invitation.role] ?? [])],
            assignedJobIds: invitation.assignedJobIds ?? [],
          },
        },
        { upsert: true, new: true, session },
      );

      await this.auditService.record(
        {
          actorId: actorUserId,
          actorEmail,
          companyId: invitation.companyId,
          action: 'company.invitation_accepted',
          resource: 'CompanyInvitation',
          resourceId: invitation._id.toString(),
          newState: { role: invitation.role },
          requestId,
        },
        session,
      );
    });

    return {
      accepted: true,
      companyId: invitation.companyId.toString(),
      role: invitation.role,
    };
  }

  async changeMemberRole(
    companyId: Types.ObjectId,
    memberId: string,
    actorId: string,
    dto: UpdateMemberRoleDto,
    requestId?: string,
  ) {
    if (!Types.ObjectId.isValid(memberId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Member not found.');
    }

    const member = await this.membershipModel.findOne(
      tenantFilter(companyId, {
        _id: new Types.ObjectId(memberId),
        status: MembershipStatus.ACTIVE,
      }),
    );
    if (!member) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Member not found.');
    }

    // Prevent demotion of the last owner
    if (member.role === CompanyRole.OWNER) {
      const ownerCount = await this.membershipModel.countDocuments(
        tenantFilter(companyId, {
          role: CompanyRole.OWNER,
          status: MembershipStatus.ACTIVE,
        }),
      );
      if (ownerCount <= 1) {
        throw new AppException(
          ApiErrorCode.CONFLICT,
          'Cannot demote the last company owner. Use ownership transfer first.',
        );
      }
    }

    const oldState = {
      role: member.role,
      assignedJobIds: member.assignedJobIds.map((id) => id.toString()),
    };

    member.role = dto.role;
    member.permissions = [...(COMPANY_ROLE_PERMISSIONS[dto.role] ?? [])];
    if (dto.assignedJobIds !== undefined) {
      member.assignedJobIds = dto.assignedJobIds.map(
        (id) => new Types.ObjectId(id),
      );
    }
    await member.save();

    await this.auditService.record({
      actorId,
      companyId,
      action: 'company.member_role_changed',
      resource: 'CompanyMembership',
      resourceId: member._id.toString(),
      oldState,
      newState: {
        role: member.role,
        assignedJobIds: member.assignedJobIds.map((id) => id.toString()),
      },
      requestId,
    });

    return {
      id: member._id.toString(),
      role: member.role,
      assignedJobIds: member.assignedJobIds.map((id) => id.toString()),
    };
  }

  async removeMember(
    companyId: Types.ObjectId,
    memberId: string,
    actorId: string,
    requestId?: string,
  ) {
    if (!Types.ObjectId.isValid(memberId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Member not found.');
    }

    const member = await this.membershipModel.findOne(
      tenantFilter(companyId, {
        _id: new Types.ObjectId(memberId),
        status: MembershipStatus.ACTIVE,
      }),
    );
    if (!member) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Member not found.');
    }

    if (member.role === CompanyRole.OWNER) {
      const ownerCount = await this.membershipModel.countDocuments(
        tenantFilter(companyId, {
          role: CompanyRole.OWNER,
          status: MembershipStatus.ACTIVE,
        }),
      );
      if (ownerCount <= 1) {
        throw new AppException(
          ApiErrorCode.CONFLICT,
          'Cannot remove the last company owner.',
        );
      }
    }

    member.status = MembershipStatus.REMOVED;
    await member.save();

    await this.auditService.record({
      actorId,
      companyId,
      action: 'company.member_removed',
      resource: 'CompanyMembership',
      resourceId: member._id.toString(),
      oldState: { role: member.role, status: MembershipStatus.ACTIVE },
      newState: { status: MembershipStatus.REMOVED },
      requestId,
    });

    return { removed: true };
  }

  async transferOwnership(
    companyId: Types.ObjectId,
    actorId: string,
    dto: TransferOwnershipDto,
    requestId?: string,
  ) {
    const currentOwner = await this.membershipModel.findOne(
      tenantFilter(companyId, {
        userId: new Types.ObjectId(actorId),
        role: CompanyRole.OWNER,
        status: MembershipStatus.ACTIVE,
      }),
    );
    if (!currentOwner) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Only an active owner can transfer company ownership.',
      );
    }

    const target = await this.membershipModel.findOne(
      tenantFilter(companyId, {
        _id: new Types.ObjectId(dto.targetMemberId),
        status: MembershipStatus.ACTIVE,
      }),
    );
    if (!target) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Target active company member not found.',
      );
    }
    if (target._id.equals(currentOwner._id)) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Target member is already the owner.',
      );
    }

    await runInTransaction(this.connection, async (session) => {
      target.role = CompanyRole.OWNER;
      target.permissions = Object.values(
        COMPANY_ROLE_PERMISSIONS[CompanyRole.OWNER],
      );
      await target.save({ session });

      currentOwner.role = CompanyRole.COMPANY_ADMIN;
      currentOwner.permissions = [
        ...(COMPANY_ROLE_PERMISSIONS[CompanyRole.COMPANY_ADMIN] ?? []),
      ];
      await currentOwner.save({ session });

      await this.auditService.record(
        {
          actorId,
          companyId,
          action: 'company.ownership_transferred',
          resource: 'CompanyMembership',
          resourceId: target._id.toString(),
          oldState: { ownerMembershipId: currentOwner._id.toString() },
          newState: { ownerMembershipId: target._id.toString() },
          requestId,
        },
        session,
      );
    });

    return { transferred: true, newOwnerMemberId: target._id.toString() };
  }

  async revokeInvitation(
    companyId: Types.ObjectId,
    invitationId: string,
    actorId: string,
  ) {
    if (!Types.ObjectId.isValid(invitationId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Invitation not found.');
    }
    const res = await this.invitationModel.updateOne(
      tenantFilter(companyId, {
        _id: new Types.ObjectId(invitationId),
        acceptedAt: null,
        revokedAt: null,
      }),
      { $set: { revokedAt: new Date() } },
    );
    if (res.matchedCount === 0) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Invitation not found.');
    }
    await this.auditService.record({
      actorId,
      companyId,
      action: 'company.invitation_revoked',
      resource: 'CompanyInvitation',
      resourceId: invitationId,
    });
    return { revoked: true };
  }
}
