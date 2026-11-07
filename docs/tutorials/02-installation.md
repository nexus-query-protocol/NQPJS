# 02 — Installation

## Requirements

- Node.js 20+
- TypeScript 5.6+
- PostgreSQL when using the Prisma adapter
- Prisma 5+ when using `@nexus-query/prisma`
- Fastify 4+ when using `@nexus-query/fastify`

## Install packages

```bash
npm install @nexus-query/core @nexus-query/node
```

For PostgreSQL through Prisma:

```bash
npm install @nexus-query/prisma @prisma/client
npm install -D prisma
```

For Fastify:

```bash
npm install @nexus-query/fastify fastify fastify-plugin
```

CLI:

```bash
npm install -D @nexus-query/cli
```

## Source checkout

```bash
npm install
npm run build
```

The repository is an npm workspace. Build order is handled by the workspace package scripts.

## TypeScript configuration

Use ES2022+ and NodeNext/ESM:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true
  }
}
```
