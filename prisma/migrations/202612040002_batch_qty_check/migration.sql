-- Database-level guarantee: a sellable batch quantity can never go negative.
-- (The FEFO allocator already uses conditional decrements; this is the
-- belt-and-braces constraint from the production-safety review.)
ALTER TABLE "ProductBatch" ADD CONSTRAINT "ProductBatch_qty_nonnegative" CHECK ("qty" >= 0);
