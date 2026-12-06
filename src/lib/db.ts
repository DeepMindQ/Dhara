import { PrismaClient } from '@prisma/client'
import { PrismaNeon } from '@prisma/adapter-neon'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// Neon uses WSS on port 443, not the blocked native Postgres TCP port.
// Retain native TCP for the isolated local PostgreSQL test environment.
// Prisma keeps interactive transactions on the same checked-out connection.
// Idle WSS connections are promptly released; no permanent keepalive loop.
function createClient() {
  const connectionString = process.env.DATABASE_URL
  const log: ('warn' | 'error')[] = process.env.NODE_ENV === 'development' && process.env.PRISMA_LOG === '1' ? ['warn', 'error'] : ['error']
  if (connectionString) {
    const url = new URL(connectionString)
    if (url.hostname.endsWith('.neon.tech')) {
      if (typeof WebSocket === 'undefined') throw new Error('Neon WSS requires Node.js 22')
      const adapter = new PrismaNeon({
        connectionString,
        max: 4,
        idleTimeoutMillis: 1000,
        connectionTimeoutMillis: 15000,
        allowExitOnIdle: true,
      })
      return new PrismaClient({ adapter, log })
    }
  }
  // During a secretless build no connection is opened; runtime validation
  // remains in env.ts and actual native queries fail if credentials are absent.
  return new PrismaClient({ log })
}

export const db = globalForPrisma.prisma ?? createClient()
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
