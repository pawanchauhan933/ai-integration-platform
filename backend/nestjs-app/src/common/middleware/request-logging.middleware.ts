
import {
  Injectable,
  NestMiddleware,
  Logger,
} from '@nestjs/common';

import { Request, Response, NextFunction } from 'express';

@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RequestLoggingMiddleware.name);

  use(
    request: Request,
    response: Response,
    next: NextFunction,
  ): void {
    const startTime = process.hrtime.bigint();

    response.on('finish', () => {
      const endTime = process.hrtime.bigint();

      const durationMs =
        Number(endTime - startTime) / 1_000_000;

      const statusCode = response.statusCode;

      const logData = {
        message: 'HTTP request completed',
        requestId: request['requestId'],
        method: request.method,
        url: request.path,
        statusCode,
        durationMs: Number(durationMs.toFixed(2)),
        timestamp: new Date().toISOString(),
      };

      const logMessage = JSON.stringify(logData);

      if (statusCode >= 500) {
        this.logger.error(logMessage);
      } else if (statusCode >= 400) {
        this.logger.warn(logMessage);
      } else {
        this.logger.log(logMessage);
      }
    });

    next();
  }
}
