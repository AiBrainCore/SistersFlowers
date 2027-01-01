-- Archive printer-only calibration in a schema not exposed by Supabase's
-- public Data API. This migration must not run before final deploy approval.
-- All statements run in one Postgres transaction; a failed copy prevents DROP.
BEGIN;
CREATE SCHEMA "sf_card_print_archive_20270101";
REVOKE ALL ON SCHEMA "sf_card_print_archive_20270101" FROM PUBLIC;

CREATE TABLE "sf_card_print_archive_20270101"."CardPrintProfile" AS
SELECT * FROM public."CardPrintProfile";
REVOKE ALL ON "sf_card_print_archive_20270101"."CardPrintProfile" FROM PUBLIC;
ALTER TABLE "sf_card_print_archive_20270101"."CardPrintProfile"
  ENABLE ROW LEVEL SECURITY;

-- Supabase has these API roles, but plain Postgres CI does not.
DO $$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format(
        'REVOKE ALL ON SCHEMA "sf_card_print_archive_20270101" FROM %I',
        api_role
      );
      EXECUTE format(
        'REVOKE ALL ON "sf_card_print_archive_20270101"."CardPrintProfile" FROM %I',
        api_role
      );
    END IF;
  END LOOP;
END
$$;

DO $$
BEGIN
  IF (SELECT count(*) FROM "sf_card_print_archive_20270101"."CardPrintProfile")
     <> (SELECT count(*) FROM public."CardPrintProfile") THEN
    RAISE EXCEPTION 'CardPrintProfile archive count mismatch; aborting removal';
  END IF;
END
$$;

DROP TABLE public."CardPrintProfile" RESTRICT;
COMMIT;
