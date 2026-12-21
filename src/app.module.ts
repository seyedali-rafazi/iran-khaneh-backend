import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { CrawlerCacheModule } from './crawler-cache/crawler-cache.module';
import { FavoritesModule } from './favorites/favorites.module';
import { HealthController } from './health.controller';
import { MailModule } from './mail/mail.module';
import { NewsletterModule } from './newsletter/newsletter.module';
import { PrismaModule } from './prisma/prisma.module';
import { TicketsModule } from './tickets/tickets.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    MailModule,
    AuthModule,
    AdminModule,
    FavoritesModule,
    TicketsModule,
    CrawlerCacheModule,
    NewsletterModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
