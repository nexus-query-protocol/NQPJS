export interface NqpExecutionContext {
    signal?: AbortSignal;
    principal?: unknown;
    tenantId?: string;
    requestId?: string;
}
