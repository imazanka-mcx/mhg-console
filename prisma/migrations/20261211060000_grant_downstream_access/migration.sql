-- Per-module InspiredREV access (docs/01 §2.7): each grant can carry the list
-- of what it may view or edit there — `inventory.edit`, `yield.view`, … — sent
-- to InspiredREV with the role on the people stream. Existing grants get an
-- empty list, which means what their InspiredREV role gives, so nothing
-- changes for them until someone edits the grant.
--
-- Hand-written in the Linux workspace; it is exactly what
-- `prisma migrate diff` produces from the previous schema to this one.

-- AlterTable
ALTER TABLE "grant_downstream" ADD COLUMN     "access" TEXT[] DEFAULT ARRAY[]::TEXT[];
