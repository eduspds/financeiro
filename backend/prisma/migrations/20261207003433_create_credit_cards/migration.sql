-- CreateEnum
CREATE TYPE "invoice_status" AS ENUM ('OPEN', 'CLOSED', 'PAID');

-- AlterEnum
ALTER TYPE "account_type" ADD VALUE 'CREDIT_CARD';

-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "institution" VARCHAR(80);

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "installment_group_id" UUID,
ADD COLUMN     "installment_number" INTEGER,
ADD COLUMN     "invoice_id" UUID,
ADD COLUMN     "total_installments" INTEGER;

-- CreateTable
CREATE TABLE "credit_cards" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "credit_limit" DECIMAL(14,2) NOT NULL,
    "closing_day" INTEGER NOT NULL,
    "due_day" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "credit_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_card_invoices" (
    "id" UUID NOT NULL,
    "credit_card_id" UUID NOT NULL,
    "reference_year" INTEGER NOT NULL,
    "reference_month" INTEGER NOT NULL,
    "status" "invoice_status" NOT NULL DEFAULT 'OPEN',
    "paid_at" TIMESTAMPTZ(3),
    "paid_from_account_id" UUID,
    "transfer_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "credit_card_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "credit_cards_account_id_key" ON "credit_cards"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "credit_card_invoices_transfer_id_key" ON "credit_card_invoices"("transfer_id");

-- CreateIndex
CREATE INDEX "credit_card_invoices_credit_card_id_status_idx" ON "credit_card_invoices"("credit_card_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "credit_card_invoices_credit_card_id_reference_year_referenc_key" ON "credit_card_invoices"("credit_card_id", "reference_year", "reference_month");

-- CreateIndex
CREATE INDEX "transactions_invoice_id_idx" ON "transactions"("invoice_id");

-- AddForeignKey
ALTER TABLE "credit_cards" ADD CONSTRAINT "credit_cards_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_card_invoices" ADD CONSTRAINT "credit_card_invoices_credit_card_id_fkey" FOREIGN KEY ("credit_card_id") REFERENCES "credit_cards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_card_invoices" ADD CONSTRAINT "credit_card_invoices_paid_from_account_id_fkey" FOREIGN KEY ("paid_from_account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_card_invoices" ADD CONSTRAINT "credit_card_invoices_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "credit_card_invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
