import { IsInt, IsNotEmpty, IsOptional, Max, Min } from 'class-validator';

export class UpsertCrawlerCacheDto {
  @IsNotEmpty()
  payload!: unknown;

  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(60 * 60 * 24 * 7)
  ttlSeconds?: number;
}
