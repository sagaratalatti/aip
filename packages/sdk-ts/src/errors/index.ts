import { AIPErrorCode } from '@aip/shared';

export class SDKError extends Error {
  constructor(
    public readonly code: AIPErrorCode,
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'SDKError';
  }
}

export class NetworkError extends SDKError {
  constructor(message: string, cause?: unknown) {
    super(AIPErrorCode.CHAIN_ERROR, message, cause);
    this.name = 'NetworkError';
  }
}

export class AuthenticationError extends SDKError {
  constructor(message: string, cause?: unknown) {
    super(AIPErrorCode.UNAUTHORIZED, message, cause);
    this.name = 'AuthenticationError';
  }
}
