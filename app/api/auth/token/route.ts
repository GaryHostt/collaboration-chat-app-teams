import { NextResponse } from 'next/server'
import { getAuthCookie } from '@/lib/auth'

export async function GET() {
  try {
    const token = await getAuthCookie()
    
    if (!token) {
      return NextResponse.json({ error: 'No token found' }, { status: 401 })
    }

    return NextResponse.json({ token })
  } catch (error) {
    console.error('Error getting token:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
