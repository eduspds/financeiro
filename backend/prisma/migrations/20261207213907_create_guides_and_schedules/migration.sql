-- CreateEnum
CREATE TYPE "schedule_occurrence_status" AS ENUM ('PENDING', 'PAID', 'SKIPPED');

-- CreateTable
CREATE TABLE "payment_manuals" (
    "id" UUID NOT NULL,
    "space_id" UUID NOT NULL,
    "account_id" UUID,
    "title" VARCHAR(120) NOT NULL,
    "access_url" TEXT,
    "instructions" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payment_manuals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bill_schedules" (
    "id" UUID NOT NULL,
    "space_id" UUID NOT NULL,
    "account_id" UUID,
    "category_id" UUID,
    "manual_id" UUID,
    "title" VARCHAR(120) NOT NULL,
    "estimated_amount" DECIMAL(14,2),
    "due_day" INTEGER NOT NULL,
    "adjust_to_next_business_day" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "notes" VARCHAR(255),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "bill_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bill_schedule_occurrences" (
    "id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,
    "reference_year" INTEGER NOT NULL,
    "reference_month" INTEGER NOT NULL,
    "status" "schedule_occurrence_status" NOT NULL DEFAULT 'PENDING',
    "paid_at" TIMESTAMPTZ(3),
    "paid_amount" DECIMAL(14,2),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "bill_schedule_occurrences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_manuals_space_id_idx" ON "payment_manuals"("space_id");

-- CreateIndex
CREATE INDEX "bill_schedules_space_id_is_active_idx" ON "bill_schedules"("space_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "bill_schedule_occurrences_schedule_id_reference_year_refere_key" ON "bill_schedule_occurrences"("schedule_id", "reference_year", "reference_month");

-- AddForeignKey
ALTER TABLE "payment_manuals" ADD CONSTRAINT "payment_manuals_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_manuals" ADD CONSTRAINT "payment_manuals_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_schedules" ADD CONSTRAINT "bill_schedules_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_schedules" ADD CONSTRAINT "bill_schedules_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_schedules" ADD CONSTRAINT "bill_schedules_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_schedules" ADD CONSTRAINT "bill_schedules_manual_id_fkey" FOREIGN KEY ("manual_id") REFERENCES "payment_manuals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_schedule_occurrences" ADD CONSTRAINT "bill_schedule_occurrences_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "bill_schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE;
