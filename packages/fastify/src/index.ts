import fp from "fastify-plugin";

import type {
    FastifyPluginAsync,
    FastifyReply,
    FastifyRequest
} from "fastify";

import type { NqpMutationResponse, NqpQuery } from "@nexus-query/core";

import {
    NqpNamedQueryService,
    NqpProtocolError,
    nqpJsonContentType,
    type NqpExecutionContext,
    type NqpNamedQuerySource,
    type NqpQueryService,
    type NqpQueryServiceOptions
} from "@nexus-query/node";


/* ============================================================
 * Plugin Options
 * ============================================================ */

export interface NqpFastifyMutationOptions {
    /** Maximum request body size in bytes for mutation routes. Default 1 MiB. */
    bodyLimit?: number;

    /**
     * Adjusts the execution context of every mutation, e.g. to add
     * `audit` information, a `tenantId` or a caller-managed `transaction`.
     * The client can never set these fields through the request body.
     */
    context?: (
        request: FastifyRequest,
        base: NqpExecutionContext
    ) => NqpExecutionContext | Promise<NqpExecutionContext>;
}

export interface NqpFastifyPluginOptions {
    prefix?: string;

    service?: NqpQueryService;

    metadata?: boolean;
    capabilities?: boolean;

    postgreSql?: NqpNamedQuerySource;
    postgreSqlOptions?: NqpQueryServiceOptions;

    pgPrefix?: string;

    /**
     * Expose POST .../insert, .../update and .../delete routes.
     * Off by default so read-only deployments never gain write endpoints.
     */
    mutations?: boolean | NqpFastifyMutationOptions;
}

type MutationAction = "insert" | "update" | "delete";

const MUTATION_ACTIONS: readonly MutationAction[] = ["insert", "update", "delete"];
const DEFAULT_MUTATION_BODY_LIMIT = 1_048_576;
const MUTATION_MEDIA_TYPES = ["application/json", nqpJsonContentType];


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
                    // Malformed client input is a 400, not a server error.
                    done(
                        Object.assign(
                            new Error("Body is not valid JSON"),
                            {
                                statusCode: 400,
                                code: "FST_ERR_CTP_INVALID_JSON_BODY"
                            }
                        )
                    );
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
     * Mutation Routes (opt-in)
     * ======================================================== */

    const mutationOptions: NqpFastifyMutationOptions | undefined =
        opts.mutations === true
            ? {}
            : opts.mutations || undefined;

    const registerMutationRoutes = (
        urlFor: (action: MutationAction) => string,
        execute: (
            action: MutationAction,
            body: Record<string, unknown>,
            request: FastifyRequest,
            ctx: NqpExecutionContext
        ) => Promise<NqpMutationResponse>
    ) => {

        for (const action of MUTATION_ACTIONS) {

            fastify.post(
                urlFor(action),
                {
                    bodyLimit:
                        mutationOptions?.bodyLimit
                        ?? DEFAULT_MUTATION_BODY_LIMIT,

                    // Runs before body parsing so that "simple" cross-site
                    // content types (text/plain, forms) never reach a handler.
                    onRequest: async (request, reply) => {

                        const mediaType = String(
                            request.headers["content-type"] ?? ""
                        ).split(";")[0].trim().toLowerCase();

                        if (!MUTATION_MEDIA_TYPES.includes(mediaType)) {
                            return reply
                                .code(415)
                                .type(nqpJsonContentType)
                                .send({
                                    error: {
                                        code: "request.unsupportedMediaType",
                                        message:
                                            `Mutations require Content-Type ${MUTATION_MEDIA_TYPES.join(" or ")}`
                                    }
                                });
                        }
                    }
                },
                async (request, reply) => {

                    reply
                        .type(nqpJsonContentType)
                        .header("cache-control", "no-store");

                    try {
                        const body = toMutationDocument(
                            request.body,
                            action
                        );

                        const base = context(request);
                        const ctx = mutationOptions?.context
                            ? await mutationOptions.context(request, base)
                            : base;

                        const result = await execute(
                            action,
                            body,
                            request,
                            ctx
                        );

                        // Nothing was created (e.g. conflict "ignore") => 200.
                        reply.code(
                            action === "insert" && result.rowsAffected > 0
                                ? 201
                                : 200
                        );

                        return result;

                    } catch (error) {
                        return handleMutationError(error, reply, request);
                    }
                }
            );
        }
    };


    /* ========================================================
     * Generic NQP Service Routes
     * ======================================================== */

    if (opts.service) {

        const prefix = opts.prefix ?? "/api/nqp";

        if (mutationOptions) {
            registerMutationRoutes(
                (action) => `${prefix}/${action}`,
                (action, body, _request, ctx) =>
                    opts.service![action](body as any, ctx)
            );
        }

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

        if (mutationOptions) {
            registerMutationRoutes(
                (action) => `${prefix}/:sourceName/${action}`,
                (action, body, request, ctx) =>
                    postgreSql[action](
                        (request.params as any).sourceName as string,
                        body as any,
                        ctx
                    )
            );
        }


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


/**
 * Mutation routes never fall through to Fastify's default 500 handler,
 * which echoes the error message of unexpected failures.
 */
function handleMutationError(
    error: unknown,
    reply: FastifyReply,
    request: FastifyRequest
) {

    if (error instanceof NqpProtocolError) {
        return handleError(error, reply);
    }

    request.log.error(error);

    return reply
        .code(500)
        .send({
            error: {
                code: "internal.error",
                message: "Internal server error"
            }
        });
}


/**
 * The route fixes the action. A body may omit it or repeat it, but not
 * contradict the route.
 */
function toMutationDocument(
    body: unknown,
    action: MutationAction
): Record<string, unknown> {

    if (typeof body !== "object" || body === null || Array.isArray(body)) {
        throw new NqpProtocolError(
            "validation.invalidMutation",
            "Request body must be a JSON object",
            400
        );
    }

    const declared = (body as Record<string, unknown>).action;

    if (declared !== undefined && declared !== action) {
        throw new NqpProtocolError(
            "validation.actionMismatch",
            `Body action "${String(declared)}" does not match route action "${action}"`,
            400
        );
    }

    return { ...(body as Record<string, unknown>), action };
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
