CREATE TABLE customers (
 id BIGSERIAL PRIMARY KEY, name VARCHAR(180) NOT NULL, email VARCHAR(255), phone VARCHAR(40), gstin VARCHAR(20), address TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE products (
 id BIGSERIAL PRIMARY KEY, name VARCHAR(180) NOT NULL, sku VARCHAR(80) UNIQUE, unit_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK(unit_price >= 0), stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK(stock_quantity >= 0), category VARCHAR(120), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_products_name ON products(name);
CREATE INDEX idx_customers_name ON customers(name);
