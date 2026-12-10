-- V3: columns needed to make Quotations, Purchases/Suppliers and HR (attendance, salary) fully functional.
-- Additive only: no existing column is dropped or changed.

-- ---------- Quotations: full GST breakdown like invoices ----------
ALTER TABLE do_quotations
    ADD COLUMN customer_gstin   VARCHAR(15),
    ADD COLUMN customer_address VARCHAR(1000),
    ADD COLUMN supply_type      VARCHAR(10)   NOT NULL DEFAULT 'INTRA',
    ADD COLUMN subtotal         NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN discount_total   NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN cgst_total       NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN sgst_total       NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN igst_total       NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN round_off        NUMERIC(6,2)  NOT NULL DEFAULT 0,
    ADD COLUMN created_by       BIGINT REFERENCES do_users (id);

ALTER TABLE do_quotation_items
    ADD COLUMN unit          VARCHAR(20),
    ADD COLUMN taxable_value NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN cgst_amount   NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN sgst_amount   NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN igst_amount   NUMERIC(14,2) NOT NULL DEFAULT 0;

CREATE INDEX ix_quotations_business_date ON do_quotations (business_id, quotation_date DESC);
CREATE INDEX ix_quotation_items_quotation ON do_quotation_items (quotation_id);

-- ---------- Purchases: input-tax split, status, payment status ----------
ALTER TABLE do_purchases
    ADD COLUMN cgst_total     NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN sgst_total     NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN igst_total     NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN payment_status VARCHAR(20)   NOT NULL DEFAULT 'UNPAID',
    ADD COLUMN status         VARCHAR(20)   NOT NULL DEFAULT 'RECORDED',  -- RECORDED, CANCELLED
    ADD COLUMN created_by     BIGINT REFERENCES do_users (id);

ALTER TABLE do_purchase_items
    ADD COLUMN hsn_sac       VARCHAR(10),
    ADD COLUMN unit          VARCHAR(20),
    ADD COLUMN taxable_value NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN tax_amount    NUMERIC(14,2) NOT NULL DEFAULT 0;

CREATE INDEX ix_suppliers_business ON do_suppliers (business_id, name);
CREATE INDEX ix_purchases_business_date ON do_purchases (business_id, purchase_date DESC);
CREATE INDEX ix_purchase_items_purchase ON do_purchase_items (purchase_id);
CREATE INDEX ix_supplier_payments_supplier ON do_supplier_payments (business_id, supplier_id);

-- ---------- HR ----------
ALTER TABLE do_employees
    ADD COLUMN employee_code VARCHAR(30),
    ADD COLUMN email         VARCHAR(320);
CREATE INDEX ix_employees_business ON do_employees (business_id, name);
CREATE UNIQUE INDEX uq_employee_code ON do_employees (business_id, employee_code) WHERE employee_code IS NOT NULL;

CREATE INDEX ix_attendance_business_date ON do_attendance (business_id, attendance_date);

ALTER TABLE do_salary_records
    ADD COLUMN base_salary   NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN days_in_month INTEGER       NOT NULL DEFAULT 30,
    ADD COLUMN absent_days   NUMERIC(5,1)  NOT NULL DEFAULT 0,
    ADD COLUMN payable_days  NUMERIC(5,1)  NOT NULL DEFAULT 0,
    ADD COLUMN amount_paid   NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN notes         VARCHAR(500);
CREATE INDEX ix_salary_business_month ON do_salary_records (business_id, salary_month);
CREATE INDEX ix_salary_payments_record ON do_salary_payments (salary_record_id);

-- ---------- Inventory ----------
CREATE INDEX ix_products_category ON do_products (business_id, category_id);
