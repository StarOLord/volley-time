import { Module } from '@nestjs/common';
import { IndexNowModule } from '../indexnow/indexnow.service';
import { StorageModule } from '../storage/storage.module';
import { OrgsController } from './orgs.controller';
import { OrgsService } from './orgs.service';

@Module({ imports: [StorageModule, IndexNowModule], controllers: [OrgsController], providers: [OrgsService], exports: [OrgsService] })
export class OrgsModule {}
