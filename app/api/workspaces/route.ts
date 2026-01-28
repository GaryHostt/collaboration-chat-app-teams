import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'

// GET /api/workspaces - List user's workspaces
export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth()

    const workspaces = await prisma.workspace.findMany({
      where: {
        members: {
          some: {
            userId: user.userId,
          },
        },
      },
      include: {
        members: {
          where: {
            userId: user.userId,
          },
          select: {
            role: true,
          },
        },
        _count: {
          select: {
            members: true,
            channels: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    })

    return NextResponse.json({ workspaces })
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Error fetching workspaces:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

const createWorkspaceSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  slug: z.string().min(2).regex(/^[a-z0-9-]+$/, 'Slug must contain only lowercase letters, numbers, and hyphens'),
  iconUrl: z.string().url().optional(),
})

// POST /api/workspaces - Create new workspace
export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth()
    const body = await request.json()
    const validation = createWorkspaceSchema.safeParse(body)

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      )
    }

    const { name, slug, iconUrl } = validation.data

    // Check if slug already exists
    const existing = await prisma.workspace.findUnique({
      where: { slug },
    })

    if (existing) {
      return NextResponse.json(
        { error: 'Workspace with this slug already exists' },
        { status: 409 }
      )
    }

    // Create workspace and add creator as owner
    const workspace = await prisma.workspace.create({
      data: {
        name,
        slug,
        iconUrl,
        members: {
          create: {
            userId: user.userId,
            role: 'OWNER',
          },
        },
        channels: {
          create: [
            {
              name: 'general',
              description: 'General discussion channel',
              isPrivate: false,
            },
            {
              name: 'random',
              description: 'Random stuff and fun',
              isPrivate: false,
            },
          ],
        },
      },
      include: {
        members: {
          where: {
            userId: user.userId,
          },
        },
        channels: true,
      },
    })

    return NextResponse.json({ workspace }, { status: 201 })
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Error creating workspace:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
