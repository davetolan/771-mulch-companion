import { NextResponse } from 'next/server'
import { getPayload } from 'payload'

import config from '@payload-config'

function timingSafeStringEqual(left: string, right: string) {
  if (left.length !== right.length) return false

  let result = 0
  for (let index = 0; index < left.length; index += 1) {
    result |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }

  return result === 0
}

export async function GET(request: Request) {
  const secret = process.env.PAYLOAD_SECRET?.trim() || ''
  const provided = request.headers.get('x-bootstrap-secret')?.trim() || ''

  if (!secret || !provided || !timingSafeStringEqual(provided, secret)) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  }

  const email = new URL(request.url).searchParams.get('email')?.trim() || ''

  if (!email) {
    return NextResponse.json({ message: 'email query param is required' }, { status: 400 })
  }

  const payload = await getPayload({ config })

  const result = await payload.find({
    collection: 'users',
    depth: 0,
    limit: 5,
    where: {
      email: {
        equals: email,
      },
    },
  })

  return NextResponse.json({
    matches: result.docs.map((doc) => ({
      email: doc.email,
      id: doc.id,
      lockedUntil: doc.lockUntil && new Date(doc.lockUntil) > new Date() ? doc.lockUntil : null,
      loginAttempts: doc.loginAttempts ?? 0,
      roles: doc.roles,
    })),
  })
}

export async function POST(request: Request) {
  const secret = process.env.PAYLOAD_SECRET?.trim() || ''
  const provided = request.headers.get('x-bootstrap-secret')?.trim() || ''

  if (!secret || !provided || !timingSafeStringEqual(provided, secret)) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  }

  const { email, password } = await request.json()

  if (!email || !password) {
    return NextResponse.json({ message: 'email and password are required' }, { status: 400 })
  }

  const payload = await getPayload({ config })

  const existingByEmail = await payload.find({
    collection: 'users',
    depth: 0,
    limit: 1,
    where: {
      email: {
        equals: email,
      },
    },
  })

  const existingUser = existingByEmail.docs[0]

  if (!existingUser || !existingUser.roles?.includes('admin')) {
    return NextResponse.json({ message: 'No admin user found with that email.' }, { status: 404 })
  }

  const user = await payload.update({
    collection: 'users',
    id: existingUser.id,
    data: {
      // Also clear any lockout from prior failed attempts, since a reset
      // password alone wouldn't let a locked account log in again.
      lockUntil: null,
      loginAttempts: 0,
      password,
    },
  })

  return NextResponse.json({ email: user.email, id: user.id })
}
