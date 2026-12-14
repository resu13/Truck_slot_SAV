CREATE TABLE "ReservationVerification" (
  "id" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "camionId" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "verifiedAt" TIMESTAMP(3),
  "reservationUsedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReservationVerification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ReservationVerification_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ReservationVerification_camionId_fkey" FOREIGN KEY ("camionId") REFERENCES "Camion"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ReservationVerification_camionId_clientId_createdAt_idx"
  ON "ReservationVerification"("camionId", "clientId", "createdAt");
CREATE INDEX "ReservationVerification_expiresAt_idx"
  ON "ReservationVerification"("expiresAt");
