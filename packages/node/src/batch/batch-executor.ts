import type {
    NqpBatchRequest,
    NqpBatchResponse,
} from "@nexus-query/core";

import { NqpProtocolError } from "../errors/protocol-error.js";
import type { NqpExecutionContext } from "../types/execution-context.js";
import type { NqpQueryService } from "../services/query-service.js";

export interface NqpBatchExecutor {
    execute(
        batch: NqpBatchRequest,
        ctx?: NqpExecutionContext,
    ): Promise<NqpBatchResponse>;
}

export class DefaultNqpBatchExecutor implements NqpBatchExecutor {
    constructor(
        private readonly services: Record<string, NqpQueryService>,
    ) {}

    async execute(batch: NqpBatchRequest, ctx?: NqpExecutionContext) {
        const results = [] as NqpBatchResponse["results"];

        for (let i = 0; i < batch.queries.length; i++) {
            try {
                results.push({
                    index: i,
                    success: true,
                    data: await this.services["default"].query(
                        batch.queries[i],
                        ctx,
                    ),
                });
            } catch (e) {
                const x = e as NqpProtocolError;

                results.push({
                    index: i,
                    success: false,
                    error: {
                        code: x.code ?? "query.failed",
                        message: x.message,
                    },
                });

                if (batch.atomic) break;
            }
        }

        return { results };
    }
}
