CREATE TABLE "HomeHeroSetting" (
    "id" TEXT NOT NULL DEFAULT 'site',
    "template" TEXT NOT NULL DEFAULT 'editorial',
    "autoplay" BOOLEAN NOT NULL DEFAULT false,
    "christmasEnabled" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "HomeHeroSetting_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "HomeHeroSetting_site_check" CHECK ("id" = 'site'),
    CONSTRAINT "HomeHeroSetting_template_check" CHECK ("template" IN ('editorial', 'campaign', 'minimal'))
);

CREATE TABLE "HomeHeroCampaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "desktopImage" TEXT NOT NULL,
    "mobileImage" TEXT NOT NULL DEFAULT '',
    "href" TEXT NOT NULL,
    "city" TEXT NOT NULL DEFAULT 'all',
    "active" BOOLEAN NOT NULL DEFAULT false,
    "startsAt" TIMESTAMPTZ(3),
    "endsAt" TIMESTAMPTZ(3),
    "position" INTEGER NOT NULL DEFAULT 0,
    "copy" JSONB NOT NULL,
    CONSTRAINT "HomeHeroCampaign_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "HomeHeroCampaign_city_check" CHECK ("city" IN ('all', 'danang', 'dalat')),
    CONSTRAINT "HomeHeroCampaign_position_check" CHECK ("position" BETWEEN 0 AND 9999),
    CONSTRAINT "HomeHeroCampaign_schedule_check" CHECK ("startsAt" IS NULL OR "endsAt" IS NULL OR "startsAt" < "endsAt"),
    CONSTRAINT "HomeHeroCampaign_copy_check" CHECK (jsonb_typeof("copy") = 'object')
);

-- Only the server-side Prisma role uses these tables; no Data API policies.
ALTER TABLE "HomeHeroSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HomeHeroCampaign" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "HomeHeroSetting", "HomeHeroCampaign" FROM PUBLIC;
DO $$
DECLARE r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role']
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE "HomeHeroSetting", "HomeHeroCampaign" FROM %I', r);
    END IF;
  END LOOP;
END $$;
