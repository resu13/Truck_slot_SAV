-- Un emplacement est réservable et pointable via les mêmes identifiants liés.
DO $$
DECLARE
  emplacement RECORD;
  nouveau_nom TEXT;
  nouvel_id TEXT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM "ZoneAtelier" WHERE "traveeId" IS NOT NULL
    GROUP BY "traveeId" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Plusieurs zones sont liées au même emplacement : corrigez ces liens avant la migration.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "ZoneAtelier" z JOIN "Travee" t ON t.id = z."traveeId"
    WHERE z.active <> t."estActive"
  ) THEN
    RAISE EXCEPTION 'Une zone et son emplacement lié ont des états actifs différents : corrigez-les avant la migration.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "ReportPlanning" r JOIN "ZoneAtelier" z ON z.id = r."zoneId"
    WHERE r."traveeId" IS NOT NULL AND z."traveeId" IS NOT NULL AND r."traveeId" <> z."traveeId"
  ) THEN
    RAISE EXCEPTION 'Un report référence deux emplacements différents : corrigez-le avant la migration.';
  END IF;

  FOR emplacement IN
    SELECT * FROM "ZoneAtelier" WHERE "traveeId" IS NULL ORDER BY id
  LOOP
    nouvel_id := 'emplacement_' || md5(emplacement.id);
    nouveau_nom := emplacement.nom;
    IF EXISTS (SELECT 1 FROM "Travee" WHERE nom = nouveau_nom) THEN
      nouveau_nom := emplacement.nom || ' [' || emplacement.id || ']';
    END IF;
    IF EXISTS (SELECT 1 FROM "Travee" WHERE id = nouvel_id OR nom = nouveau_nom) THEN
      RAISE EXCEPTION 'Conflit de nom ou identifiant pour la zone % : corrigez-le avant la migration.', emplacement.id;
    END IF;

    INSERT INTO "Travee" (id, nom, "accepteAttele", "estActive", "createdAt", "updatedAt")
    VALUES (nouvel_id, nouveau_nom, false, emplacement.active, NOW(), NOW());
    UPDATE "ZoneAtelier" SET nom = nouveau_nom, "traveeId" = nouvel_id WHERE id = emplacement.id;
    UPDATE "ReportPlanning" SET "traveeId" = nouvel_id
    WHERE "zoneId" = emplacement.id AND "traveeId" IS NULL;
  END LOOP;

  FOR emplacement IN
    SELECT t.* FROM "Travee" t
    WHERE NOT EXISTS (SELECT 1 FROM "ZoneAtelier" z WHERE z."traveeId" = t.id)
  LOOP
    INSERT INTO "ZoneAtelier" (id, nom, type, "traveeId", active, "createdAt", "updatedAt")
    VALUES ('zone_' || md5(emplacement.id), emplacement.nom, 'TRAVEE', emplacement.id, emplacement."estActive", NOW(), NOW());
  END LOOP;

  UPDATE "ReportPlanning" r SET "traveeId" = z."traveeId"
  FROM "ZoneAtelier" z
  WHERE r."zoneId" = z.id AND r."traveeId" IS NULL;
END $$;
