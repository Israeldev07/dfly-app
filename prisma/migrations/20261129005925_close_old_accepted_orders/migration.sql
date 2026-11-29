-- Migración de datos (una sola vez). Antes de existir los estados de entrega, un pedido terminaba en
-- ACCEPTED. Con la nueva máquina de estados, esos pedidos quedarían "en entrega" para siempre: con panel
-- de entrega, enlace de repartidor válido y la página del cliente refrescándose. Los que el comercio
-- aceptó hace más de 24 horas ya se entregaron: se pasan a DELIVERED, con su evento en el historial.
-- Los aceptados en las últimas 24 horas siguen en ACCEPTED para que el admin los cierre a mano.

WITH closed AS (
  UPDATE "orders"
  SET "status" = 'DELIVERED', "updatedAt" = NOW()
  WHERE "status" = 'ACCEPTED'
    AND COALESCE("respondedAt", "createdAt") < NOW() - INTERVAL '24 hours'
  RETURNING "id"
),
events AS (
  INSERT INTO "order_status_events" ("id", "orderId", "from", "to", "actor", "createdAt", "updatedAt")
  SELECT 'mig' || md5("id" || clock_timestamp()::text), "id", 'ACCEPTED', 'DELIVERED', 'SYSTEM', NOW(), NOW()
  FROM closed
  RETURNING "orderId"
)
-- Igual que al marcar "Entregado": una solicitud de cancelación sin resolver se cierra como no aprobada.
UPDATE "cancellation_requests"
SET "status" = 'REJECTED', "resolvedAt" = NOW(), "updatedAt" = NOW()
WHERE "status" = 'PENDING' AND "orderId" IN (SELECT "orderId" FROM events);
