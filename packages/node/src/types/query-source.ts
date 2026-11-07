import type {
    NqpCapabilities,
    NqpProviderCapabilities,
    NqpResourceMetadata,
    NqpQuery,
    NqpResponse,
} from "@nexus-query/core";

import type { NqpExecutionContext } from "./execution-context.js";

export interface NqpQuerySource<T = unknown> {
    metadata(context?: NqpExecutionContext): Promise<NqpResourceMetadata>;
    capabilities(
        context?: NqpExecutionContext,
    ): Promise<NqpCapabilities | NqpProviderCapabilities>;
    execute(
        query: NqpQuery,
        context?: NqpExecutionContext,
    ): Promise<NqpResponse<T>>;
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
}
