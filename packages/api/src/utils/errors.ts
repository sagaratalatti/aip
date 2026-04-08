import { AIPErrorCode } from '@aip/shared';

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: AIPErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static notFound(fingerprint: string): ApiError {
    return new ApiError(404, AIPErrorCode.AGENT_NOT_FOUND, `Agent not found: ${fingerprint}`);
  }

  static unauthorized(message = 'Unauthorized'): ApiError {
    return new ApiError(401, AIPErrorCode.UNAUTHORIZED, message);
  }

  static badRequest(code: AIPErrorCode, message: string): ApiError {
    return new ApiError(400, code, message);
  }

  static rateLimited(): ApiError {
    return new ApiError(429, AIPErrorCode.RATE_LIMITED, 'Rate limit exceeded');
  }

  static internal(message = 'Internal server error'): ApiError {
    return new ApiError(500, AIPErrorCode.INTERNAL_ERROR, message);
  }
}
