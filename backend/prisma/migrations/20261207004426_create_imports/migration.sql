-- CreateEnum
CREATE TYPE "import_batch_status" AS ENUM ('PENDING_REVIEW', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "import_source_format" AS ENUM ('OFX', 'CSV', 'PDF');

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "imported_fingerprint" VARCHAR(64);

-- CreateTable
CREATE TABLE "import_batches" (
    "id" UUID NOT NULL,
    "default_space_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "source_format" "import_source_format" NOT NULL,
    "status" "import_batch_status" NOT NULL DEFAULT 'PENDING_REVIEW',
    "confirmed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_items" (
    "id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "target_space_id" UUID NOT NULL,
    "suggested_category_id" UUID,
    "type" "transaction_type" NOT NULL,
    "description" VARCHAR(150) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "date" TIMESTAMPTZ(3) NOT NULL,
    "installment_number" INTEGER,
    "total_installments" INTEGER,
    "project_remaining_installments" BOOLEAN NOT NULL DEFAULT false,
    "fingerprint" VARCHAR(64) NOT NULL,
    "is_duplicate" BOOLEAN NOT NULL DEFAULT false,
    "selected" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "import_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "import_batches_account_id_status_idx" ON "import_batches"("account_id", "status");

-- CreateIndex
CREATE INDEX "import_batches_default_space_id_created_at_idx" ON "import_batches"("default_space_id", "created_at");

-- CreateIndex
CREATE INDEX "import_items_batch_id_idx" ON "import_items"("batch_id");

-- CreateIndex
CREATE INDEX "import_items_fingerprint_idx" ON "import_items"("fingerprint");

-- CreateIndex
CREATE INDEX "transactions_account_id_imported_fingerprint_idx" ON "transactions"("account_id", "imported_fingerprint");

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_default_space_id_fkey" FOREIGN KEY ("default_space_id") REFERENCES "spaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_items" ADD CONSTRAINT "import_items_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "import_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_items" ADD CONSTRAINT "import_items_target_space_id_fkey" FOREIGN KEY ("target_space_id") REFERENCES "spaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_items" ADD CONSTRAINT "import_items_suggested_category_id_fkey" FOREIGN KEY ("suggested_category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
