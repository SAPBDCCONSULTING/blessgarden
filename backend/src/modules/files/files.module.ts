import { Module, Provider } from '@nestjs/common';
import { FilesService } from './files.service';
import { FileAccessService } from './file-access.service';
import { FilesController } from './files.controller';
import { FileStorage, PrismaStorage } from './file-storage';

const storageProvider: Provider = {
  provide: FileStorage,
  useClass: PrismaStorage,
};

/**
 * File storage module (BRD 19.5): PostgreSQL-backed storage behind a
 * StorageService interface so S3-compatible storage can be added later.
 */
@Module({
  providers: [storageProvider, FilesService, FileAccessService],
  controllers: [FilesController],
  exports: [FilesService, FileAccessService, FileStorage],
})
export class FilesModule {}

