import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { DocumentsService } from './documents.service';

export class CreateDocumentDto {
  @IsString() @MinLength(3) @MaxLength(200) title: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsString() categoryKey?: string;
  @IsIn(['EVERYONE', 'COMMITTEE_ONLY']) visibility: 'EVERYONE' | 'COMMITTEE_ONLY';
  @IsString() fileId: string;
}

export class ReplaceDocumentDto {
  @IsString() fileId: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class UpdateDocumentDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsIn(['EVERYONE', 'COMMITTEE_ONLY']) visibility?: 'EVERYONE' | 'COMMITTEE_ONLY';
  @IsOptional() @IsIn(['PUBLISHED', 'ARCHIVED']) status?: 'PUBLISHED' | 'ARCHIVED';
}

/** Documents and knowledge centre endpoints (BRD 12). */
@Controller()
export class DocumentsController {
  constructor(private documents: DocumentsService) {}

  @Get('documents')
  list(@CurrentUser() user: UserContext, @Query('category') category?: string, @Query('q') q?: string) {
    return this.documents.list(user, { categoryKey: category, q });
  }

  @Get('documents/:id')
  get(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.documents.get(user, id);
  }

  // ----- admin -----

  @RequirePermissions('documents.manage')
  @Get('admin/documents')
  adminList(@Query('status') status?: string) {
    return this.documents.adminList(status);
  }

  @RequirePermissions('documents.manage')
  @Post('admin/documents')
  create(@CurrentUser() admin: UserContext, @Body() dto: CreateDocumentDto) {
    return this.documents.adminCreate(admin, dto);
  }

  @RequirePermissions('documents.manage')
  @Post('admin/documents/:id/replace')
  replace(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: ReplaceDocumentDto) {
    return this.documents.replace(admin, id, dto.fileId, dto.note);
  }

  @RequirePermissions('documents.manage')
  @Put('admin/documents/:id')
  update(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: UpdateDocumentDto) {
    return this.documents.adminUpdate(admin, id, dto);
  }

  @RequirePermissions('documents.manage')
  @Post('admin/documents/:id/archive')
  archive(@CurrentUser() admin: UserContext, @Param('id') id: string) {
    return this.documents.adminUpdate(admin, id, { status: 'ARCHIVED' });
  }
}