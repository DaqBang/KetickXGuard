-- Run as the migration owner in the dedicated, migrated application database.
BEGIN;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO kx_runtime;
GRANT SELECT, INSERT ON
  "Tenant", "User", "Session", "Audit", "Product", "Shift", "Operation",
  "Movement", "Purchase", "Serial", "Client", "Document", "Payment", "Job",
  "Alert", "Journal", "Closing", "Attendance", "Leave", "Payroll"
  TO kx_runtime;
GRANT UPDATE ON "Tenant", "User", "Product", "Shift", "Purchase", "Serial",
  "Client", "Document", "Job", "Alert", "Attendance", "Leave" TO kx_runtime;
GRANT DELETE ON "Session" TO kx_runtime;
GRANT USAGE ON SEQUENCE "Document_number_seq" TO kx_runtime;
COMMIT;
