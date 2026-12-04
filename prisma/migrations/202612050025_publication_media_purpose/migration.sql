-- Keep existing attachment purposes; permit separately authorized catalogue and website images.
ALTER TABLE "PrivateAttachment" DROP CONSTRAINT "PrivateAttachment_purpose_check";
ALTER TABLE "PrivateAttachment" ADD CONSTRAINT "PrivateAttachment_purpose_check" CHECK ("purpose" IN ('returns','reviews','complaints','catalogue','website'));
