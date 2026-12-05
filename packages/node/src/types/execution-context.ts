export interface NqpAuditInfo {
    actor?: string;
    reason?: string;
    metadata?: Record<string, unknown>;
}

export interface NqpExecutionContext {
    signal?: AbortSignal;
    principal?: unknown;
    tenantId?: string;
    requestId?: string;
    /** Opaque, provider-specific transaction handle used by mutations. */
    transaction?: unknown;
    audit?: NqpAuditInfo;
}
