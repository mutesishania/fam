-- Add persistent media bytea columns for serverless deployments (Vercel + Neon)
ALTER TABLE "Media" ADD COLUMN IF NOT EXISTS "data" BYTEA;
ALTER TABLE "Media" ADD COLUMN IF NOT EXISTS "thumbData" BYTEA;
