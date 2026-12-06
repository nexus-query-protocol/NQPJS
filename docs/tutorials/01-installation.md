# 01 — Installation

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

Use the pnpm version specified in the root `package.json`:

```bash
pnpm install --frozen-lockfile
pnpm run build
```

The repository is a pnpm workspace. The build runs packages in dependency order.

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
