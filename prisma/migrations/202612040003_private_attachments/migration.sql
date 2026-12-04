CREATE TABLE "PrivateAttachment" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PrivateAttachment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PrivateAttachment_size_check" CHECK ("byteSize" > 0 AND "byteSize" <= 5242880 AND "byteSize" = octet_length("content")),
    CONSTRAINT "PrivateAttachment_purpose_check" CHECK ("purpose" IN ('returns','reviews','complaints')),
    CONSTRAINT "PrivateAttachment_mime_check" CHECK ("mime" IN ('image/jpeg','image/png','image/webp'))
);
CREATE INDEX "PrivateAttachment_ownerId_createdAt_idx" ON "PrivateAttachment"("ownerId", "createdAt");
ALTER TABLE "PrivateAttachment" ADD CONSTRAINT "PrivateAttachment_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
