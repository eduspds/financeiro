-- CreateEnum
CREATE TYPE "space_type" AS ENUM ('PERSONAL', 'SHARED');

-- CreateTable
CREATE TABLE "spaces" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "type" "space_type" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "spaces_pkey" PRIMARY KEY ("id")
);
