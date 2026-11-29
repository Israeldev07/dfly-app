-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "OrderStatus" ADD VALUE 'ON_THE_WAY';
ALTER TYPE "OrderStatus" ADD VALUE 'ARRIVED';
ALTER TYPE "OrderStatus" ADD VALUE 'DELIVERED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "OutboxKind" ADD VALUE 'CUSTOMER_ON_THE_WAY';
ALTER TYPE "OutboxKind" ADD VALUE 'CUSTOMER_ARRIVED';

-- AlterTable
ALTER TABLE "addresses" ADD COLUMN     "lat" DOUBLE PRECISION,
ADD COLUMN     "lng" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "courierLat" DOUBLE PRECISION,
ADD COLUMN     "courierLng" DOUBLE PRECISION,
ADD COLUMN     "courierLocatedAt" TIMESTAMP(3),
ADD COLUMN     "deliveryLat" DOUBLE PRECISION,
ADD COLUMN     "deliveryLng" DOUBLE PRECISION;
