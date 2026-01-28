import { PrismaClient } from '@prisma/client'
import type { Prisma } from '@prisma/client'

const prismaClientSingleton = () => {
  const prisma = new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  })

  // Retry middleware for handling SQLite "database is locked" errors
  prisma.$use(async (params: Prisma.MiddlewareParams, next: (params: Prisma.MiddlewareParams) => Promise<any>) => {
    const maxRetries = 3
    const retryDelays = [100, 200, 400] // Exponential backoff in ms

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await next(params)
      } catch (error: any) {
        const isLastAttempt = attempt === maxRetries - 1
        const isDatabaseLocked = error?.code === 'SQLITE_BUSY' || error?.message?.includes('database is locked')

        if (isDatabaseLocked && !isLastAttempt) {
          // Wait before retrying
          await new Promise(resolve => setTimeout(resolve, retryDelays[attempt]))
          continue
        }

        // Re-throw if not a lock error or last attempt failed
        throw error
      }
    }

    // This should never be reached, but TypeScript needs it
    return next(params)
  })

  // Soft delete middleware - automatically filter out deleted items
  prisma.$use(async (params: Prisma.MiddlewareParams, next: (params: Prisma.MiddlewareParams) => Promise<any>) => {
    // Models that support soft delete
    const softDeleteModels = ['Message', 'DirectMessage']

    if (!softDeleteModels.includes(params.model || '')) {
      return next(params)
    }

    // Handle findUnique and findFirst
    if (params.action === 'findUnique' || params.action === 'findFirst') {
      params.action = 'findFirst'
      params.args.where = {
        ...params.args.where,
        isDeleted: false,
      }
    }

    // Handle findMany
    if (params.action === 'findMany') {
      if (params.args.where) {
        if (params.args.where.isDeleted === undefined) {
          params.args.where.isDeleted = false
        }
      } else {
        params.args.where = { isDeleted: false }
      }
    }

    // Handle update
    if (params.action === 'update') {
      params.action = 'updateMany'
      params.args.where = {
        ...params.args.where,
        isDeleted: false,
      }
    }

    // Handle updateMany
    if (params.action === 'updateMany') {
      if (params.args.where) {
        params.args.where.isDeleted = false
      } else {
        params.args.where = { isDeleted: false }
      }
    }

    // Handle delete - convert to soft delete (update)
    if (params.action === 'delete') {
      params.action = 'update'
      params.args.data = { isDeleted: true }
    }

    // Handle deleteMany - convert to soft delete (updateMany)
    if (params.action === 'deleteMany') {
      params.action = 'updateMany'
      params.args.data = { isDeleted: true }
    }

    return next(params)
  })

  return prisma
}

declare global {
  var prismaGlobal: undefined | ReturnType<typeof prismaClientSingleton>
}

const prisma = globalThis.prismaGlobal ?? prismaClientSingleton()

export default prisma

if (process.env.NODE_ENV !== 'production') globalThis.prismaGlobal = prisma
