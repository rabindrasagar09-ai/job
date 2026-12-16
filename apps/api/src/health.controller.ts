import { Controller, Get } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiTags } from '@nestjs/swagger';
import { Connection } from 'mongoose';
import { Public } from './modules/auth/decorators/auth.decorators';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Public()
  @Get()
  async check() {
    let mongoStatus = 'disconnected';
    if (this.connection.readyState === 1 && this.connection.db) {
      await this.connection.db.admin().ping();
      mongoStatus = 'connected';
    }
    return {
      status: mongoStatus === 'connected' ? 'ok' : 'degraded',
      database: mongoStatus,
      databaseName: this.connection.name,
      timestamp: new Date().toISOString(),
    };
  }
}
