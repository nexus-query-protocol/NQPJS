import fp from "fastify-plugin";

import type {
    FastifyPluginAsync,
    FastifyReply
} from "fastify";

import type { NqpQuery } from "@nexus-query/core";

import {
    NqpNamedQueryService,
    NqpProtocolError,
    nqpJsonContentType,
    type NqpNamedQuerySource,
    type NqpQueryService,
    type NqpQueryServiceOptions
} from "@nexus-query/node";


/* ============================================================
 * Plugin Options
 * ============================================================ */

export interface NqpFastifyPluginOptions {
    prefix?: string;

    service?: NqpQueryService;

    metadata?: boolean;
    capabilities?: boolean;

    postgreSql?: NqpNamedQuerySource;
    postgreSqlOptions?: NqpQueryServiceOptions;

    pgPrefix?: string;
}


/* ============================================================
 * NQP Fastify Plugin
 * ============================================================ */

export const nqpFastifyPlugin: FastifyPluginAsync<
    NqpFastifyPluginOptions
> = async (fastify, opts) => {

    // Validate plugin configuration.
    if (!opts.service && !opts.postgreSql) {
        throw new Error(
            "NQP requires a service or postgreSql source"
        );
    }


    /* ========================================================
     * Content Type Parser
     * ======================================================== */

    if (!fastify.hasContentTypeParser(nqpJsonContentType)) {

        fastify.addContentTypeParser(
            nqpJsonContentType,
            { parseAs: "string" },
            (_request, body, done) => {

                try {
                    const parsed = JSON.parse(
                        typeof body === "string"
                            ? body
                            : body.toString("utf8")
                    );

                    done(null, parsed);

                } catch (error) {
                    done(error as Error);
                }
            }
        );
    }


    /* ========================================================
     * Request Context
     * ======================================================== */

    const context = (request: any) => {

        const controller = new AbortController();

        if (request.raw.aborted) {
            controller.abort();
        } else {
            request.raw.once(
                "aborted",
                () => controller.abort()
            );
        }

        return {
            signal: controller.signal,
            requestId: String(request.id),
            principal: request.user
        };
    };


    /* ========================================================
     * Generic NQP Service Routes
     * ======================================================== */

    if (opts.service) {

        const prefix = opts.prefix ?? "/api/nqp";

        // Execute NQP query.
        fastify.post(
            `${prefix}/query`,
            async (request, reply) => {

                reply.type(nqpJsonContentType);

                try {
                    return await opts.service!.query(
                        request.body as NqpQuery,
                        context(request)
                    );
                } catch (error) {
                    return handleError(error, reply);
                }
            }
        );


        // Resource metadata.
        if (opts.metadata !== false) {

            fastify.get(
                `${prefix}/$metadata`,
                async (request, reply) => {

                    reply.type(nqpJsonContentType);

                    try {
                        return await opts.service!.metadata(
                            context(request)
                        );
                    } catch (error) {
                        return handleError(error, reply);
                    }
                }
            );
        }


        // Provider capabilities.
        if (opts.capabilities !== false) {

            fastify.get(
                `${prefix}/$capabilities`,
                async (request, reply) => {

                    reply.type(nqpJsonContentType);

                    try {
                        return await opts.service!.capabilities(
                            context(request)
                        );
                    } catch (error) {
                        return handleError(error, reply);
                    }
                }
            );
        }
    }


    /* ========================================================
     * PostgreSQL Named Query Routes
     * ======================================================== */

    if (opts.postgreSql) {

        const prefix = opts.pgPrefix ?? "/api/pg";

        const postgreSql = new NqpNamedQueryService(
            opts.postgreSql,
            opts.postgreSqlOptions
        );


        // Execute named query.
        fastify.post(
            `${prefix}/:sourceName/query`,
            async (request, reply) => {

                reply.type(nqpJsonContentType);

                try {
                    const sourceName = (
                        request.params as any
                    ).sourceName as string;

                    return await postgreSql.query(
                        sourceName,
                        request.body as NqpQuery,
                        context(request)
                    );

                } catch (error) {
                    return handleError(error, reply);
                }
            }
        );


        // Named query metadata.
        if (opts.metadata !== false) {

            fastify.get(
                `${prefix}/:sourceName/metadata`,
                async (request, reply) => {

                    reply.type(nqpJsonContentType);

                    try {
                        const sourceName = (
                            request.params as any
                        ).sourceName as string;

                        return await postgreSql.metadata(
                            sourceName,
                            context(request)
                        );

                    } catch (error) {
                        return handleError(error, reply);
                    }
                }
            );
        }


        // PostgreSQL provider capabilities.
        if (opts.capabilities !== false) {

            fastify.get(
                `${prefix}/$capabilities`,
                async (request, reply) => {

                    reply.type(nqpJsonContentType);

                    try {
                        return await postgreSql.capabilities(
                            context(request)
                        );
                    } catch (error) {
                        return handleError(error, reply);
                    }
                }
            );
        }
    }
};


/* ============================================================
 * Error Handling
 * ============================================================ */

function handleError(
    error: unknown,
    reply: FastifyReply
) {

    if (error instanceof NqpProtocolError) {

        return reply
            .code(error.status)
            .send({
                error: {
                    code: error.code,
                    message: error.message,
                    details: error.details
                }
            });
    }

    throw error;
}


/* ============================================================
 * Plugin Registration
 * ============================================================ */

export default fp(
    nqpFastifyPlugin,
    {
        name: "nqp"
    }
);
