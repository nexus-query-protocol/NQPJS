import fp from "fastify-plugin";
import type { FastifyPluginAsync, FastifyReply } from "fastify";
import type { NqpQuery } from "@nexus-query/core";
import { NqpNamedQueryService, NqpProtocolError, nqpJsonContentType, type NqpNamedQuerySource, type NqpQueryService, type NqpQueryServiceOptions } from "@nexus-query/node";

export interface NqpFastifyPluginOptions {
  prefix?: string;
  service?: NqpQueryService;
  metadata?: boolean;
  capabilities?: boolean;
  postgreSql?: NqpNamedQuerySource;
  postgreSqlOptions?: NqpQueryServiceOptions;
  pgPrefix?: string;
}

export const nqpFastifyPlugin: FastifyPluginAsync<NqpFastifyPluginOptions> = async (fastify, opts) => {
  if (!opts.service && !opts.postgreSql) throw new Error("NQP requires a service or postgreSql source");
  if (!fastify.hasContentTypeParser(nqpJsonContentType)) {
    fastify.addContentTypeParser(nqpJsonContentType, { parseAs: "string" }, (_request, body, done) => {
      try { done(null, JSON.parse(typeof body === "string" ? body : body.toString("utf8"))); }
      catch (error) { done(error as Error); }
    });
  }
  const prefix = opts.prefix ?? "/api/nqp";
  const context = (request: any) => {
    const controller = new AbortController();
    if (request.raw.aborted) controller.abort();
    else request.raw.once("aborted", () => controller.abort());
    return {
      signal: controller.signal,
      requestId: String(request.id),
      principal: request.user,
    };
  };

  if (opts.service) {
    fastify.post(`${prefix}/query`, async (request, reply) => {
      reply.type(nqpJsonContentType);
      try { return await opts.service!.query(request.body as NqpQuery, context(request)); }
      catch (e) { return handleError(e, reply); }
    });

    if (opts.metadata !== false) {
      fastify.get(`${prefix}/$metadata`, async (request, reply) => {
        reply.type(nqpJsonContentType);
        try { return await opts.service!.metadata(context(request)); }
        catch (e) { return handleError(e, reply); }
      });
    }
    if (opts.capabilities !== false) {
      fastify.get(`${prefix}/$capabilities`, async (request, reply) => {
        reply.type(nqpJsonContentType);
        try { return await opts.service!.capabilities(context(request)); }
        catch (e) { return handleError(e, reply); }
      });
    }
  }

  if (opts.postgreSql) {
    const pg = opts.pgPrefix ?? "/api/pg";
    const postgreSql = new NqpNamedQueryService(opts.postgreSql, opts.postgreSqlOptions);
    fastify.post(`${pg}/:sourceName/query`, async (request, reply) => {
      reply.type(nqpJsonContentType);
      try {
        const sourceName = (request.params as any).sourceName as string;
        return await postgreSql.query(sourceName, request.body as NqpQuery, context(request));
      } catch (e) { return handleError(e, reply); }
    });
    if (opts.metadata !== false) {
      fastify.get(`${pg}/:sourceName/metadata`, async (request, reply) => {
        reply.type(nqpJsonContentType);
        try { return await postgreSql.metadata((request.params as any).sourceName, context(request)); }
        catch (e) { return handleError(e, reply); }
      });
    }
    if (opts.capabilities !== false) {
      fastify.get(`${pg}/$capabilities`, async (request, reply) => {
        reply.type(nqpJsonContentType);
        try { return await postgreSql.capabilities(context(request)); }
        catch (e) { return handleError(e, reply); }
      });
    }
  }
};

function handleError(e: unknown, reply: FastifyReply) {
  if (e instanceof NqpProtocolError) return reply.code(e.status).send({ error: { code: e.code, message: e.message, details: e.details } });
  throw e;
}

export default fp(nqpFastifyPlugin, { name: "nqp" });
