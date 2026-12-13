import os from "node:os";
import path from "node:path";

process.env.SSP_ADMIN_KEY = "test-admin-key-0123456789abcdef";
process.env.SSP_SECRET_KEY = "test-secret-key-0123456789abcdef0123456789abcdef";
process.env.SSP_DB_PATH = path.join(os.tmpdir(), "ssp-ldap-test-db", "ssp.db");
