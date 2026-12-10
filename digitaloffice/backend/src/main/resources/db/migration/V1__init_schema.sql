-- DigitalOffice.work - initial schema (PostgreSQL)
-- Conventions: BIGSERIAL ids, created_at/updated_at on mutable tables,
-- business_id on every business-owned row for data isolation.

-- =========================================================
-- Core: users, identities, businesses
-- =========================================================
CREATE TABLE do_users (
    id             BIGSERIAL PRIMARY KEY,
    email          VARCHAR(320),
    display_name   VARCHAR(200),
    avatar_url     VARCHAR(1000),
    status         VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    last_login_at  TIMESTAMPTZ,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE do_auth_identities (
    id                BIGSERIAL PRIMARY KEY,
    user_id           BIGINT       NOT NULL REFERENCES do_users (id) ON DELETE CASCADE,
    provider          VARCHAR(30)  NOT NULL,           -- GOOGLE, DEV, EMAIL ...
    provider_subject  VARCHAR(255) NOT NULL,           -- Google "sub" claim (never email)
    email             VARCHAR(320),
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_identity UNIQUE (provider, provider_subject)
);
CREATE INDEX ix_identity_user ON do_auth_identities (user_id);

CREATE TABLE do_businesses (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(200) NOT NULL,
    legal_name      VARCHAR(200),
    gstin           VARCHAR(15),
    state_code      VARCHAR(2),
    address_line1   VARCHAR(300),
    address_line2   VARCHAR(300),
    city            VARCHAR(100),
    pincode         VARCHAR(10),
    phone           VARCHAR(20),
    email           VARCHAR(320),
    invoice_prefix  VARCHAR(5)   NOT NULL DEFAULT 'INV',
    bank_details    TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE do_business_users (
    id           BIGSERIAL PRIMARY KEY,
    business_id  BIGINT      NOT NULL REFERENCES do_businesses (id) ON DELETE CASCADE,
    user_id      BIGINT      NOT NULL REFERENCES do_users (id) ON DELETE CASCADE,
    role         VARCHAR(20) NOT NULL DEFAULT 'OWNER',  -- OWNER, ADMIN, STAFF
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_business_user UNIQUE (business_id, user_id)
);
CREATE INDEX ix_business_users_user ON do_business_users (user_id);

-- =========================================================
-- Plans, features, subscriptions, payments
-- =========================================================
CREATE TABLE do_plans (
    id              BIGSERIAL PRIMARY KEY,
    code            VARCHAR(40)  NOT NULL UNIQUE,
    name            VARCHAR(100) NOT NULL,
    description     VARCHAR(500),
    price_paise     INTEGER      NOT NULL DEFAULT 0,
    billing_period  VARCHAR(20)  NOT NULL DEFAULT 'YEARLY',
    active          BOOLEAN      NOT NULL DEFAULT TRUE,
    sort_order      INTEGER      NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE do_features (
    id           BIGSERIAL PRIMARY KEY,
    code         VARCHAR(60)  NOT NULL UNIQUE,
    name         VARCHAR(120) NOT NULL,
    description  VARCHAR(500)
);

CREATE TABLE do_plan_features (
    plan_id        BIGINT NOT NULL REFERENCES do_plans (id) ON DELETE CASCADE,
    feature_id     BIGINT NOT NULL REFERENCES do_features (id) ON DELETE CASCADE,
    limit_value    INTEGER,          -- NULL = unlimited
    display_value  VARCHAR(50),      -- e.g. 'Yes', 'Limited', 'Basic'
    PRIMARY KEY (plan_id, feature_id)
);

CREATE TABLE do_subscriptions (
    id           BIGSERIAL PRIMARY KEY,
    user_id      BIGINT REFERENCES do_users (id),
    business_id  BIGINT REFERENCES do_businesses (id),
    plan_id      BIGINT      NOT NULL REFERENCES do_plans (id),
    status       VARCHAR(20) NOT NULL,   -- PENDING, ACTIVE, EXPIRED, CANCELLED
    starts_at    TIMESTAMPTZ,
    ends_at      TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_subscription_owner CHECK (user_id IS NOT NULL OR business_id IS NOT NULL)
);
CREATE INDEX ix_subscriptions_user ON do_subscriptions (user_id);
CREATE INDEX ix_subscriptions_business ON do_subscriptions (business_id);

CREATE TABLE do_payments (
    id                  BIGSERIAL PRIMARY KEY,
    subscription_id     BIGINT REFERENCES do_subscriptions (id),
    user_id             BIGINT      NOT NULL REFERENCES do_users (id),
    gateway             VARCHAR(20) NOT NULL,   -- RAZORPAY, CASHFREE
    gateway_order_id    VARCHAR(100) NOT NULL,
    gateway_payment_id  VARCHAR(100),
    amount_paise        INTEGER     NOT NULL,
    currency            VARCHAR(3)  NOT NULL DEFAULT 'INR',
    status              VARCHAR(20) NOT NULL,   -- CREATED, PAID, FAILED, REFUNDED
    raw_payload         JSONB,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_gateway_order UNIQUE (gateway, gateway_order_id)
);

CREATE TABLE do_subscription_events (
    id               BIGSERIAL PRIMARY KEY,
    subscription_id  BIGINT      NOT NULL REFERENCES do_subscriptions (id),
    event_type       VARCHAR(40) NOT NULL,
    details          JSONB,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =========================================================
-- Cloud documents and templates
-- =========================================================
CREATE TABLE do_documents (
    id               BIGSERIAL PRIMARY KEY,
    owner_user_id    BIGINT       NOT NULL REFERENCES do_users (id),
    business_id      BIGINT REFERENCES do_businesses (id),
    title            VARCHAR(255) NOT NULL,
    doc_type         VARCHAR(20)  NOT NULL,     -- SHEET, WRITER, PDF
    storage_key      VARCHAR(500),
    size_bytes       BIGINT,
    current_version  INTEGER      NOT NULL DEFAULT 1,
    deleted_at       TIMESTAMPTZ,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_documents_owner ON do_documents (owner_user_id);

CREATE TABLE do_document_versions (
    id           BIGSERIAL PRIMARY KEY,
    document_id  BIGINT       NOT NULL REFERENCES do_documents (id) ON DELETE CASCADE,
    version_no   INTEGER      NOT NULL,
    storage_key  VARCHAR(500) NOT NULL,
    size_bytes   BIGINT,
    created_by   BIGINT REFERENCES do_users (id),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_document_version UNIQUE (document_id, version_no)
);

CREATE TABLE do_templates (
    id           BIGSERIAL PRIMARY KEY,
    code         VARCHAR(80)  NOT NULL UNIQUE,
    name         VARCHAR(200) NOT NULL,
    category     VARCHAR(80),
    doc_type     VARCHAR(20)  NOT NULL,
    storage_key  VARCHAR(500),
    is_premium   BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- =========================================================
-- Audit log and document numbering
-- =========================================================
CREATE TABLE do_audit_logs (
    id           BIGSERIAL PRIMARY KEY,
    business_id  BIGINT,
    user_id      BIGINT,
    entity_type  VARCHAR(60) NOT NULL,
    entity_id    BIGINT,
    action       VARCHAR(40) NOT NULL,
    details      JSONB,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_audit_business ON do_audit_logs (business_id, created_at);

CREATE TABLE do_document_counters (
    business_id  BIGINT      NOT NULL REFERENCES do_businesses (id) ON DELETE CASCADE,
    doc_type     VARCHAR(30) NOT NULL,   -- INVOICE, CREDIT_NOTE, QUOTATION
    fiscal_year  VARCHAR(9)  NOT NULL,   -- e.g. 26-27
    last_number  INTEGER     NOT NULL,
    PRIMARY KEY (business_id, doc_type, fiscal_year)
);

-- =========================================================
-- GST, customers, invoices, quotations
-- =========================================================
CREATE TABLE do_tax_rates (
    id      BIGSERIAL PRIMARY KEY,
    name    VARCHAR(50)  NOT NULL,
    rate    NUMERIC(5,2) NOT NULL,
    active  BOOLEAN      NOT NULL DEFAULT TRUE
);

CREATE TABLE do_customers (
    id               BIGSERIAL PRIMARY KEY,
    business_id      BIGINT       NOT NULL REFERENCES do_businesses (id),
    name             VARCHAR(200) NOT NULL,
    gstin            VARCHAR(15),
    phone            VARCHAR(20),
    email            VARCHAR(320),
    billing_address  VARCHAR(1000),
    state_code       VARCHAR(2),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_customers_business ON do_customers (business_id, name);

CREATE TABLE do_invoices (
    id                          BIGSERIAL PRIMARY KEY,
    business_id                 BIGINT        NOT NULL REFERENCES do_businesses (id),
    customer_id                 BIGINT REFERENCES do_customers (id),
    invoice_number              VARCHAR(16)   NOT NULL,
    invoice_type                VARCHAR(20)   NOT NULL DEFAULT 'TAX_INVOICE', -- TAX_INVOICE, CREDIT_NOTE
    original_invoice_id         BIGINT REFERENCES do_invoices (id),
    invoice_date                DATE          NOT NULL,
    due_date                    DATE,
    place_of_supply_state_code  VARCHAR(2)    NOT NULL,
    supply_type                 VARCHAR(10)   NOT NULL,   -- INTRA, INTER
    customer_name               VARCHAR(200)  NOT NULL,
    customer_gstin              VARCHAR(15),
    customer_address            VARCHAR(1000),
    subtotal                    NUMERIC(14,2) NOT NULL DEFAULT 0,
    discount_total              NUMERIC(14,2) NOT NULL DEFAULT 0,
    taxable_total               NUMERIC(14,2) NOT NULL DEFAULT 0,
    cgst_total                  NUMERIC(14,2) NOT NULL DEFAULT 0,
    sgst_total                  NUMERIC(14,2) NOT NULL DEFAULT 0,
    igst_total                  NUMERIC(14,2) NOT NULL DEFAULT 0,
    round_off                   NUMERIC(6,2)  NOT NULL DEFAULT 0,
    grand_total                 NUMERIC(14,2) NOT NULL DEFAULT 0,
    amount_paid                 NUMERIC(14,2) NOT NULL DEFAULT 0,
    payment_status              VARCHAR(20)   NOT NULL DEFAULT 'UNPAID', -- UNPAID, PARTIAL, PAID
    status                      VARCHAR(20)   NOT NULL DEFAULT 'ISSUED', -- ISSUED, CANCELLED
    notes                       VARCHAR(2000),
    created_by                  BIGINT REFERENCES do_users (id),
    created_at                  TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at                  TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT uq_invoice_number UNIQUE (business_id, invoice_number)
);
CREATE INDEX ix_invoices_business_date ON do_invoices (business_id, invoice_date DESC);

CREATE TABLE do_invoice_items (
    id             BIGSERIAL PRIMARY KEY,
    invoice_id     BIGINT        NOT NULL REFERENCES do_invoices (id) ON DELETE CASCADE,
    product_id     BIGINT,
    line_no        INTEGER       NOT NULL,
    description    VARCHAR(500)  NOT NULL,
    hsn_sac        VARCHAR(10),
    quantity       NUMERIC(14,3) NOT NULL,
    unit           VARCHAR(20),
    unit_price     NUMERIC(14,2) NOT NULL,
    discount       NUMERIC(14,2) NOT NULL DEFAULT 0,
    taxable_value  NUMERIC(14,2) NOT NULL,
    tax_rate       NUMERIC(5,2)  NOT NULL,
    cgst_amount    NUMERIC(14,2) NOT NULL DEFAULT 0,
    sgst_amount    NUMERIC(14,2) NOT NULL DEFAULT 0,
    igst_amount    NUMERIC(14,2) NOT NULL DEFAULT 0,
    line_total     NUMERIC(14,2) NOT NULL
);
CREATE INDEX ix_invoice_items_invoice ON do_invoice_items (invoice_id);

CREATE TABLE do_invoice_payments (
    id          BIGSERIAL PRIMARY KEY,
    invoice_id  BIGINT        NOT NULL REFERENCES do_invoices (id),
    amount      NUMERIC(14,2) NOT NULL,
    paid_on     DATE          NOT NULL,
    mode        VARCHAR(20)   NOT NULL,  -- CASH, UPI, CARD, BANK, CHEQUE, OTHER
    reference   VARCHAR(100),
    created_by  BIGINT REFERENCES do_users (id),
    created_at  TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE TABLE do_quotations (
    id                          BIGSERIAL PRIMARY KEY,
    business_id                 BIGINT        NOT NULL REFERENCES do_businesses (id),
    customer_id                 BIGINT REFERENCES do_customers (id),
    quotation_number            VARCHAR(20)   NOT NULL,
    quotation_date              DATE          NOT NULL,
    valid_until                 DATE,
    place_of_supply_state_code  VARCHAR(2)    NOT NULL,
    customer_name               VARCHAR(200)  NOT NULL,
    taxable_total               NUMERIC(14,2) NOT NULL DEFAULT 0,
    tax_total                   NUMERIC(14,2) NOT NULL DEFAULT 0,
    grand_total                 NUMERIC(14,2) NOT NULL DEFAULT 0,
    status                      VARCHAR(20)   NOT NULL DEFAULT 'DRAFT', -- DRAFT, SENT, ACCEPTED, REJECTED, CONVERTED
    converted_invoice_id        BIGINT REFERENCES do_invoices (id),
    notes                       VARCHAR(2000),
    created_at                  TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at                  TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT uq_quotation_number UNIQUE (business_id, quotation_number)
);

CREATE TABLE do_quotation_items (
    id             BIGSERIAL PRIMARY KEY,
    quotation_id   BIGINT        NOT NULL REFERENCES do_quotations (id) ON DELETE CASCADE,
    product_id     BIGINT,
    line_no        INTEGER       NOT NULL,
    description    VARCHAR(500)  NOT NULL,
    hsn_sac        VARCHAR(10),
    quantity       NUMERIC(14,3) NOT NULL,
    unit_price     NUMERIC(14,2) NOT NULL,
    discount       NUMERIC(14,2) NOT NULL DEFAULT 0,
    tax_rate       NUMERIC(5,2)  NOT NULL,
    line_total     NUMERIC(14,2) NOT NULL
);

-- =========================================================
-- Inventory
-- =========================================================
CREATE TABLE do_product_categories (
    id           BIGSERIAL PRIMARY KEY,
    business_id  BIGINT       NOT NULL REFERENCES do_businesses (id),
    name         VARCHAR(100) NOT NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_product_category UNIQUE (business_id, name)
);

CREATE TABLE do_products (
    id                   BIGSERIAL PRIMARY KEY,
    business_id          BIGINT        NOT NULL REFERENCES do_businesses (id),
    category_id          BIGINT REFERENCES do_product_categories (id),
    name                 VARCHAR(200)  NOT NULL,
    sku                  VARCHAR(60),
    barcode              VARCHAR(60),
    hsn_sac              VARCHAR(10),
    unit                 VARCHAR(20)   NOT NULL DEFAULT 'NOS',
    sale_price           NUMERIC(14,2) NOT NULL DEFAULT 0,
    purchase_price       NUMERIC(14,2) NOT NULL DEFAULT 0,
    tax_rate             NUMERIC(5,2)  NOT NULL DEFAULT 18,
    low_stock_threshold  NUMERIC(14,3) NOT NULL DEFAULT 0,
    is_service           BOOLEAN       NOT NULL DEFAULT FALSE,
    active               BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX ix_products_business ON do_products (business_id, name);
CREATE UNIQUE INDEX uq_products_sku ON do_products (business_id, sku) WHERE sku IS NOT NULL;

CREATE TABLE do_warehouses (
    id           BIGSERIAL PRIMARY KEY,
    business_id  BIGINT       NOT NULL REFERENCES do_businesses (id),
    name         VARCHAR(100) NOT NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Stock is transaction-based: balance = SUM(quantity). Rows are never updated or deleted;
-- corrections are made with ADJUSTMENT rows.
CREATE TABLE do_stock_movements (
    id              BIGSERIAL PRIMARY KEY,
    business_id     BIGINT        NOT NULL REFERENCES do_businesses (id),
    product_id      BIGINT        NOT NULL REFERENCES do_products (id),
    warehouse_id    BIGINT REFERENCES do_warehouses (id),
    movement_type   VARCHAR(20)   NOT NULL,   -- OPENING, IN, OUT, ADJUSTMENT
    quantity        NUMERIC(14,3) NOT NULL,   -- signed: + inward, - outward
    reference_type  VARCHAR(30),              -- INVOICE, PURCHASE, MANUAL ...
    reference_id    BIGINT,
    note            VARCHAR(500),
    movement_date   DATE          NOT NULL,
    created_by      BIGINT REFERENCES do_users (id),
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX ix_stock_movements_product ON do_stock_movements (business_id, product_id, movement_date);

-- Optional materialised balance cache (not used yet; balances are computed from movements).
CREATE TABLE do_stock_balances (
    business_id   BIGINT        NOT NULL REFERENCES do_businesses (id),
    product_id    BIGINT        NOT NULL REFERENCES do_products (id),
    warehouse_id  BIGINT        NOT NULL DEFAULT 0,
    quantity      NUMERIC(14,3) NOT NULL DEFAULT 0,
    updated_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    PRIMARY KEY (business_id, product_id, warehouse_id)
);

-- =========================================================
-- Finance: sales, expenses, suppliers, purchases
-- =========================================================
CREATE TABLE do_sales (
    id            BIGSERIAL PRIMARY KEY,
    business_id   BIGINT        NOT NULL REFERENCES do_businesses (id),
    sale_date     DATE          NOT NULL,
    amount        NUMERIC(14,2) NOT NULL,
    payment_mode  VARCHAR(20)   NOT NULL,   -- CASH, UPI, CARD, BANK, OTHER
    description   VARCHAR(500),
    invoice_id    BIGINT REFERENCES do_invoices (id),
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX ix_sales_business_date ON do_sales (business_id, sale_date);

CREATE TABLE do_expense_categories (
    id           BIGSERIAL PRIMARY KEY,
    business_id  BIGINT       NOT NULL REFERENCES do_businesses (id),
    name         VARCHAR(100) NOT NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_expense_category UNIQUE (business_id, name)
);

CREATE TABLE do_expenses (
    id            BIGSERIAL PRIMARY KEY,
    business_id   BIGINT        NOT NULL REFERENCES do_businesses (id),
    expense_date  DATE          NOT NULL,
    amount        NUMERIC(14,2) NOT NULL,
    payment_mode  VARCHAR(20)   NOT NULL,
    category      VARCHAR(100)  NOT NULL,
    description   VARCHAR(500),
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX ix_expenses_business_date ON do_expenses (business_id, expense_date);

CREATE TABLE do_suppliers (
    id           BIGSERIAL PRIMARY KEY,
    business_id  BIGINT       NOT NULL REFERENCES do_businesses (id),
    name         VARCHAR(200) NOT NULL,
    gstin        VARCHAR(15),
    phone        VARCHAR(20),
    email        VARCHAR(320),
    address      VARCHAR(1000),
    state_code   VARCHAR(2),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE do_purchases (
    id                       BIGSERIAL PRIMARY KEY,
    business_id              BIGINT        NOT NULL REFERENCES do_businesses (id),
    supplier_id              BIGINT        NOT NULL REFERENCES do_suppliers (id),
    supplier_invoice_number  VARCHAR(50),
    purchase_date            DATE          NOT NULL,
    taxable_total            NUMERIC(14,2) NOT NULL DEFAULT 0,
    tax_total                NUMERIC(14,2) NOT NULL DEFAULT 0,
    grand_total              NUMERIC(14,2) NOT NULL DEFAULT 0,
    amount_paid              NUMERIC(14,2) NOT NULL DEFAULT 0,
    notes                    VARCHAR(2000),
    created_at               TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at               TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE TABLE do_purchase_items (
    id           BIGSERIAL PRIMARY KEY,
    purchase_id  BIGINT        NOT NULL REFERENCES do_purchases (id) ON DELETE CASCADE,
    product_id   BIGINT REFERENCES do_products (id),
    description  VARCHAR(500)  NOT NULL,
    quantity     NUMERIC(14,3) NOT NULL,
    unit_price   NUMERIC(14,2) NOT NULL,
    tax_rate     NUMERIC(5,2)  NOT NULL DEFAULT 0,
    line_total   NUMERIC(14,2) NOT NULL
);

CREATE TABLE do_supplier_payments (
    id           BIGSERIAL PRIMARY KEY,
    business_id  BIGINT        NOT NULL REFERENCES do_businesses (id),
    supplier_id  BIGINT        NOT NULL REFERENCES do_suppliers (id),
    purchase_id  BIGINT REFERENCES do_purchases (id),
    amount       NUMERIC(14,2) NOT NULL,
    paid_on      DATE          NOT NULL,
    mode         VARCHAR(20)   NOT NULL,
    reference    VARCHAR(100),
    created_at   TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- =========================================================
-- HR: employees, attendance, salary
-- =========================================================
CREATE TABLE do_employees (
    id              BIGSERIAL PRIMARY KEY,
    business_id     BIGINT        NOT NULL REFERENCES do_businesses (id),
    name            VARCHAR(200)  NOT NULL,
    phone           VARCHAR(20),
    designation     VARCHAR(100),
    joining_date    DATE,
    monthly_salary  NUMERIC(14,2) NOT NULL DEFAULT 0,
    active          BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE TABLE do_attendance (
    id               BIGSERIAL PRIMARY KEY,
    business_id      BIGINT      NOT NULL REFERENCES do_businesses (id),
    employee_id      BIGINT      NOT NULL REFERENCES do_employees (id),
    attendance_date  DATE        NOT NULL,
    status           VARCHAR(10) NOT NULL,   -- PRESENT, ABSENT, LEAVE, HALF_DAY
    note             VARCHAR(200),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_attendance UNIQUE (employee_id, attendance_date)
);

CREATE TABLE do_leave_records (
    id           BIGSERIAL PRIMARY KEY,
    business_id  BIGINT      NOT NULL REFERENCES do_businesses (id),
    employee_id  BIGINT      NOT NULL REFERENCES do_employees (id),
    from_date    DATE        NOT NULL,
    to_date      DATE        NOT NULL,
    leave_type   VARCHAR(20) NOT NULL,
    reason       VARCHAR(500),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE do_salary_records (
    id            BIGSERIAL PRIMARY KEY,
    business_id   BIGINT        NOT NULL REFERENCES do_businesses (id),
    employee_id   BIGINT        NOT NULL REFERENCES do_employees (id),
    salary_month  VARCHAR(7)    NOT NULL,   -- YYYY-MM
    gross_amount  NUMERIC(14,2) NOT NULL,
    advances      NUMERIC(14,2) NOT NULL DEFAULT 0,
    deductions    NUMERIC(14,2) NOT NULL DEFAULT 0,
    net_amount    NUMERIC(14,2) NOT NULL,
    status        VARCHAR(20)   NOT NULL DEFAULT 'UNPAID',
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT uq_salary_month UNIQUE (employee_id, salary_month)
);

CREATE TABLE do_salary_payments (
    id                BIGSERIAL PRIMARY KEY,
    business_id       BIGINT        NOT NULL REFERENCES do_businesses (id),
    salary_record_id  BIGINT        NOT NULL REFERENCES do_salary_records (id),
    amount            NUMERIC(14,2) NOT NULL,
    paid_on           DATE          NOT NULL,
    mode              VARCHAR(20)   NOT NULL,
    reference         VARCHAR(100),
    created_at        TIMESTAMPTZ   NOT NULL DEFAULT now()
);
