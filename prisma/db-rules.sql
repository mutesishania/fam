-- Custom database integrity rules from Family Lineage Master Plan v2

ALTER TABLE "Relationship" ADD CONSTRAINT rel_not_self
  CHECK ("fromMemberId" <> "toMemberId");

ALTER TABLE "Relationship" ADD CONSTRAINT rel_spouse_order
  CHECK (type <> 'SPOUSE' OR "fromMemberId" < "toMemberId");

CREATE UNIQUE INDEX rel_parent_once ON "Relationship" ("fromMemberId", "toMemberId")
  WHERE type = 'PARENT_CHILD' AND "deletedAt" IS NULL;

CREATE UNIQUE INDEX rel_union_once
  ON "Relationship" ("fromMemberId", "toMemberId", COALESCE("startYear", 0))
  WHERE type = 'SPOUSE' AND "deletedAt" IS NULL;

CREATE OR REPLACE FUNCTION forbid_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only';
END $$;

DROP TRIGGER IF EXISTS audit_append_only ON "AuditLog";
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION forbid_audit_change();
