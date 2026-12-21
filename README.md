# GeMVerify AI — Integrated Bid Compliance Verification Platform

Enterprise full-stack AI-Powered Bid Compliance Verification Platform for Government e-Marketplace (GeM) procurement.

## Architecture & Tech Stack
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Framer Motion, Recharts, TanStack Table, React Hook Form, React Router, Lucide Icons.
- **Backend**: Node.js, Express, TypeScript, JWT Authentication, RBAC (`SUPER_ADMIN`, `PROCUREMENT_OFFICER`, `EVALUATION_OFFICER`, `VENDOR`), Multer secure upload, PDFKit reports.
- **Database**: PostgreSQL + Prisma ORM (17 relational tables; includes automatic local Embedded PostgreSQL fallback on port `5433` when `USE_EMBEDDED_POSTGRES=true`, or connects to any external `DATABASE_URL`).
- **Document & AI Pipeline**: `pdf-parse`, `mammoth` (DOCX), `tesseract.js` (OCR), structured Zod-validated Gemini / OpenAI LLM integration, plus transparent `FALLBACK_MODE` when no API key is configured.

## Quick Start

1. **Install dependencies**:
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```

2. **Configure environment (`server/.env`)**:
   - Set `GEMINI_API_KEY` or `OPENAI_API_KEY` to enable live LLM document & compliance reasoning (otherwise the platform runs in clearly labelled `FALLBACK_MODE`).
   - Update `DATABASE_URL` and `USE_EMBEDDED_POSTGRES=false` if connecting to an external PostgreSQL server.

3. **Push Prisma schema & seed database**:
   ```bash
   npm --prefix server run db:generate
   Set-Location server; npx tsx src/db/setup.ts; npx tsx src/db/seed.ts
   ```

4. **Start full-stack development servers**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:4000`

## Demo Accounts (Password: `Password@123`)
- **Super Admin**: `admin@gemverify.gov.in`
- **Procurement Officer**: `procurement@gemverify.gov.in`
- **Evaluation Officer**: `evaluator@gemverify.gov.in`
- **Vendor**: `vendor@bharattech.in`

## Automated End-to-End Verification
```bash
npm test
# Security, RBAC, PDF parser, duplicate-hash risk & CSV report tests:
npm --prefix server exec tsx src/tests/securityAndRisk.test.ts
```

## Documentation & Deployment
- **REST API Reference**: [docs/API.md](docs/API.md)
- **Production & Docker Deployment**: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) (`docker compose up -d --build`)
