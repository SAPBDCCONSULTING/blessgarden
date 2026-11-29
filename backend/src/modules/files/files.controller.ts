import { Controller, Delete, Get, Param, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ApiError } from '../../common/http-errors';
import { UserContext } from '../../common/user-context';
import { FilesService } from './files.service';
import { FileAccessService } from './file-access.service';

/**
 * File endpoints. All downloads are authenticated; uploads land in
 * PostgreSQL behind the storage interface. Chunk uploads for complaint
 * evidence reuse the same endpoints with an explicit purpose.
 */
@Controller('files')
export class FilesController {
  constructor(
    private files: FilesService,
    private access: FileAccessService,
  ) {}

  @Post('images')
  @UseInterceptors(FileInterceptor('file'))
  uploadImage(@CurrentUser() user: UserContext, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw ApiError.badRequest('Attach a file in the "file" field.');
    return this.files.uploadImage(file, { uploaderId: user.id });
  }

  @Post('documents')
  @UseInterceptors(FileInterceptor('file'))
  uploadDocument(@CurrentUser() user: UserContext, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw ApiError.badRequest('Attach a file in the "file" field.');
    return this.files.uploadDocument(file, { uploaderId: user.id });
  }

  @Get(':id')
  async download(
    @Res() res: Response,
    @CurrentUser() user: UserContext | undefined,
    @Param('id') id: string,
    @Query('download') download?: string,
  ) {
    const { file, data } = await this.access.fetchForDownload(id, user);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', data.byteLength);
    res.setHeader('Cache-Control', 'private, max-age=0, no-store');
    res.setHeader(
      'Content-Disposition',
      `${download === '1' ? 'attachment' : 'inline'}; filename="${encodeRFC5987(file.fileName)}"`,
    );
    res.send(data);
  }

  /** Thumbnails are always safe-to-cache } images re-encoded without EXIF. */
  @Get(':id/thumb')
  async thumbnail(
    @CurrentUser() user: UserContext | undefined,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const { data } = await this.access.fetchThumbnail(id, user);
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(data);
  }

  @Delete(':id')
  remove(@CurrentUser() user: UserContext, @Param('id') id: string) {
    const moderation =
      user.isModerator || user.isCommitteeAdmin || user.isSuperAdmin;
    return this.files.remove(id, user.id, moderation);
  }
}

function encodeRFC5987(name: string): string {
  return encodeURIComponent(name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16));
}
