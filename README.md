# Multi-Company Job Portal

Full-stack multi-tenant recruitment marketplace built from the **Multi-Company Job Portal — Complete Developer Execution Specification (MongoDB Edition)**.

## Architecture & Workspace Layout

- `packages/shared` — Shared TypeScript enums, error codes, response envelopes, explicit state-transition matrices, RBAC permissions, validation constants, and DTO interfaces.
- `apps/api` — Node.js + NestJS REST API (`/api/v1`) with Mongoose (36 collections & indexes), Redis/BullMQ background workers, private S3-compatible storage adapter, transactional outbox messaging, Razorpay-compatible webhook/checkout adapter, and Swagger docs (`/api/docs`).
- `apps/web` — Next.js App Router + TypeScript strict mode + Tailwind CSS frontend with separated `(public)`, `(auth)`, `(candidate)`, `(employer)`, and `(admin)` route groups.
- `docker-compose.yml` — Local MongoDB 7 replica set (`rs0` for multi-document transactions), Redis 7, MinIO (private S3-compatible storage), and Mailpit (SMTP test inbox).

## Local Setup

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Start infrastructure services:
   ```bash
   docker compose up -d
   ```
3. Install dependencies and build `@job-portal/shared`:
   ```bash
   npm install
   npm run build:shared
   ```
4. Sync MongoDB indexes and seed editable starter data (taxonomy, illustrative plan placeholders, owner-decision settings, and admin user):
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
5. Start backend and frontend in separate terminals:
   ```bash
   npm run dev:api
   npm run dev:web
   ```

See [DELIVERY_REPORT.md](./DELIVERY_REPORT.md) for the complete module inventory, route map, data model, API catalogue, authorization matrix, state-transition maps, owner decisions, and known limitations.
