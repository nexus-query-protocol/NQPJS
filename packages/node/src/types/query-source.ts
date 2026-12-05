import type {
    NqpCapabilities,
    NqpDelete,
    NqpInsert,
    NqpMutationResponse,
    NqpProviderCapabilities,
    NqpResourceMetadata,
    NqpQuery,
    NqpResponse,
    NqpUpdate,
} from "@nexus-query/core";

import type { NqpExecutionContext } from "./execution-context.js";

/**
 * A mutation as received by a named source. `resource` may be omitted because
 * the source name identifies the target; if present it must equal the source name.
 */
export type NqpSourceMutation<M extends { resource: string }> =
    Omit<M, "resource"> & { resource?: string };

/**
 * Mutation methods are optional: a source that omits them is read-only and the
 * service rejects mutations with `mutation.unsupported` (501).
 */
export interface NqpQuerySource<T = unknown> {
    metadata(context?: NqpExecutionContext): Promise<NqpResourceMetadata>;
    capabilities(
        context?: NqpExecutionContext,
    ): Promise<NqpCapabilities | NqpProviderCapabilities>;
    execute(
        query: NqpQuery,
        context?: NqpExecutionContext,
    ): Promise<NqpResponse<T>>;
    insert?(
        mutation: NqpInsert,
        context?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>>;
    update?(
        mutation: NqpUpdate,
        context?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>>;
    delete?(
        mutation: NqpDelete,
        context?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>>;
}

export interface NqpNamedQuerySource<T = unknown> {
    metadataFor(
        sourceName: string,
        context?: NqpExecutionContext,
    ): Promise<NqpResourceMetadata>;
    capabilities(
        context?: NqpExecutionContext,
    ): Promise<NqpCapabilities | NqpProviderCapabilities>;
    executeFor(
        sourceName: string,
        query: NqpQuery,
        context?: NqpExecutionContext,
    ): Promise<NqpResponse<T>>;
    insertFor?(
        sourceName: string,
        mutation: NqpInsert,
        context?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>>;
    updateFor?(
        sourceName: string,
        mutation: NqpUpdate,
        context?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>>;
    deleteFor?(
        sourceName: string,
        mutation: NqpDelete,
        context?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>>;
}
