import { NextRequest, NextResponse } from 'next/server'
import { clearAuthCookie, getCurrentUser } from '@/lib/auth'
import prisma from '@/lib/prisma'

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()

    if (user) {
      // Update user status to offline
      await prisma.user.update({
        where: { id: user.userId },
        data: { status: 'OFFLINE', lastSeen: new Date() },
      })
    }

    // Clear auth cookie
    await clearAuthCookie()

    return NextResponse.json({ message: 'Logout successful' })
  } catch (error) {
    console.error('Logout error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
