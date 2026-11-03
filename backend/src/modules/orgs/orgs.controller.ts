import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentOrg, CurrentUser, OrgRole, type AuthUser, type OrgContext } from '../auth/auth.decorators';
import {
  CreateOrgDto,
  DeleteOrgDto,
  LogoUploadDto,
  LogoUploadResponseDto,
  OrgDto,
  OrgSettingsDto,
  PrivacyDto,
  TransferOrgDto,
  UpdateOrgDto,
  UpdateOrgSettingsDto,
  UpdatePrivacyDto,
} from './orgs.dto';
import { OrgsService } from './orgs.service';

@ApiTags('orgs')
@Controller('orgs')
export class OrgsController {
  constructor(private readonly orgs: OrgsService) {}

  @Post()
  @ApiCreatedResponse({ type: OrgDto })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrgDto): Promise<OrgDto> {
    const org = await this.orgs.create(user.id, dto);
    return this.orgs.view(org.id, 'owner');
  }

  @Get(':id')
  @OrgRole('player')
  @ApiOkResponse({ type: OrgDto })
  get(@CurrentOrg() org: OrgContext): Promise<OrgDto> {
    return this.orgs.view(org.orgId, org.role);
  }

  @Patch(':id')
  @OrgRole('organizer')
  @ApiOkResponse({ type: OrgDto })
  async update(@CurrentOrg() org: OrgContext, @CurrentUser() user: AuthUser, @Body() dto: UpdateOrgDto): Promise<OrgDto> {
    await this.orgs.update(org.orgId, user.id, dto);
    return this.orgs.view(org.orgId, org.role);
  }

  /** Presigned PUT для логотипа; затем PATCH /orgs/:id { logoKey }. */
  @Post(':id/logo/upload-url')
  @OrgRole('organizer')
  @ApiCreatedResponse({ type: LogoUploadResponseDto })
  logoUpload(@CurrentOrg() org: OrgContext, @Body() dto: LogoUploadDto): Promise<LogoUploadResponseDto> {
    return this.orgs.logoUploadUrl(org.orgId, dto.contentType);
  }

  @Get(':id/settings')
  @OrgRole('organizer')
  @ApiOkResponse({ type: OrgSettingsDto })
  settings(@CurrentOrg() org: OrgContext): Promise<OrgSettingsDto> {
    return this.orgs.settings(org.orgId);
  }

  @Patch(':id/settings')
  @OrgRole('organizer')
  @ApiOkResponse({ type: OrgSettingsDto })
  updateSettings(@CurrentOrg() org: OrgContext, @CurrentUser() user: AuthUser, @Body() dto: UpdateOrgSettingsDto): Promise<OrgSettingsDto> {
    return this.orgs.updateSettings(org.orgId, user.id, dto);
  }

  @Get(':id/privacy')
  @OrgRole('organizer')
  @ApiOkResponse({ type: PrivacyDto })
  privacy(@CurrentOrg() org: OrgContext): Promise<PrivacyDto> {
    return this.orgs.privacy(org.orgId);
  }

  @Patch(':id/privacy')
  @OrgRole('organizer')
  @ApiOkResponse({ type: PrivacyDto })
  updatePrivacy(@CurrentOrg() org: OrgContext, @CurrentUser() user: AuthUser, @Body() dto: UpdatePrivacyDto): Promise<PrivacyDto> {
    return this.orgs.updatePrivacy(org.orgId, user.id, dto);
  }

  @Post(':id/archive')
  @OrgRole('owner')
  @HttpCode(204)
  archive(@CurrentOrg() org: OrgContext, @CurrentUser() user: AuthUser) {
    return this.orgs.archive(org.orgId, user.id);
  }

  @Post(':id/transfer')
  @OrgRole('owner')
  @HttpCode(204)
  transfer(@CurrentOrg() org: OrgContext, @CurrentUser() user: AuthUser, @Body() dto: TransferOrgDto) {
    return this.orgs.transfer(org.orgId, user.id, dto.userId);
  }

  @Delete(':id')
  @OrgRole('owner')
  @HttpCode(204)
  remove(@CurrentOrg() org: OrgContext, @CurrentUser() user: AuthUser, @Body() dto: DeleteOrgDto) {
    return this.orgs.remove(org.orgId, user.id, dto.confirmSlug);
  }
}
