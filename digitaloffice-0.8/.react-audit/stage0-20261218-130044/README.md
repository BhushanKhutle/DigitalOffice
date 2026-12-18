# DigitalOffice React Stage 0 Baseline

- Created: 2026-12-18T13:00:44.131660+00:00
- Branch: `master`
- HEAD: `12aa983853e844ecdc9e8b6289f625e0db5f4d04`
- Frontend source files: 86
- Page files: 35
- Component files: 21
- Backup-like files inside src: 0

## Git status
```text
-0.7.1/frontend/src/vite-env.d.ts
 D ../digitaloffice-0.7.1/frontend/tsconfig.json
 D ../digitaloffice-0.7.1/frontend/vite.config.ts
 D ../digitaloffice-0.7.1/scripts/backup.sh
 D ../digitaloffice-0.7.1/scripts/make-selfsigned-cert.sh
 D ../digitaloffice-0.7.1/scripts/reset-password.sh
 D ../digitaloffice-0.7.1/scripts/restore.sh
 D ../digitaloffice-0.7.1/scripts/seed_sample_data.py
 D ../digitaloffice-0.7.1/scripts/smoke_test.py
 D ../digitaloffice-0.7.1/scripts/upgrade.sh
 D ../digitaloffice-0.7/.env.example
 D ../digitaloffice-0.7/.gitignore
 D ../digitaloffice-0.7/README.md
 D ../digitaloffice-0.7/backend/.dockerignore
 D ../digitaloffice-0.7/backend/Dockerfile
 D ../digitaloffice-0.7/backend/pom.xml
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/DigitalOfficeApplication.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/auth/AccountService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/auth/AuthController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/auth/EmailTokenService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/auth/GoogleTokenVerifierService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/auth/MailService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/auth/PasswordPolicy.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/auth/PasswordResetCommand.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/auth/Secrets.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/business/Business.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/business/BusinessAccessService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/business/BusinessController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/business/BusinessRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/business/BusinessUser.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/business/BusinessUserRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/business/TeamAccountService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/business/TeamController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/business/TeamService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/common/ApiException.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/common/AuditService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/common/BaseEntity.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/common/BusinessDates.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/common/GlobalExceptionHandler.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/common/ImportResult.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/common/RequestIdFilter.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/common/Validation.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/config/AppProperties.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/config/ProductionSafetyCheck.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/customer/Customer.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/customer/CustomerController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/customer/CustomerRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/demo/DemoDataSeeder.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/document/DocumentController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/document/DocumentService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/finance/Expense.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/finance/ExpenseCategory.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/finance/ExpenseCategoryRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/finance/ExpenseRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/finance/FinanceController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/finance/Sale.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/finance/SaleRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/hr/Employee.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/hr/EmployeeRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/hr/HrController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/hr/HrDtos.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/hr/HrService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/hr/SalaryRecord.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/hr/SalaryRecordRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/inventory/InventoryController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/inventory/Product.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/inventory/ProductCategory.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/inventory/ProductCategoryRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/inventory/ProductRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/inventory/StockMovement.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/inventory/StockMovementRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/inventory/StockService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/invoice/CreditNoteCalculator.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/invoice/DocumentNumberService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/invoice/GstCalculator.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/invoice/Invoice.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/invoice/InvoiceController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/invoice/InvoiceDtos.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/invoice/InvoiceItem.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/invoice/InvoiceRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/invoice/InvoiceService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/invoice/TaxDocumentSupport.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/plan/PlanController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/purchase/Purchase.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/purchase/PurchaseController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/purchase/PurchaseDtos.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/purchase/PurchaseItem.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/purchase/PurchaseRepositories.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/purchase/PurchaseRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/purchase/PurchaseService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/purchase/Supplier.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/purchase/SupplierRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/quotation/Quotation.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/quotation/QuotationController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/quotation/QuotationDtos.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/quotation/QuotationItem.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/quotation/QuotationRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/quotation/QuotationService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/report/ReportController.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/security/CurrentUser.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/security/JwtAuthFilter.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/security/JwtService.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/security/SecurityConfig.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/user/AuthIdentity.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/user/AuthIdentityRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/user/User.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/user/UserDto.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/user/UserRepository.java
 D ../digitaloffice-0.7/backend/src/main/java/work/digitaloffice/user/UserService.java
 D ../digitaloffice-0.7/backend/src/main/resources/application.yml
 D ../digitaloffice-0.7/backend/src/main/resources/db/migration/V1__init_schema.sql
 D ../digitaloffice-0.7/backend/src/main/resources/db/migration/V2__seed_reference_data.sql
 D ../digitaloffice-0.7/backend/src/main/resources/db/migration/V3__quotations_purchases_hr.sql
 D ../digitaloffice-0.7/backend/src/main/resources/db/migration/V4__team_invites.sql
 D ../digitaloffice-0.7/backend/src/main/resources/db/migration/V5__cloud_documents.sql
 D ../digitaloffice-0.7/backend/src/main/resources/db/migration/V6__discount_percent.sql
 D ../digitaloffice-0.7/backend/src/main/resources/db/migration/V7__document_layout.sql
 D ../digitaloffice-0.7/backend/src/main/resources/db/migration/V8__p0_credit_notes_permissions_stock.sql
 D ../digitaloffice-0.7/backend/src/main/resources/db/migration/V9__password_login.sql
 D ../digitaloffice-0.7/backend/src/test/java/work/digitaloffice/auth/PasswordPolicyTest.java
 D ../digitaloffice-0.7/backend/src/test/java/work/digitaloffice/common/BusinessDatesTest.java
 D ../digitaloffice-0.7/backend/src/test/java/work/digitaloffice/config/ProductionSafetyCheckTest.java
 D ../digitaloffice-0.7/backend/src/test/java/work/digitaloffice/invoice/CreditNoteCalculatorTest.java
 D ../digitaloffice-0.7/backend/src/test/java/work/digitaloffice/invoice/GstCalculatorTest.java
 D ../digitaloffice-0.7/docker-compose.tls.yml
 D ../digitaloffice-0.7/docker-compose.yml
 D ../digitaloffice-0.7/docs/AUDIT_AND_COMPLIANCE_REPORT.md
 D ../digitaloffice-0.7/docs/AUTH_PASSWORD_LOGIN.md
 D ../digitaloffice-0.7/docs/RELEASE_0.3.0.md
 D ../digitaloffice-0.7/docs/RELEASE_0.4.0.md
 D ../digitaloffice-0.7/docs/RELEASE_0.5.0.md
 D ../digitaloffice-0.7/docs/RELEASE_0.6.0-p0.md
 D ../digitaloffice-0.7/docs/TEST_REPORT_auth.md
 D ../digitaloffice-0.7/docs/UI_U1_U2.md
 D ../digitaloffice-0.7/docs/UI_U3.md
 D ../digitaloffice-0.7/docs/UI_U4.md
 D ../digitaloffice-0.7/docs/assessment/BACKEND_AUDIT.md
 D ../digitaloffice-0.7/docs/assessment/DATABASE_AUDIT.md
 D ../digitaloffice-0.7/docs/assessment/DEVOPS_AUDIT.md
 D ../digitaloffice-0.7/docs/assessment/FEATURE_COMPLETION_MATRIX.md
 D ../digitaloffice-0.7/docs/assessment/FRONTEND_AUDIT.md
 D ../digitaloffice-0.7/docs/assessment/PRODUCTION_READINESS.md
 D ../digitaloffice-0.7/docs/assessment/PROJECT_STRUCTURE.md
 D ../digitaloffice-0.7/docs/assessment/SECURITY_AUDIT.md
 D ../digitaloffice-0.7/docs/p0/P0_PLAN.md
 D ../digitaloffice-0.7/frontend/.dockerignore
 D ../digitaloffice-0.7/frontend/.env.example
 D ../digitaloffice-0.7/frontend/Dockerfile
 D ../digitaloffice-0.7/frontend/index.html
 D ../digitaloffice-0.7/frontend/nginx-tls.conf
 D ../digitaloffice-0.7/frontend/nginx.conf
 D ../digitaloffice-0.7/frontend/package.json
 D ../digitaloffice-0.7/frontend/public/_redirects
 D ../digitaloffice-0.7/frontend/src/App.tsx
 D ../digitaloffice-0.7/frontend/src/components/AppLayout.tsx
 D ../digitaloffice-0.7/frontend/src/components/BarcodeScanBar.tsx
 D ../digitaloffice-0.7/frontend/src/components/CreditNoteDialog.tsx
 D ../digitaloffice-0.7/frontend/src/components/Dialog.tsx
 D ../digitaloffice-0.7/frontend/src/components/EditorShell.tsx
 D ../digitaloffice-0.7/frontend/src/components/ErrorBoundary.tsx
 D ../digitaloffice-0.7/frontend/src/components/GoogleButton.tsx
 D ../digitaloffice-0.7/frontend/src/components/ImportDialog.tsx
 D ../digitaloffice-0.7/frontend/src/components/LineItemsEditor.tsx
 D ../digitaloffice-0.7/frontend/src/components/Menu.tsx
 D ../digitaloffice-0.7/frontend/src/components/Pager.tsx
 D ../digitaloffice-0.7/frontend/src/components/PasswordField.tsx
 D ../digitaloffice-0.7/frontend/src/components/PublicLayout.tsx
 D ../digitaloffice-0.7/frontend/src/components/RequireAuth.tsx
 D ../digitaloffice-0.7/frontend/src/components/SaveDialog.tsx
 D ../digitaloffice-0.7/frontend/src/components/TaxDocumentPrint.tsx
 D ../digitaloffice-0.7/frontend/src/components/Toast.tsx
 D ../digitaloffice-0.7/frontend/src/components/VerifyEmailBanner.tsx
 D ../digitaloffice-0.7/frontend/src/components/icons.tsx
 D ../digitaloffice-0.7/frontend/src/components/ui.tsx
 D ../digitaloffice-0.7/frontend/src/editors/pdf/AnnotationLayer.tsx
 D ../digitaloffice-0.7/frontend/src/editors/pdf/PdfCanvas.tsx
 D ../digitaloffice-0.7/frontend/src/editors/pdf/PdfTools.tsx
 D ../digitaloffice-0.7/frontend/src/editors/pdf/pdfOps.ts
 D ../digitaloffice-0.7/frontend/src/editors/sheet/SheetEditor.tsx
 D ../digitaloffice-0.7/frontend/src/editors/sheet/xlsxConvert.ts
 D ../digitaloffice-0.7/frontend/src/editors/writer/WriterEditor.tsx
 D ../digitaloffice-0.7/frontend/src/editors/writer/WriterToolbar.tsx
 D ../digitaloffice-0.7/frontend/src/editors/writer/docxExport.ts
 D ../digitaloffice-0.7/frontend/src/editors/writer/extensions.ts
 D ../digitaloffice-0.7/frontend/src/index.css
 D ../digitaloffice-0.7/frontend/src/lib/api.ts
 D ../digitaloffice-0.7/frontend/src/lib/auth.tsx
 D ../digitaloffice-0.7/frontend/src/lib/business.tsx
 D ../digitaloffice-0.7/frontend/src/lib/docSettings.test.md
 D ../digitaloffice-0.7/frontend/src/lib/docSettings.ts
 D ../digitaloffice-0.7/frontend/src/lib/exporting.ts
 D ../digitaloffice-0.7/frontend/src/lib/fileExport.ts
 D ../digitaloffice-0.7/frontend/src/lib/fileStore.ts
 D ../digitaloffice-0.7/frontend/src/lib/files.ts
 D ../digitaloffice-0.7/frontend/src/lib/format.ts
 D ../digitaloffice-0.7/frontend/src/lib/gst.ts
 D ../digitaloffice-0.7/frontend/src/lib/gstr1.ts
 D ../digitaloffice-0.7/frontend/src/lib/states.ts
 D ../digitaloffice-0.7/frontend/src/lib/types.ts
 D ../digitaloffice-0.7/frontend/src/lib/useMediaQuery.ts
 D ../digitaloffice-0.7/frontend/src/main.tsx
 D ../digitaloffice-0.7/frontend/src/pages/AuthPages.tsx
 D ../digitaloffice-0.7/frontend/src/pages/Home.tsx
 D ../digitaloffice-0.7/frontend/src/pages/Login.tsx
 D ../digitaloffice-0.7/frontend/src/pages/MyFiles.tsx
 D ../digitaloffice-0.7/frontend/src/pages/Pricing.tsx
 D ../digitaloffice-0.7/frontend/src/pages/Register.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Account.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Attendance.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/BusinessProfile.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Customers.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Dashboard.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/DocumentLayoutSettings.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Employees.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Finance.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/InvoiceForm.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/InvoiceView.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Invoices.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Products.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/PurchaseForm.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/PurchaseView.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Purchases.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/QuotationForm.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/QuotationView.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Quotations.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Reminders.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Reports.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Salary.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Subscription.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Suppliers.tsx
 D ../digitaloffice-0.7/frontend/src/pages/app/Team.tsx
 D ../digitaloffice-0.7/frontend/src/vite-env.d.ts
 D ../digitaloffice-0.7/frontend/tsconfig.json
 D ../digitaloffice-0.7/frontend/vite.config.ts
 D ../digitaloffice-0.7/scripts/backup.sh
 D ../digitaloffice-0.7/scripts/make-selfsigned-cert.sh
 D ../digitaloffice-0.7/scripts/reset-password.sh
 D ../digitaloffice-0.7/scripts/restore.sh
 D ../digitaloffice-0.7/scripts/seed_sample_data.py
 D ../digitaloffice-0.7/scripts/smoke_test.py
 D ../digitaloffice-0.7/scripts/upgrade.sh
 D ../digitaloffice/.env.example
 D ../digitaloffice/.gitignore
 D ../digitaloffice/README.md
 D ../digitaloffice/backend/.dockerignore
 D ../digitaloffice/backend/Dockerfile
 D ../digitaloffice/backend/pom.xml
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/DigitalOfficeApplication.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/auth/AuthController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/auth/GoogleTokenVerifierService.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/business/Business.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/business/BusinessAccessService.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/business/BusinessController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/business/BusinessRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/business/BusinessUser.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/business/BusinessUserRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/business/TeamController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/business/TeamService.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/common/ApiException.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/common/AuditService.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/common/BaseEntity.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/common/GlobalExceptionHandler.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/common/Validation.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/config/AppProperties.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/customer/Customer.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/customer/CustomerController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/customer/CustomerRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/demo/DemoDataSeeder.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/document/DocumentController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/document/DocumentService.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/finance/Expense.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/finance/ExpenseCategory.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/finance/ExpenseCategoryRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/finance/ExpenseRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/finance/FinanceController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/finance/Sale.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/finance/SaleRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/hr/Employee.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/hr/EmployeeRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/hr/HrController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/hr/HrDtos.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/hr/HrService.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/hr/SalaryRecord.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/hr/SalaryRecordRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/inventory/InventoryController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/inventory/Product.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/inventory/ProductCategory.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/inventory/ProductCategoryRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/inventory/ProductRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/inventory/StockMovement.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/inventory/StockMovementRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/inventory/StockService.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/invoice/DocumentNumberService.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/invoice/GstCalculator.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/invoice/Invoice.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/invoice/InvoiceController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/invoice/InvoiceDtos.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/invoice/InvoiceItem.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/invoice/InvoiceRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/invoice/InvoiceService.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/invoice/TaxDocumentSupport.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/plan/PlanController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/purchase/Purchase.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/purchase/PurchaseController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/purchase/PurchaseDtos.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/purchase/PurchaseItem.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/purchase/PurchaseRepositories.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/purchase/PurchaseRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/purchase/PurchaseService.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/purchase/Supplier.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/purchase/SupplierRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/quotation/Quotation.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/quotation/QuotationController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/quotation/QuotationDtos.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/quotation/QuotationItem.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/quotation/QuotationRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/quotation/QuotationService.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/report/ReportController.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/security/CurrentUser.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/security/JwtAuthFilter.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/security/JwtService.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/security/SecurityConfig.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/user/AuthIdentity.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/user/AuthIdentityRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/user/User.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/user/UserDto.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/user/UserRepository.java
 D ../digitaloffice/backend/src/main/java/work/digitaloffice/user/UserService.java
 D ../digitaloffice/backend/src/main/resources/application.yml
 D ../digitaloffice/backend/src/main/resources/db/migration/V1__init_schema.sql
 D ../digitaloffice/backend/src/main/resources/db/migration/V2__seed_reference_data.sql
 D ../digitaloffice/backend/src/main/resources/db/migration/V3__quotations_purchases_hr.sql
 D ../digitaloffice/backend/src/main/resources/db/migration/V4__team_invites.sql
 D ../digitaloffice/backend/src/main/resources/db/migration/V5__cloud_documents.sql
 D ../digitaloffice/backend/src/main/resources/db/migration/V6__discount_percent.sql
 D ../digitaloffice/backend/src/main/resources/db/migration/V7__document_layout.sql
 D ../digitaloffice/backend/src/test/java/work/digitaloffice/invoice/GstCalculatorTest.java
 D ../digitaloffice/docker-compose.yml
 D ../digitaloffice/docs/AUDIT_AND_COMPLIANCE_REPORT.md
 D ../digitaloffice/docs/RELEASE_0.3.0.md
 D ../digitaloffice/docs/RELEASE_0.4.0.md
 D ../digitaloffice/docs/TEST_REPORT.md
 D ../digitaloffice/frontend/.dockerignore
 D ../digitaloffice/frontend/.env.example
 D ../digitaloffice/frontend/Dockerfile
 D ../digitaloffice/frontend/index.html
 D ../digitaloffice/frontend/nginx.conf
 D ../digitaloffice/frontend/package.json
 D ../digitaloffice/frontend/public/_redirects
 D ../digitaloffice/frontend/src/App.tsx
 D ../digitaloffice/frontend/src/components/AppLayout.tsx
 D ../digitaloffice/frontend/src/components/EditorShell.tsx
 D ../digitaloffice/frontend/src/components/ErrorBoundary.tsx
 D ../digitaloffice/frontend/src/components/GoogleButton.tsx
 D ../digitaloffice/frontend/src/components/LineItemsEditor.tsx
 D ../digitaloffice/frontend/src/components/Menu.tsx
 D ../digitaloffice/frontend/src/components/Pager.tsx
 D ../digitaloffice/frontend/src/components/PublicLayout.tsx
 D ../digitaloffice/frontend/src/components/RequireAuth.tsx
 D ../digitaloffice/frontend/src/components/SaveDialog.tsx
 D ../digitaloffice/frontend/src/components/TaxDocumentPrint.tsx
 D ../digitaloffice/frontend/src/components/ui.tsx
 D ../digitaloffice/frontend/src/editors/pdf/AnnotationLayer.tsx
 D ../digitaloffice/frontend/src/editors/pdf/PdfCanvas.tsx
 D ../digitaloffice/frontend/src/editors/pdf/PdfTools.tsx
 D ../digitaloffice/frontend/src/editors/pdf/pdfOps.ts
 D ../digitaloffice/frontend/src/editors/sheet/SheetEditor.tsx
 D ../digitaloffice/frontend/src/editors/sheet/xlsxConvert.ts
 D ../digitaloffice/frontend/src/editors/writer/WriterEditor.tsx
 D ../digitaloffice/frontend/src/editors/writer/WriterToolbar.tsx
 D ../digitaloffice/frontend/src/editors/writer/docxExport.ts
 D ../digitaloffice/frontend/src/editors/writer/extensions.ts
 D ../digitaloffice/frontend/src/index.css
 D ../digitaloffice/frontend/src/lib/api.ts
 D ../digitaloffice/frontend/src/lib/auth.tsx
 D ../digitaloffice/frontend/src/lib/business.tsx
 D ../digitaloffice/frontend/src/lib/docSettings.test.md
 D ../digitaloffice/frontend/src/lib/docSettings.ts
 D ../digitaloffice/frontend/src/lib/exporting.ts
 D ../digitaloffice/frontend/src/lib/fileExport.ts
 D ../digitaloffice/frontend/src/lib/fileStore.ts
 D ../digitaloffice/frontend/src/lib/files.ts
 D ../digitaloffice/frontend/src/lib/format.ts
 D ../digitaloffice/frontend/src/lib/gst.ts
 D ../digitaloffice/frontend/src/lib/states.ts
 D ../digitaloffice/frontend/src/lib/types.ts
 D ../digitaloffice/frontend/src/main.tsx
 D ../digitaloffice/frontend/src/pages/Home.tsx
 D ../digitaloffice/frontend/src/pages/Login.tsx
 D ../digitaloffice/frontend/src/pages/MyFiles.tsx
 D ../digitaloffice/frontend/src/pages/Pricing.tsx
 D ../digitaloffice/frontend/src/pages/app/Attendance.tsx
 D ../digitaloffice/frontend/src/pages/app/BusinessProfile.tsx
 D ../digitaloffice/frontend/src/pages/app/Customers.tsx
 D ../digitaloffice/frontend/src/pages/app/Dashboard.tsx
 D ../digitaloffice/frontend/src/pages/app/DocumentLayoutSettings.tsx
 D ../digitaloffice/frontend/src/pages/app/Employees.tsx
 D ../digitaloffice/frontend/src/pages/app/Finance.tsx
 D ../digitaloffice/frontend/src/pages/app/InvoiceForm.tsx
 D ../digitaloffice/frontend/src/pages/app/InvoiceView.tsx
 D ../digitaloffice/frontend/src/pages/app/Invoices.tsx
 D ../digitaloffice/frontend/src/pages/app/Products.tsx
 D ../digitaloffice/frontend/src/pages/app/PurchaseForm.tsx
 D ../digitaloffice/frontend/src/pages/app/PurchaseView.tsx
 D ../digitaloffice/frontend/src/pages/app/Purchases.tsx
 D ../digitaloffice/frontend/src/pages/app/QuotationForm.tsx
 D ../digitaloffice/frontend/src/pages/app/QuotationView.tsx
 D ../digitaloffice/frontend/src/pages/app/Quotations.tsx
 D ../digitaloffice/frontend/src/pages/app/Reminders.tsx
 D ../digitaloffice/frontend/src/pages/app/Reports.tsx
 D ../digitaloffice/frontend/src/pages/app/Salary.tsx
 D ../digitaloffice/frontend/src/pages/app/Subscription.tsx
 D ../digitaloffice/frontend/src/pages/app/Suppliers.tsx
 D ../digitaloffice/frontend/src/pages/app/Team.tsx
 D ../digitaloffice/frontend/src/vite-env.d.ts
 D ../digitaloffice/frontend/tsconfig.json
 D ../digitaloffice/frontend/vite.config.ts
 D ../digitaloffice/scripts/backup.sh
 D ../digitaloffice/scripts/restore.sh
 D ../digitaloffice/scripts/seed_sample_data.py
 D ../digitaloffice/scripts/smoke_test.py
?? ../.github/
?? scripts/react_stage0_baseline.py
```

## Backup-like files inside frontend/src
- None found

## Baseline build
- Exit code: 0
```text
> digitaloffice-web@0.6.0 build
> tsc --noEmit && vite build

vite v6.4.6 building for production...
transforming...
✓ 1067 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                      0.93 kB │ gzip:     0.55 kB
dist/assets/pdf.worker.min-yatZIOMy.js           1,375.84 kB
dist/assets/index-9ZcPaW78.css                      55.80 kB │ gzip:    10.79 kB
dist/assets/SheetEditor-DfYibjYy.css               134.34 kB │ gzip:    19.13 kB
dist/assets/types-CNE-cVVX.js                        0.07 kB │ gzip:     0.09 kB
dist/assets/exporting-D1hr4LKE.js                    0.43 kB │ gzip:     0.32 kB
dist/assets/share-BUmS7E-b.js                        0.43 kB │ gzip:     0.27 kB
dist/assets/pagination-CzQMEjdq.js                   0.44 kB │ gzip:     0.34 kB
dist/assets/format-C8JjDXLp.js                       0.58 kB │ gzip:     0.34 kB
dist/assets/files-DbLx1AAK.js                        0.69 kB │ gzip:     0.45 kB
dist/assets/index-pV87tCr3.js                        1.05 kB │ gzip:     0.53 kB
dist/assets/Subscription-ClqO71YK.js                 1.20 kB │ gzip:     0.68 kB
dist/assets/states-Dvp1OD72.js                       1.24 kB │ gzip:     0.52 kB
dist/assets/Pager-CBQwZNPk.js                        1.34 kB │ gzip:     0.57 kB
dist/assets/docSettings-CdHTVYbO.js                  1.35 kB │ gzip:     0.75 kB
dist/assets/Menu-D_xujsPk.js                         1.58 kB │ gzip:     0.79 kB
dist/assets/xlsxConvert-C-sSC1ZM.js                  2.07 kB │ gzip:     1.09 kB
dist/assets/PaymentsList-BNSpbQGL.js                 2.32 kB │ gzip:     1.12 kB
dist/assets/PurchaseForm-CfHZmzfS.js                 2.97 kB │ gzip:     1.42 kB
dist/assets/fileStore-CcS_IALu.js                    3.01 kB │ gzip:     1.42 kB
dist/assets/Invoices-B38F6QNm.js                     3.31 kB │ gzip:     1.52 kB
dist/assets/BarcodeScanBar-CBuPFiP9.js               3.62 kB │ gzip:     1.81 kB
dist/assets/Purchases-DYT9C-Xf.js                    3.68 kB │ gzip:     1.63 kB
dist/assets/Quotations-iYO3VOYw.js                   3.77 kB │ gzip:     1.66 kB
dist/assets/SaveDialog-DWL9pM2L.js                   3.95 kB │ gzip:     1.72 kB
dist/assets/QuotationView-n2Udqb4t.js                4.34 kB │ gzip:     1.78 kB
dist/assets/QuotationForm-C4xnyrJE.js                4.38 kB │ gzip:     1.87 kB
dist/assets/AuditLogs-CtUqNuVk.js                    4.58 kB │ gzip:     1.63 kB
dist/assets/Dashboard-BPu_mfXG.js                    4.64 kB │ gzip:     1.90 kB
dist/assets/Employees-tOjffQho.js                    4.94 kB │ gzip:     1.79 kB
dist/assets/PosReports-7ZntE-HY.js                   5.15 kB │ gzip:     1.65 kB
dist/assets/Reminders-B9iQmQeB.js                    5.29 kB │ gzip:     2.18 kB
dist/assets/PurchaseView-CiU5T6Rs.js                 5.31 kB │ gzip:     2.25 kB
dist/assets/Attendance-Bij6fTjd.js                   5.69 kB │ gzip:     2.20 kB
dist/assets/Account-4HmheTOy.js                      6.24 kB │ gzip:     2.06 kB
dist/assets/Customers-BvLzb0u6.js                    6.37 kB │ gzip:     2.56 kB
dist/assets/Suppliers-C7qGoYDX.js                    7.25 kB │ gzip:     2.72 kB
dist/assets/Finance-t5hIwrMb.js                      7.67 kB │ gzip:     2.54 kB
dist/assets/CustomerLedger-WSouATml.js               7.80 kB │ gzip:     2.84 kB
dist/assets/ImportDialog-Bp6i6LkF.js                 8.09 kB │ gzip:     3.09 kB
dist/assets/Salary-D73pwjH4.js                       8.32 kB │ gzip:     2.78 kB
dist/assets/Team-DviWlSSE.js                         9.48 kB │ gzip:     3.23 kB
dist/assets/PosAdmin-BvsB0mKp.js                     9.97 kB │ gzip:     3.28 kB
dist/assets/LineItemsEditor-CqPoa3Ft.js             10.00 kB │ gzip:     3.27 kB
dist/assets/TaxDocumentPrint-C18yjeom.js            10.63 kB │ gzip:     3.15 kB
dist/assets/InvoiceView-BR21gj4x.js                 11.33 kB │ gzip:     4.12 kB
dist/assets/MyFiles-YuC9OOBz.js                     11.64 kB │ gzip:     4.43 kB
dist/assets/InvoiceForm-CXu6RMto.js                 12.50 kB │ gzip:     4.08 kB
dist/assets/BusinessProfile-DkPJ70L2.js             13.05 kB │ gzip:     4.83 kB
dist/assets/Products-CblPRx0c.js                    13.29 kB │ gzip:     4.50 kB
dist/assets/Reports-DMb2KKaR.js                     18.31 kB │ gzip:     5.56 kB
dist/assets/WriterEditor-DvfP--jN.js                21.64 kB │ gzip:     7.31 kB
dist/assets/POS-CdprPkSj.js                         23.84 kB │ gzip:     6.89 kB
dist/assets/vue.runtime.esm-bundler-BIJDJDUM.js    132.73 kB │ gzip:    51.48 kB
dist/assets/index-NH52Y-Pc.js                      227.47 kB │ gzip:    72.13 kB
dist/assets/index-Bav_wlx7.js                      311.16 kB │ gzip:    99.76 kB
dist/assets/xlsx-CLUNPIOI.js                       491.82 kB │ gzip:   160.49 kB
dist/assets/extensions-6EQmJyvd.js                 577.82 kB │ gzip:   178.37 kB
dist/assets/PdfTools-BZs7IJWD.js                   869.70 kB │ gzip:   311.88 kB
dist/assets/SheetEditor-Sj5Jlsw3.js              9,798.54 kB │ gzip: 2,501.68 kB
✓ built in 18.46s


(!) Some chunks are larger than 6000 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
```

## Safety
- Application source files were not modified.
- Review Git status and baseline build before applying Stage 1.
- SHA-256 hashes are recorded in baseline.json.
