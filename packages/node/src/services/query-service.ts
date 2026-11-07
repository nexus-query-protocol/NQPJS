import { validateQuery, type NqpQuery } from "@nexus-query/core";
import type { NqpResponse } from "@nexus-query/core";

import { NqpProtocolError } from "../errors/protocol-error.js";
import type { NqpExecutionContext } from "../types/execution-context.js";
import type {
    NqpNamedQuerySource,
    NqpQuerySource,
} from "../types/query-source.js";

export interface NqpQueryServiceOptions {
    maxPageSize?: number;
    maxSortFields?: number;
    supportedVersions?: readonly string[];
    validate?: boolean;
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

    async metadata(sourceName: string, ctx?: NqpExecutionContext) {
        return this.source.metadataFor(sourceName, ctx);
    }

    async capabilities(ctx?: NqpExecutionContext) {
        return this.source.capabilities(ctx);
    }
}
