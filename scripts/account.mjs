import { randomBytes, scryptSync } from "node:crypto";
const email = process.env.CRM_SETUP_EMAIL?.trim().toLowerCase();
const name = process.env.CRM_SETUP_NAME?.trim();
const role = process.env.CRM_SETUP_ROLE || "Staff";
const password = process.env.CRM_SETUP_PASSWORD || "";
if (
  !email ||
  !name ||
  !["Admin", "Staff", "Channel Partner"].includes(role) ||
  password.length < 12
) {
  console.error(
    "Set CRM_SETUP_EMAIL, CRM_SETUP_NAME, CRM_SETUP_ROLE, and a CRM_SETUP_PASSWORD of at least 12 characters. Allowed roles: Admin, Staff, Channel Partner.",
  );
  process.exit(1);
}
const salt = randomBytes(16).toString("hex");
console.log(
  JSON.stringify({
    email,
    name,
    role,
    passwordHash: `${salt}:${scryptSync(password, salt, 64).toString("hex")}`,
  }),
);
