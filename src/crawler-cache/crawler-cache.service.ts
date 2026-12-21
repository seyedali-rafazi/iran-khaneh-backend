import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const DEFAULT_TTL_SECONDS = 6 * 60 * 60; // 6 hours

interface MemoryEntry {
  payload: unknown;
  updatedAt: Date;
  expiresAt: Date;
}

@Injectable()
export class CrawlerCacheService {
  private readonly memoryCache = new Map<string, MemoryEntry>();

  constructor(private readonly prisma: PrismaService) {}

  async get(key: string) {
    const now = Date.now();
    const mem = this.memoryCache.get(key);
    if (mem && mem.expiresAt.getTime() > now) {
      return {
        hit: true,
        key,
        payload: mem.payload,
        updatedAt: mem.updatedAt.toISOString(),
        expiresAt: mem.expiresAt.toISOString(),
        source: 'memory',
      };
    }

    const row = await this.prisma.crawlerCache.findUnique({ where: { key } });
    if (!row) {
      return { hit: false, key, payload: null };
    }

    if (row.expiresAt.getTime() <= now) {
      this.memoryCache.delete(key);
      return {
        hit: false,
        expired: true,
        key,
        payload: row.payload,
        updatedAt: row.updatedAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
        source: 'database',
      };
    }

    this.memoryCache.set(key, {
      payload: row.payload,
      updatedAt: row.updatedAt,
      expiresAt: row.expiresAt,
    });

    return {
      hit: true,
      key,
      payload: row.payload,
      updatedAt: row.updatedAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      source: 'database',
    };
  }

  async set(key: string, payload: unknown, ttlSeconds = DEFAULT_TTL_SECONDS) {
    const safeTtl =
      Number.isFinite(ttlSeconds) && ttlSeconds >= 60
        ? Math.floor(ttlSeconds)
        : DEFAULT_TTL_SECONDS;
    const expiresAt = new Date(Date.now() + safeTtl * 1000);
    const jsonPayload = payload as Prisma.InputJsonValue;

    const row = await this.prisma.crawlerCache.upsert({
      where: { key },
      update: {
        payload: jsonPayload,
        expiresAt,
      },
      create: {
        key,
        payload: jsonPayload,
        expiresAt,
      },
    });

    this.memoryCache.set(key, {
      payload: row.payload,
      updatedAt: row.updatedAt,
      expiresAt: row.expiresAt,
    });

    return {
      saved: true,
      key: row.key,
      updatedAt: row.updatedAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    };
  }

  async remove(key: string) {
    this.memoryCache.delete(key);
    await this.prisma.crawlerCache.deleteMany({ where: { key } });
    return { deleted: true, key };
  }
}
