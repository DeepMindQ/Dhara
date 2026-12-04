import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// Production Postgres client (Neon). DATABASE_URL should be the pooled
// connection string (pgbouncer-compatible) so serverless functions do not
// exhaust connection limits; DIRECT_DATABASE_URL is used by migrations.
export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' && process.env.PRISMA_LOG === '1' ? ['warn', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
