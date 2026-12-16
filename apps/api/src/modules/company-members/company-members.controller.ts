import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CompanyPermission } from '@job-portal/shared';
import {
  AuthContextPayload,
  CurrentTenant,
  CurrentUser,
  RequireCompanyPermission,
  TenantContextPayload,
} from '../auth/decorators/auth.decorators';
import { CompanyTenantGuard } from '../auth/guards/company-tenant.guard';
import {
  InviteMemberDto,
  TransferOwnershipDto,
  UpdateMemberRoleDto,
} from './company-members.dto';
import { CompanyMembersService } from './company-members.service';

@ApiTags('Company Members')
@Controller()
export class CompanyMembersController {
  constructor(private readonly membersService: CompanyMembersService) {}

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.MEMBERS_READ)
  @Get('companies/:companyId/members')
  listMembers(@CurrentTenant() tenant: TenantContextPayload) {
    return this.membersService.listMembersAndInvitations(tenant.companyId);
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.MEMBERS_INVITE)
  @Post('companies/:companyId/invitations')
  inviteMember(
    @CurrentUser() user: AuthContextPayload,
    @CurrentTenant() tenant: TenantContextPayload,
    @Body() dto: InviteMemberDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.membersService.inviteMember(
      tenant.companyId,
      user.userId,
      dto,
      req.requestId,
    );
  }

  @Post('invitations/:token/accept')
  acceptInvitation(
    @CurrentUser() user: AuthContextPayload,
    @Param('token') token: string,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.membersService.acceptInvitation(
      token,
      user.userId,
      user.email,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.MEMBERS_MANAGE)
  @Delete('companies/:companyId/invitations/:invitationId')
  revokeInvitation(
    @CurrentUser() user: AuthContextPayload,
    @CurrentTenant() tenant: TenantContextPayload,
    @Param('invitationId') invitationId: string,
  ) {
    return this.membersService.revokeInvitation(
      tenant.companyId,
      invitationId,
      user.userId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.MEMBERS_MANAGE)
  @Patch('companies/:companyId/members/:memberId')
  changeRole(
    @CurrentUser() user: AuthContextPayload,
    @CurrentTenant() tenant: TenantContextPayload,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateMemberRoleDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.membersService.changeMemberRole(
      tenant.companyId,
      memberId,
      user.userId,
      dto,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.MEMBERS_MANAGE)
  @Delete('companies/:companyId/members/:memberId')
  removeMember(
    @CurrentUser() user: AuthContextPayload,
    @CurrentTenant() tenant: TenantContextPayload,
    @Param('memberId') memberId: string,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.membersService.removeMember(
      tenant.companyId,
      memberId,
      user.userId,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.OWNERSHIP_TRANSFER)
  @Post('companies/:companyId/transfer-ownership')
  transferOwnership(
    @CurrentUser() user: AuthContextPayload,
    @CurrentTenant() tenant: TenantContextPayload,
    @Body() dto: TransferOwnershipDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.membersService.transferOwnership(
      tenant.companyId,
      user.userId,
      dto,
      req.requestId,
    );
  }
}
