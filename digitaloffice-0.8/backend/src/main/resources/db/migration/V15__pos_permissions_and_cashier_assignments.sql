-- POS permissions and counter cashier assignments.
-- Grants are business-scoped. OWNER remains the ultimate authority.
CREATE TABLE IF NOT EXISTS do_business_user_permissions (
    id BIGSERIAL PRIMARY KEY,
    business_id BIGINT NOT NULL REFERENCES do_businesses(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES do_users(id) ON DELETE CASCADE,
    permission_code VARCHAR(80) NOT NULL,
    granted_by BIGINT NOT NULL REFERENCES do_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_business_user_permission UNIQUE (business_id, user_id, permission_code)
);
CREATE INDEX IF NOT EXISTS ix_business_user_permissions_lookup
    ON do_business_user_permissions (business_id, user_id);

CREATE TABLE IF NOT EXISTS do_pos_counter_cashiers (
    id BIGSERIAL PRIMARY KEY,
    business_id BIGINT NOT NULL REFERENCES do_businesses(id) ON DELETE CASCADE,
    terminal_id BIGINT NOT NULL REFERENCES do_pos_terminals(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES do_users(id) ON DELETE CASCADE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    assigned_by BIGINT NOT NULL REFERENCES do_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_pos_counter_cashier UNIQUE (business_id, terminal_id, user_id)
);
CREATE INDEX IF NOT EXISTS ix_pos_counter_cashiers_user
    ON do_pos_counter_cashiers (business_id, user_id, active);
CREATE INDEX IF NOT EXISTS ix_pos_counter_cashiers_terminal
    ON do_pos_counter_cashiers (business_id, terminal_id, active);
