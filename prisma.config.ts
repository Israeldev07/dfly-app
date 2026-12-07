import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Conexión directa (sin pooler) para el CLI: migraciones y seed. Con `process.env` y no `env()`:
    // `prisma generate` (postinstall) no se conecta y debe funcionar sin la variable, p. ej. en las
    // vistas previas de Vercel, que no tienen las variables de Production. Migrar sí la exige.
    url: process.env.DIRECT_URL,
  },
});
