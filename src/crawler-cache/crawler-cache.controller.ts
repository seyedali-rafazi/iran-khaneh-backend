import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
} from '@nestjs/common';
import { CrawlerCacheService } from './crawler-cache.service';
import { UpsertCrawlerCacheDto } from './dto/crawler-cache.dto';

function normalizeKey(raw: string): string {
  const key = raw.trim();
  if (!key || key.length > 120 || !/^[a-zA-Z0-9:_-]+$/.test(key)) {
    throw new BadRequestException('Invalid cache key');
  }
  return key;
}

@Controller('crawler-cache')
export class CrawlerCacheController {
  constructor(private readonly crawlerCacheService: CrawlerCacheService) {}

  @Get(':key')
  get(@Param('key') rawKey: string) {
    return this.crawlerCacheService.get(normalizeKey(rawKey));
  }

  @Put(':key')
  set(@Param('key') rawKey: string, @Body() dto: UpsertCrawlerCacheDto) {
    return this.crawlerCacheService.set(
      normalizeKey(rawKey),
      dto.payload,
      dto.ttlSeconds,
    );
  }

  @Delete(':key')
  remove(@Param('key') rawKey: string) {
    return this.crawlerCacheService.remove(normalizeKey(rawKey));
  }
}
