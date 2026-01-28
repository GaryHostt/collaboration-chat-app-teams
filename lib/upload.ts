import fs from 'fs/promises'
import path from 'path'
import crypto from 'crypto'

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads'
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE || '10485760', 10) // 10MB

export interface UploadedFile {
  filename: string
  originalName: string
  mimeType: string
  size: number
  path: string
  url: string
  hash: string
}

/**
 * Generate a secure hash for file URL
 */
export function generateFileHash(fileId: string): string {
  const secret = process.env.JWT_SECRET || 'fallback-secret'
  return crypto
    .createHmac('sha256', secret)
    .update(`${fileId}-${Date.now()}`)
    .digest('hex')
    .substring(0, 16)
}

/**
 * Ensure upload directory exists
 */
export async function ensureUploadDir(workspaceId: string, channelId: string) {
  const dir = path.join(UPLOAD_DIR, workspaceId, channelId)
  await fs.mkdir(dir, { recursive: true })
  return dir
}

/**
 * Validate file upload
 */
export function validateFile(file: File): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: 'No file provided' }
  }

  if (file.size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `File size exceeds maximum allowed (${MAX_FILE_SIZE / 1024 / 1024}MB)`,
    }
  }

  // Validate file type (you can extend this)
  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ]

  if (!allowedTypes.includes(file.type)) {
    return { valid: false, error: 'File type not allowed' }
  }

  return { valid: true }
}

/**
 * Save uploaded file
 */
export async function saveFile(
  file: File,
  workspaceId: string,
  channelId: string
): Promise<UploadedFile> {
  const dir = await ensureUploadDir(workspaceId, channelId)
  
  // Generate unique filename
  const ext = path.extname(file.name)
  const filename = `${crypto.randomUUID()}${ext}`
  const filePath = path.join(dir, filename)

  // Save file
  const buffer = Buffer.from(await file.arrayBuffer())
  await fs.writeFile(filePath, buffer)

  // Generate hash
  const hash = generateFileHash(filename)

  return {
    filename,
    originalName: file.name,
    mimeType: file.type,
    size: file.size,
    path: filePath,
    url: `/api/files/${workspaceId}/${hash}/${filename}`,
    hash,
  }
}

/**
 * Delete file
 */
export async function deleteFile(filePath: string) {
  try {
    await fs.unlink(filePath)
  } catch (error) {
    console.error('Error deleting file:', error)
  }
}
