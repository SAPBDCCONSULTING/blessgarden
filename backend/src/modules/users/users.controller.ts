import { Body, Controller, Delete, Get, Patch, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Visibility } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ApiError } from '../../common/http-errors';
import { UserContext } from '../../common/user-context';
import { UsersService } from './users.service';
import { FilesService } from '../files/files.service';

export class UpdateProfileDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100)
  fullName?: string;

  @IsOptional() @IsString() @MaxLength(120)
  email?: string;

  @IsOptional() @IsIn(['EN', 'HI'])
  language?: 'EN' | 'HI';

  @IsOptional() @IsBoolean()
  uiLargeText?: boolean;

  @IsOptional() @IsString() @MaxLength(400)
  intro?: string;

  @IsOptional() @IsString() @MaxLength(120)
  designation?: string;

  @IsOptional()
  privacy?: Record<string, Visibility | boolean>;
}

export class DataRequestDto {
  @IsIn(['EXPORT', 'DELETE'])
  kind: 'EXPORT' | 'DELETE';

  @IsOptional() @IsString() @MaxLength(500)
  note?: string;
}

/** Own profile and privacy (BRD 11.1, 23.4). */
@Controller()
export class UsersController {
  constructor(
    private usersSvc: UsersService,
    private files: FilesService,
  ) {}

  @Get('users/me/profile')
  myProfile(@CurrentUser() user: UserContext) {
    return this.usersSvc.myProfile(user.id);
  }

  @Patch('users/me')
  updateMe(@CurrentUser() user: UserContext, @Body() dto: UpdateProfileDto) {
    return this.usersSvc.updateMe(user.id, dto as never);
  }

  @Post('users/me/photo')
  @UseInterceptors(FileInterceptor('file'))
  async uploadPhoto(@CurrentUser() user: UserContext, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw ApiError.badRequest('Choose a photo to upload.');
    const stored = await this.files.uploadImage(file, {
      uploaderId: user.id,
      linkType: 'PROFILE',
      linkId: user.id,
    });
    await this.usersSvc.setPhoto(user.id, stored.id);
    return { photoFileId: stored.id };
  }

  @Delete('users/me/photo')
  async removePhoto(@CurrentUser() user: UserContext) {
    await this.usersSvc.setPhoto(user.id, null);
    return { ok: true };
  }

  @Post('users/me/data-request')
  requestData(@CurrentUser() user: UserContext, @Body() dto: DataRequestDto) {
    return this.usersSvc.requestData(user.id, dto.kind, dto.note);
  }

  @Get('users/me/data-requests')
  myRequests(@CurrentUser() user: UserContext) {
    return this.usersSvc.myDataRequests(user.id);
  }
}
