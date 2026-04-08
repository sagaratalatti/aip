export class ToolError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ToolError';
  }

  static notFound(entity: string, id: string): ToolError {
    return new ToolError('NOT_FOUND', `${entity} not found: ${id}`);
  }

  static validation(message: string): ToolError {
    return new ToolError('VALIDATION_ERROR', message);
  }

  static internal(message: string): ToolError {
    return new ToolError('INTERNAL_ERROR', message);
  }
}
