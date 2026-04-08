import { allFunctions } from '../functions/index.js';

export interface OpenAPIGenerateConfig {
  apiUrl: string;
}

interface OpenAPISpec {
  openapi: string;
  info: {
    title: string;
    description: string;
    version: string;
  };
  servers: Array<{ url: string; description: string }>;
  paths: Record<string, unknown>;
  components: {
    securitySchemes: Record<string, unknown>;
  };
  security: Array<Record<string, string[]>>;
}

export function generateOpenAPISpec(config: OpenAPIGenerateConfig): OpenAPISpec {
  const paths: Record<string, unknown> = {};

  for (const tool of allFunctions) {
    const fn = tool.function;
    const endpointPath = `/v1/tools/${fn.name}`;

    const requestBodyProperties: Record<string, unknown> = {};
    const requiredFields: string[] = [];

    const params = fn.parameters as {
      properties?: Record<string, unknown>;
      required?: string[];
    } | undefined;

    if (params?.properties) {
      for (const [key, value] of Object.entries(params.properties)) {
        requestBodyProperties[key] = value;
      }
    }
    if (params?.required) {
      requiredFields.push(...params.required);
    }

    paths[endpointPath] = {
      post: {
        operationId: fn.name,
        summary: fn.description,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: requestBodyProperties,
                ...(requiredFields.length > 0 ? { required: requiredFields } : {}),
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Successful operation',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: {
                      type: 'boolean',
                      description: 'Whether the operation succeeded',
                    },
                    data: {
                      type: 'object',
                      description: 'Operation result data',
                    },
                    error: {
                      type: 'object',
                      description: 'Error details (present when success is false)',
                      properties: {
                        code: { type: 'string' },
                        message: { type: 'string' },
                      },
                    },
                    metadata: {
                      type: 'object',
                      description: 'Response metadata',
                      properties: {
                        cached: { type: 'boolean' },
                        latencyMs: { type: 'number' },
                      },
                    },
                  },
                  required: ['success'],
                },
              },
            },
          },
          '400': {
            description: 'Invalid input parameters',
          },
          '401': {
            description: 'Missing or invalid authentication',
          },
          '500': {
            description: 'Internal server error',
          },
        },
        security: [{ bearerAuth: [] }],
      },
    };
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Agent Identity Protocol (AIP) Tools API',
      description:
        'API for managing decentralized AI agent identities, reputation, trust graphs, and on-chain interactions via the Agent Identity Protocol.',
      version: '0.1.0',
    },
    servers: [
      {
        url: config.apiUrl,
        description: 'AIP Tools API server',
      },
    ],
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'API Key',
          description: 'AIP API key for authentication',
        },
      },
    },
    security: [{ bearerAuth: [] }],
  };
}
