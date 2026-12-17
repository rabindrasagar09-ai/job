import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

// Standalone worker process entrypoint: ensures workers run even if the HTTP API sets ENABLE_EMBEDDED_WORKERS=false.
process.env.ENABLE_EMBEDDED_WORKERS = 'true';

import { AppModule } from './app.module';

async function bootstrapWorker() {
  const logger = new Logger('WorkerBootstrap');
  const app = await NestFactory.createApplicationContext(AppModule);
  app.enableShutdownHooks();
  logger.log('Standalone job-portal worker context started.');
}

void bootstrapWorker();
