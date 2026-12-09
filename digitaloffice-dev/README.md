# DigitalOffice.work — Developer Starter (v0.1.0)

A runnable MVP foundation based on the supplied DigitalOffice product/architecture document.

## Included now
- React + TypeScript + Vite workspace UI
- Spring Boot 3.4 / Java 21 REST API
- PostgreSQL 16 with Flyway-managed schema
- Customer CRUD (`/api/customers`)
- Product and opening-stock CRUD (`/api/products`)
- Dashboard summary (`/api/dashboard`)
- Docker Compose for PostgreSQL, API and NGINX-served frontend
- Health endpoint (`/actuator/health`)

## Not implemented yet
This is a development starter, not the complete 25-page product. Authentication, business tenancy/roles, GST invoices and quotations, stock movement ledger, sales/expenses, HR/payroll, Sheet/Writer/PDF editors, cloud storage, subscriptions, payments, audit logging and production hardening remain future milestones. Do not use it for real financial or GST records until those workflows and compliance rules are implemented and tested.

## Requirements
- Docker Engine + Docker Compose plugin
- 4 GB+ RAM recommended for building all containers

## Run with Docker Compose
```bash
cp .env.example .env
# Edit .env and set a strong local development password
docker compose up --build
```

Open:
- Web app: http://localhost:5173
- API: http://localhost:8080
- Health: http://localhost:8080/actuator/health
- Dashboard API: http://localhost:8080/api/dashboard

Stop:
```bash
docker compose down
```
Keep the database volume when stopping. To delete local development data permanently:
```bash
docker compose down -v
```

## Run frontend locally (optional)
```bash
cd frontend
npm install
npm run dev
```
The Vite app expects the API at `http://localhost:8080/api` by default. Override with `VITE_API_URL` if needed.

## Run backend locally (optional)
Requires Java 21 and Maven. Start PostgreSQL first, then:
```bash
cd backend
mvn spring-boot:run
```
Set `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` if your local database differs from the defaults.

## API quick test
```bash
curl http://localhost:8080/actuator/health
curl http://localhost:8080/api/dashboard

curl -X POST http://localhost:8080/api/customers \\
  -H 'Content-Type: application/json' \\
  -d '{"name":"Acme Stores","email":"accounts@example.com","phone":"9876543210","gstin":"27ABCDE1234F1Z5"}'

curl -X POST http://localhost:8080/api/products \\
  -H 'Content-Type: application/json' \\
  -d '{"name":"USB Keyboard","sku":"KB-001","category":"Accessories","unitPrice":799.00,"stockQuantity":12}'
```

## Suggested next build sequence
1. Business profile + user/business ownership and authorization.
2. GST invoice and quotation domain model, tax calculation tests, PDF export.
3. Transaction-based stock movements (do not only edit stock balances).
4. Sales, expenses, supplier and purchase workflows.
5. Google Identity Services + backend token verification and secure sessions.
6. Sheet/Writer/PDF editor integrations after licence and compatibility review.
7. Subscription/payment webhooks, backups, monitoring, security and staging.

## Important development notes
- CORS currently permits the local Vite origin `http://localhost:5173` only.
- Demo app currently has no login or tenant isolation. Never expose it publicly as-is.
- Replace local credentials, configure secrets, HTTPS, backups, rate limits, authorization, validation and audit trails before production.
