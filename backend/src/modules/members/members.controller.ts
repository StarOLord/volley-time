import { Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Body } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentOrg, CurrentUser, OrgRole, type AuthUser, type OrgContext } from '../auth/auth.decorators';
import { InviteDto, InvitesResponseDto, JoinResultDto, MemberBookingsDto, MembersQueryDto, MembersResponseDto, MyMembershipsDto, SetRoleDto } from './members.dto';
import { MembersService } from './members.service';

@ApiTags('members')
@Controller()
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get('orgs/:id/members')
  @OrgRole('organizer')
  @ApiOkResponse({ type: MembersResponseDto })
  list(@CurrentOrg() org: OrgContext, @Query() q: MembersQueryDto): Promise<MembersResponseDto> {
    return this.members.list(org.orgId, q.tab);
  }

  @Get('orgs/:id/members/:userId/bookings')
  @OrgRole('organizer')
  @ApiOkResponse({ type: MemberBookingsDto })
  bookings(@CurrentOrg() org: OrgContext, @Param('userId', ParseUUIDPipe) userId: string): Promise<MemberBookingsDto> {
    return this.members.bookings(org.orgId, userId);
  }

  @Post('orgs/:id/members/:userId/approve')
  @OrgRole('organizer')
  @HttpCode(204)
  approve(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.members.approve(org.orgId, { id: u.id, role: org.role }, userId);
  }

  @Post('orgs/:id/members/:userId/decline')
  @OrgRole('organizer')
  @HttpCode(204)
  decline(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.members.decline(org.orgId, { id: u.id, role: org.role }, userId);
  }

  @Post('orgs/:id/members/:userId/block')
  @OrgRole('organizer')
  @HttpCode(204)
  block(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.members.block(org.orgId, { id: u.id, role: org.role }, userId);
  }

  @Post('orgs/:id/members/:userId/unblock')
  @OrgRole('organizer')
  @HttpCode(204)
  unblock(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.members.unblock(org.orgId, { id: u.id, role: org.role }, userId);
  }

  @Patch('orgs/:id/members/:userId/role')
  @OrgRole('organizer')
  @HttpCode(204)
  setRole(
    @CurrentOrg() org: OrgContext,
    @CurrentUser() u: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: SetRoleDto,
  ) {
    return this.members.setRole(org.orgId, { id: u.id, role: org.role }, userId, dto.role);
  }

  @Delete('orgs/:id/members/:userId')
  @OrgRole('organizer')
  @HttpCode(204)
  remove(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.members.remove(org.orgId, { id: u.id, role: org.role }, userId);
  }

  @Get('orgs/:id/invites')
  @OrgRole('organizer')
  @ApiOkResponse({ type: InvitesResponseDto })
  invites(@CurrentOrg() org: OrgContext): Promise<InvitesResponseDto> {
    return this.members.listInvites(org.orgId);
  }

  @Post('orgs/:id/invites')
  @OrgRole('organizer')
  @ApiCreatedResponse({ type: InviteDto })
  createInvite(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<InviteDto> {
    return this.members.createInvite(org.orgId, u.id);
  }

  @Delete('orgs/:id/invites/:code')
  @OrgRole('organizer')
  @HttpCode(204)
  revokeInvite(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Param('code') code: string) {
    return this.members.revokeInvite(org.orgId, u.id, code);
  }

  /* ---------- Игрок ---------- */

  @Post('clubs/:slug/join')
  @HttpCode(200)
  @ApiOkResponse({ type: JoinResultDto })
  join(@CurrentUser() u: AuthUser, @Param('slug') slug: string): Promise<JoinResultDto> {
    return this.members.joinBySlug(u.id, slug);
  }

  @Post('invites/:code/accept')
  @HttpCode(200)
  @ApiOkResponse({ type: JoinResultDto })
  acceptInvite(@CurrentUser() u: AuthUser, @Param('code') code: string): Promise<JoinResultDto> {
    return this.members.joinByInvite(u.id, code);
  }

  @Delete('clubs/:slug/join')
  @HttpCode(204)
  leave(@CurrentUser() u: AuthUser, @Param('slug') slug: string) {
    return this.members.leave(u.id, slug);
  }

  @Get('me/memberships')
  @ApiOkResponse({ type: MyMembershipsDto })
  my(@CurrentUser() u: AuthUser): Promise<MyMembershipsDto> {
    return this.members.myMemberships(u.id);
  }
}
