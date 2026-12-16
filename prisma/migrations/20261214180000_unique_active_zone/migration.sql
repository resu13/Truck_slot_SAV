DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "PointageZone"
    WHERE "statut" IN ('EN_COURS', 'A_VERIFIER')
    GROUP BY "zoneId"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Des zones ont plusieurs pointages actifs. Régularisez-les avant la migration.';
  END IF;
END $$;

CREATE UNIQUE INDEX "PointageZone_zone_one_active_key"
  ON "PointageZone"("zoneId")
  WHERE "statut" IN ('EN_COURS', 'A_VERIFIER');

CREATE INDEX "ZoneAtelier_traveeId_idx" ON "ZoneAtelier"("traveeId");
