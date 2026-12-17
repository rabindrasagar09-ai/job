import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerStorage } from '@nestjs/throttler';
import Redis from 'ioredis';

interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage, OnModuleDestroy {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly redis: Redis | null = null;
  private readonly memoryFallback = new Map<
    string,
    { hits: number; expiresAt: number; blockedUntil: number }
  >();

  constructor(private readonly config: ConfigService) {
    const redisUrl = this.config.get<string>('REDIS_URL');
    if (redisUrl && this.config.get<string>('REDIS_ENABLED', 'true') !== 'false') {
      this.redis = new Redis(redisUrl, {
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        lazyConnect: true,
      });
      this.redis.on('error', (err) => {
        this.logger.warn(`Redis throttler fallback active: ${err.message}`);
      });
      void this.redis.connect().catch(() => undefined);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
    }
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const namespaced = `throttle:${throttlerName}:${key}`;

    if (this.redis && this.redis.status === 'ready') {
      try {
        const blockKey = `${namespaced}:blocked`;
        const blockTtlMs = await this.redis.pttl(blockKey);
        if (blockTtlMs > 0) {
          return {
            totalHits: limit + 1,
            timeToExpire: Math.ceil(blockTtlMs / 1000),
            isBlocked: true,
            timeToBlockExpire: Math.ceil(blockTtlMs / 1000),
          };
        }

        const totalHits = await this.redis.incr(namespaced);
        if (totalHits === 1) {
          await this.redis.pexpire(namespaced, ttl);
        }
        const pttl = await this.redis.pttl(namespaced);
        const timeToExpire = Math.max(1, Math.ceil((pttl > 0 ? pttl : ttl) / 1000));

        if (totalHits > limit && blockDuration > 0) {
          await this.redis.psetex(blockKey, blockDuration, '1');
          return {
            totalHits,
            timeToExpire,
            isBlocked: true,
            timeToBlockExpire: Math.ceil(blockDuration / 1000),
          };
        }

        return {
          totalHits,
          timeToExpire,
          isBlocked: totalHits > limit,
          timeToBlockExpire: 0,
        };
      } catch {
        // Fall through to in-memory limiter if Redis drops mid-request
      }
    }

    const now = Date.now();
    const existing = this.memoryFallback.get(namespaced);
    if (existing && existing.blockedUntil > now) {
      const rem = Math.ceil((existing.blockedUntil - now) / 1000);
      return {
        totalHits: limit + 1,
        timeToExpire: rem,
        isBlocked: true,
        timeToBlockExpire: rem,
      };
    }

    if (!existing || existing.expiresAt <= now) {
      this.memoryFallback.set(namespaced, {
        hits: 1,
        expiresAt: now + ttl,
        blockedUntil: 0,
      });
      return {
        totalHits: 1,
        timeToExpire: Math.ceil(ttl / 1000),
        isBlocked: false,
        timeToBlockExpire: 0,
      };
    }

    existing.hits += 1;
    if (existing.hits > limit && blockDuration > 0) {
      existing.blockedUntil = now + blockDuration;
    }

    return {
      totalHits: existing.hits,
      timeToExpire: Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)),
      isBlocked: existing.hits > limit,
      timeToBlockExpire:
        existing.blockedUntil > now
          ? Math.ceil((existing.blockedUntil - now) / 1000)
          : 0,
    };
  }
}
