import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin, twoFactor } from "better-auth/plugins";
import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";
import { db } from "./db";

const ac = createAccessControl(defaultStatements);
const none = ac.newRole({ user: [], session: [] });

export const auth = betterAuth({
  appName: "Family Lineage & Union",
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  secret: process.env.BETTER_AUTH_SECRET || "dev-only-secret-change-in-production-32bytes",
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 10,
  },
  user: {
    additionalFields: {
      preferredLocale: { type: "string", defaultValue: "en" },
      biggerText: { type: "boolean", defaultValue: false },
      linkedMemberId: { type: "string", required: false },
    },
  },
  plugins: [
    twoFactor({
      issuer: "Family Lineage & Union",
    }),
    admin({
      ac,
      roles: {
        ADMIN: ac.newRole(adminAc.statements),
        EDITOR: none,
        VIEWER: none,
      },
      defaultRole: "VIEWER",
      adminRoles: ["ADMIN"],
    }),
  ],
  rateLimit: {
    enabled: true,
    window: 60,
    max: 60,
  },
  trustedOrigins: [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
    ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
      : []),
    ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
