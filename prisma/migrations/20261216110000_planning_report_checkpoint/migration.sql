CREATE TABLE "ReportPlanningCheckpoint" (
    "id" INTEGER NOT NULL,
    "derniereReussite" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReportPlanningCheckpoint_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ReportPlanningCheckpoint_singleton" CHECK ("id" = 1)
);
