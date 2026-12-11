-- Sessions issued before this instant are rejected. Existing rows get the
-- migration time, so every token issued before the deploy stops working once.
ALTER TABLE "User" ADD COLUMN "sessionsValidAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
