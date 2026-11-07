> **Node.js edition:** The active implementation for this repository is the framework-agnostic TypeScript/Node.js version. EF Core references in historical phase notes describe the original .NET implementation; the Node database adapter is Prisma/PostgreSQL.

# Phase 6 — .NET SDK

Phase 6 introduces the official .NET client SDK for Nexus Query Protocol.

## Architecture

```text
.NET application
      |
      +--> Nexus.Query.Core
      |      +--> NqpQuery / NqpExpression
      |
      +--> Nexus.Query.Protocol
      |      +--> NQP JSON serialization
      |
      +--> Nexus.Query.Client
             +--> HttpClient
             +--> application/nqp+json
             +--> NQP error mapping
             +--> metadata / capabilities
```

The client package does not depend on ASP.NET Core. It can be used by console applications,
workers, background services, Blazor and other .NET hosts.

## DI integration

`AddNexusQueryClient` uses `IHttpClientFactory` and registers `NqpClient` as a typed client.
Default headers are copied to every request. Authentication is intentionally delegated to
normal `HttpClient` handlers.

## Error boundary

```text
HTTP response
     |
     +-- 2xx --> deserialize NqpResponse<T>
     |
     +-- non-2xx
            |
            +-- valid NQP error --> NqpHttpException + NqpError
            |
            +-- non-NQP response --> NqpHttpException + HTTP status
```

## Design principle

The SDK is a transport client, not a second query engine. Query semantics continue to live
in the NQP protocol and shared core model.

## Verification

From the repository root:

```bash
dotnet restore
dotnet build
dotnet test
```
