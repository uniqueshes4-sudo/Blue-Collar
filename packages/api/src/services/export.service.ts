/**
 * GDPR data export & erasure service (#777)
 *
 * On-chain data (Stellar/Soroban) cannot be erased by design — this is
 * documented in the onChainNote field and user-facing privacy policy.
 */
import { db } from '../db.js'

export interface UserDataExport {
  account: Record<string, unknown>
  workers: Record<string, unknown>[]
  reviews: Record<string, unknown>[]
  bookmarks: Record<string, unknown>[]
  auditLogs: Record<string, unknown>[]
  onChainNote: string
}

const ON_CHAIN_NOTE =
  'On-chain data anchored to Stellar/Soroban (worker hashes, reputation, staking) ' +
  'is immutable by design and cannot be erased. Only off-chain PII is included here.'

export async function buildUserExport(userId: string): Promise<UserDataExport> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      bio: true,
      role: true,
      verified: true,
      walletAddress: true,
      createdAt: true,
      updatedAt: true,
      workers: {
        where: { deletedAt: null },
        select: {
          id: true, name: true, bio: true, email: true, phone: true,
          isActive: true, isVerified: true,
          category: { select: { name: true } },
          createdAt: true,
        },
      },
      authoredReviews: {
        select: { id: true, workerId: true, rating: true, body: true, createdAt: true },
      },
      bookmarks: { select: { workerId: true, createdAt: true } },
      auditLogs: {
        select: { id: true, action: true, resource: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 500,
      },
    },
  })

  return {
    account: {
      id: user.id, email: user.email, firstName: user.firstName,
      lastName: user.lastName, phone: user.phone, bio: user.bio,
      role: user.role, verified: user.verified, walletAddress: user.walletAddress,
      createdAt: user.createdAt.toISOString(), updatedAt: user.updatedAt.toISOString(),
    },
    workers: user.workers.map((w) => ({
      id: w.id, name: w.name, bio: w.bio, email: w.email, phone: w.phone,
      isActive: w.isActive, isVerified: w.isVerified,
      category: w.category.name, createdAt: w.createdAt.toISOString(),
    })),
    reviews: user.authoredReviews.map((r) => ({
      id: r.id, workerId: r.workerId, rating: r.rating,
      body: r.body, createdAt: r.createdAt.toISOString(),
    })),
    bookmarks: user.bookmarks.map((b) => ({
      workerId: b.workerId, createdAt: b.createdAt.toISOString(),
    })),
    auditLogs: user.auditLogs.map((l) => ({
      id: l.id, action: l.action, resource: l.resource,
      createdAt: l.createdAt.toISOString(),
    })),
    onChainNote: ON_CHAIN_NOTE,
  }
}

/**
 * Erase all off-chain PII for a user (GDPR right to erasure).
 * Soft-deletes the user record and anonymises identifying fields.
 * Associated worker listings are soft-deleted so on-chain refs remain valid.
 */
export async function eraseUserData(userId: string): Promise<void> {
  const now = new Date()
  await db.$transaction([
    db.user.update({
      where: { id: userId },
      data: {
        email: `deleted_${userId}@deleted.invalid`,
        firstName: 'Deleted',
        lastName: 'User',
        phone: null, bio: null, avatar: null, walletAddress: null,
        googleId: null, password: null,
        verificationToken: null, resetToken: null,
        twoFactorSecret: null, twoFactorBackupCodes: [],
        deletedAt: now,
      },
    }),
    db.worker.updateMany({
      where: { curatorId: userId, deletedAt: null },
      data: { deletedAt: now, isActive: false },
    }),
  ])
}
