-- CreateEnum
CREATE TYPE "MessageDirection" AS ENUM ('OUTBOUND', 'INBOUND');

-- AlterTable: backfill a unique reply token for existing conversations.
ALTER TABLE "Conversation" ADD COLUMN "replyToken" TEXT;
UPDATE "Conversation" SET "replyToken" = md5(random()::text || id) WHERE "replyToken" IS NULL;
ALTER TABLE "Conversation" ALTER COLUMN "replyToken" SET NOT NULL;
CREATE UNIQUE INDEX "Conversation_replyToken_key" ON "Conversation"("replyToken");

-- AlterTable
ALTER TABLE "Message" ADD COLUMN "direction" "MessageDirection" NOT NULL DEFAULT 'OUTBOUND';
ALTER TABLE "Message" ADD COLUMN "externalId" TEXT;
ALTER TABLE "Message" ADD COLUMN "inReplyTo" TEXT;
ALTER TABLE "Message" ADD COLUMN "references" TEXT;
CREATE UNIQUE INDEX "Message_externalId_key" ON "Message"("externalId");
