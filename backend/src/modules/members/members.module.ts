import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { MembersController } from './members.controller';
import { MembersService } from './members.service';

@Module({ imports: [StorageModule], controllers: [MembersController], providers: [MembersService], exports: [MembersService] })
export class MembersModule {}
