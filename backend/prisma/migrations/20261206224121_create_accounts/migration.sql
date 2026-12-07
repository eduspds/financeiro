-- CreateEnum
CREATE TYPE "account_type" AS ENUM ('CHECKING', 'CASH', 'SAVINGS', 'VAULT');

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "space_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "type" "account_type" NOT NULL,
    "initial_balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "accounts_space_id_idx" ON "accounts"("space_id");

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
