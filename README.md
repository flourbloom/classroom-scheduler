# ClassroomHub — Classroom & Makeup Session Scheduling System

A full-stack academic scheduling platform built with **Vue 3 + TypeScript** (`frontend/`) and **NestJS + Prisma + PostgreSQL** (`api/`).

## Documentation

- Project Proposal & Schema Design: [PROPOSAL.md](PROPOSAL.md)
- Component Architecture: [docs/components.md](docs/components.md)
- API Contract: [docs/api.md](docs/api.md)
- Entity-Relationship Diagram: [docs/erd.md](docs/erd.md)
- Milestones & Reflections: [MILESTONES.md](MILESTONES.md)

---

## Backend Setup (`api/`)

### 1. Configure Environment

```bash
cd api
cp .env.example .env
```

### 2. Start PostgreSQL (Docker)

```bash
cd api
docker compose up -d
```

This starts PostgreSQL 17 on `localhost:5432` and creates both `classroom_hub` and `classroom_hub_test`.

### 3. Install Dependencies, Migrate, and Seed

```bash
cd api
npm install
npx prisma generate
npx prisma migrate deploy   # or: npx prisma migrate dev
npx prisma db seed
```

> **Note:** The initial migration (`prisma/migrations/20261202000000_init/migration.sql`) includes PostgreSQL partial unique indexes (`WHERE "status" = 'CONFIRMED'`) so classroom and student-group double-bookings are prevented at the database level while `MISSED` / `CANCELLED` sessions immediately release their room slots.

### 4. Run the API & Tests

```bash
cd api
npm run start:dev   # http://localhost:3000
npm run lint        # oxlint type-aware check
npm run build       # NestJS TypeScript build
npm test            # Vitest unit tests
npm run test:e2e    # Vitest HTTP end-to-end tests
```

---

## Frontend Setup (`frontend/`)

```bash
cd frontend
npm install
npm run dev         # http://localhost:5173
```

For M1 mock API mode (`json-server`):

```bash
npm run api         # http://localhost:3000 from frontend/db.json
```
