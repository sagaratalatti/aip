import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { AIPErrorCode } from '@aip/shared';
import { ApiError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export function errorHandler(error: FastifyError, request: FastifyRequest, reply: FastifyReply) {
  if (error instanceof ApiError) {
    return reply.status(error.statusCode).send({
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
    });
  }

  // Fastify validation errors
  if (error.validation) {
    return reply.status(400).send({
      error: {
        code: AIPErrorCode.INVALID_METADATA,
        message: 'Validation error',
        details: { validation: error.validation },
      },
    });
  }

  // Unexpected errors
  logger.error({ err: error, requestId: request.id }, 'Unhandled error');
  return reply.status(500).send({
    error: {
      code: AIPErrorCode.INTERNAL_ERROR,
      message: 'Internal server error',
    },
  });
}
