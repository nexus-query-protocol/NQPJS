import {
    unsupportedMutationCapabilities,
    validateMutation,
    validateQuery,
    type MutationValidationOptions,
    type NqpDelete,
    type NqpInsert,
    type NqpMutation,
    type NqpMutationResponse,
    type NqpQuery,
    type NqpUpdate,
} from "@nexus-query/core";
import type { NqpResponse } from "@nexus-query/core";

import {
    NqpMutationErrorCodes,
    NqpProtocolError,
} from "../errors/protocol-error.js";
import type { NqpSecurityPipeline } from "../security/security-pipeline.js";
import type { NqpExecutionContext } from "../types/execution-context.js";
import type {
    NqpNamedQuerySource,
    NqpQuerySource,
    NqpSourceMutation,
} from "../types/query-source.js";

export interface NqpQueryServiceOptions {
    maxPageSize?: number;
    maxSortFields?: number;
    supportedVersions?: readonly string[];
    validate?: boolean;
    /** Validation limits and safety switches for INSERT/UPDATE/DELETE. */
    mutation?: MutationValidationOptions;
    /** Authorizes mutations (after validation, before execution). */
    security?: NqpSecurityPipeline;
}

type CapabilitiesReader = (
    ctx?: NqpExecutionContext,
) => Promise<object>;

async function guardMutation(
    mutation: NqpMutation,
    options: NqpQueryServiceOptions,
    sourceSupportsAction: boolean,
    readCapabilities: CapabilitiesReader,
    ctx?: NqpExecutionContext,
): Promise<void> {
    if (options.validate !== false) {
        const v = validateMutation(mutation, {
            supportedVersions: options.supportedVersions,
            ...options.mutation,
        });

        if (!v.valid) {
            throw new NqpProtocolError(
                NqpMutationErrorCodes.invalid,
                v.errors.join("; "),
                400,
            );
        }
    }

    if (!sourceSupportsAction) {
        throw new NqpProtocolError(
            NqpMutationErrorCodes.unsupported,
            `Source does not support ${mutation.action}`,
            501,
        );
    }

    await options.security?.authorizeMutation(mutation, ctx ?? {});

    // Sources advertising only protocol-level capabilities cannot be checked here.
    const advertised = await readCapabilities(ctx);
    if ("comparisonOperators" in advertised) {
        const unsupported = unsupportedMutationCapabilities(
            mutation,
            advertised as Parameters<typeof unsupportedMutationCapabilities>[1],
        );

        if (unsupported.length > 0) {
            throw new NqpProtocolError(
                NqpMutationErrorCodes.unsupported,
                unsupported.join("; "),
                400,
            );
        }
    }
}

function bindResource<M extends { resource: string }>(
    sourceName: string,
    mutation: NqpSourceMutation<M>,
): M {
    if (mutation.resource !== undefined && mutation.resource !== sourceName) {
        throw new NqpProtocolError(
            NqpMutationErrorCodes.resourceMismatch,
            `Mutation resource '${mutation.resource}' does not match source '${sourceName}'`,
            400,
        );
    }

    return { ...mutation, resource: sourceName } as unknown as M;
}

export class NqpQueryService<T = unknown> {
    constructor(
        private readonly source: NqpQuerySource<T>,
        private readonly options: NqpQueryServiceOptions = {},
    ) {}

    async query(q: NqpQuery, ctx?: NqpExecutionContext) {
        if (this.options.validate !== false) {
            const v = validateQuery(q, {
                maxPageSize: this.options.maxPageSize,
                maxSortFields: this.options.maxSortFields,
                supportedVersions: this.options.supportedVersions,
            });

            if (!v.valid) {
                throw new NqpProtocolError(
                    "validation.invalidQuery",
                    v.errors.join("; "),
                    400,
                );
            }
        }

        return this.source.execute(q, ctx);
    }

    async insert(
        mutation: NqpInsert,
        ctx?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        await guardMutation(
            mutation,
            this.options,
            typeof this.source.insert === "function",
            (c) => this.source.capabilities(c),
            ctx,
        );

        return this.source.insert!(mutation, ctx);
    }

    async update(
        mutation: NqpUpdate,
        ctx?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        await guardMutation(
            mutation,
            this.options,
            typeof this.source.update === "function",
            (c) => this.source.capabilities(c),
            ctx,
        );

        return this.source.update!(mutation, ctx);
    }

    async delete(
        mutation: NqpDelete,
        ctx?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        await guardMutation(
            mutation,
            this.options,
            typeof this.source.delete === "function",
            (c) => this.source.capabilities(c),
            ctx,
        );

        return this.source.delete!(mutation, ctx);
    }

    async metadata(ctx?: NqpExecutionContext) {
        return this.source.metadata(ctx);
    }

    async capabilities(ctx?: NqpExecutionContext) {
        return this.source.capabilities(ctx);
    }
}

export class NqpNamedQueryService<T = unknown> {
    constructor(
        private readonly source: NqpNamedQuerySource<T>,
        private readonly options: NqpQueryServiceOptions = {},
    ) {}

    async query(
        sourceName: string,
        q: NqpQuery,
        ctx?: NqpExecutionContext,
    ) {
        if (this.options.validate !== false) {
            const v = validateQuery(q, {
                maxPageSize: this.options.maxPageSize,
                maxSortFields: this.options.maxSortFields,
                supportedVersions: this.options.supportedVersions,
            });

            if (!v.valid) {
                throw new NqpProtocolError(
                    "validation.invalidQuery",
                    v.errors.join("; "),
                    400,
                );
            }
        }

        return this.source.executeFor(sourceName, q, ctx);
    }

    async insert(
        sourceName: string,
        mutation: NqpSourceMutation<NqpInsert>,
        ctx?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        const bound = bindResource<NqpInsert>(sourceName, mutation);
        await guardMutation(
            bound,
            this.options,
            typeof this.source.insertFor === "function",
            (c) => this.source.capabilities(c),
            ctx,
        );

        return this.source.insertFor!(sourceName, bound, ctx);
    }

    async update(
        sourceName: string,
        mutation: NqpSourceMutation<NqpUpdate>,
        ctx?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        const bound = bindResource<NqpUpdate>(sourceName, mutation);
        await guardMutation(
            bound,
            this.options,
            typeof this.source.updateFor === "function",
            (c) => this.source.capabilities(c),
            ctx,
        );

        return this.source.updateFor!(sourceName, bound, ctx);
    }

    async delete(
        sourceName: string,
        mutation: NqpSourceMutation<NqpDelete>,
        ctx?: NqpExecutionContext,
    ): Promise<NqpMutationResponse<T>> {
        const bound = bindResource<NqpDelete>(sourceName, mutation);
        await guardMutation(
            bound,
            this.options,
            typeof this.source.deleteFor === "function",
            (c) => this.source.capabilities(c),
            ctx,
        );

        return this.source.deleteFor!(sourceName, bound, ctx);
    }

    async metadata(sourceName: string, ctx?: NqpExecutionContext) {
        return this.source.metadataFor(sourceName, ctx);
    }

    async capabilities(ctx?: NqpExecutionContext) {
        return this.source.capabilities(ctx);
    }
}
