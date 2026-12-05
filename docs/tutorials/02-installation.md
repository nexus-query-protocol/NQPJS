# 02 — Installation

## Requirements

- Node.js 20+
- TypeScript 5.6+
- PostgreSQL when using the Prisma adapter
- Prisma 5+ when using `@nqp/prisma`
- Fastify 4+ when using `@nqp/fastify`

## Install packages

```bash
npm install @nqp/core @nqp/node
```

For PostgreSQL through Prisma:

```bash
npm install @nqp/prisma @prisma/client
npm install -D prisma
```

For Fastify:

```bash
npm install @nqp/fastify fastify fastify-plugin
```

CLI:

```bash
npm install -D @nqp/cli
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
