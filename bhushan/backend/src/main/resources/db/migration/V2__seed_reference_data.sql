-- Plans (illustrative pricing from the solution document; validate before launch)
INSERT INTO do_plans (code, name, description, price_paise, billing_period, sort_order) VALUES
 ('FREE',          'Free',          'Office editors with local downloads',          0,     'YEARLY', 1),
 ('STARTER',       'Starter',       'Personal cloud workspace and templates',       9900,  'YEARLY', 2),
 ('BUSINESS',      'Business',      'GST invoices, inventory, sales and expenses',  49900, 'YEARLY', 3),
 ('BUSINESS_PLUS', 'Business Plus', 'Multiple users and advanced reports',          99900, 'YEARLY', 4);

INSERT INTO do_features (code, name) VALUES
 ('SHEET',              'Sheet'),
 ('WRITER',             'Writer'),
 ('PDF_BASIC',          'Basic PDF'),
 ('LOCAL_DOWNLOAD',     'Local downloads'),
 ('CLOUD_WORKSPACE',    'Personal cloud workspace'),
 ('BUSINESS_TEMPLATES', 'Business templates'),
 ('GST_INVOICE',        'GST invoices'),
 ('INVENTORY',          'Inventory'),
 ('SALES_EXPENSES',     'Sales and expenses'),
 ('MULTI_USER',         'Multiple users'),
 ('ADVANCED_REPORTS',   'Advanced reports');

-- Helper: plan/feature matrix. limit_value NULL = unlimited.
INSERT INTO do_plan_features (plan_id, feature_id, limit_value, display_value)
SELECT p.id, f.id, v.limit_value, v.display_value
FROM (VALUES
  ('FREE','SHEET',NULL,'Yes'), ('FREE','WRITER',NULL,'Yes'), ('FREE','PDF_BASIC',NULL,'Yes'),
  ('FREE','LOCAL_DOWNLOAD',NULL,'Yes'), ('FREE','BUSINESS_TEMPLATES',5,'Limited'), ('FREE','GST_INVOICE',20,'Basic/limited'),

  ('STARTER','SHEET',NULL,'Yes'), ('STARTER','WRITER',NULL,'Yes'), ('STARTER','PDF_BASIC',NULL,'Yes'),
  ('STARTER','LOCAL_DOWNLOAD',NULL,'Yes'), ('STARTER','CLOUD_WORKSPACE',NULL,'Yes'),
  ('STARTER','BUSINESS_TEMPLATES',NULL,'Yes'), ('STARTER','GST_INVOICE',50,'Optional'),

  ('BUSINESS','SHEET',NULL,'Yes'), ('BUSINESS','WRITER',NULL,'Yes'), ('BUSINESS','PDF_BASIC',NULL,'Yes'),
  ('BUSINESS','LOCAL_DOWNLOAD',NULL,'Yes'), ('BUSINESS','CLOUD_WORKSPACE',NULL,'Yes'),
  ('BUSINESS','BUSINESS_TEMPLATES',NULL,'Yes'), ('BUSINESS','GST_INVOICE',NULL,'Yes'),
  ('BUSINESS','INVENTORY',NULL,'Yes'), ('BUSINESS','SALES_EXPENSES',NULL,'Yes'),
  ('BUSINESS','MULTI_USER',3,'Limited'), ('BUSINESS','ADVANCED_REPORTS',NULL,'Limited'),

  ('BUSINESS_PLUS','SHEET',NULL,'Yes'), ('BUSINESS_PLUS','WRITER',NULL,'Yes'), ('BUSINESS_PLUS','PDF_BASIC',NULL,'Yes'),
  ('BUSINESS_PLUS','LOCAL_DOWNLOAD',NULL,'Yes'), ('BUSINESS_PLUS','CLOUD_WORKSPACE',NULL,'Yes'),
  ('BUSINESS_PLUS','BUSINESS_TEMPLATES',NULL,'Yes'), ('BUSINESS_PLUS','GST_INVOICE',NULL,'Yes'),
  ('BUSINESS_PLUS','INVENTORY',NULL,'Yes'), ('BUSINESS_PLUS','SALES_EXPENSES',NULL,'Yes'),
  ('BUSINESS_PLUS','MULTI_USER',NULL,'Yes'), ('BUSINESS_PLUS','ADVANCED_REPORTS',NULL,'Yes')
) AS v(plan_code, feature_code, limit_value, display_value)
JOIN do_plans p ON p.code = v.plan_code
JOIN do_features f ON f.code = v.feature_code;

-- GST rate slabs. VERIFY against the current GST notifications with your CA before go-live.
INSERT INTO do_tax_rates (name, rate) VALUES
 ('GST 0%', 0), ('GST 0.25%', 0.25), ('GST 3%', 3), ('GST 5%', 5),
 ('GST 12%', 12), ('GST 18%', 18), ('GST 28%', 28), ('GST 40%', 40);
