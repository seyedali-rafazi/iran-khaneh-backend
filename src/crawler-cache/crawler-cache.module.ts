import { Module } from '@nestjs/common';
import { CrawlerCacheController } from './crawler-cache.controller';
import { CrawlerCacheService } from './crawler-cache.service';

@Module({
  controllers: [CrawlerCacheController],
  providers: [CrawlerCacheService],
  exports: [CrawlerCacheService],
})
export class CrawlerCacheModule {}
