/**
 * Privacy controller (#777)
 * GET  /api/privacy/export  — download all personal data as JSON
 * DELETE /api/privacy/account — erase off-chain PII and soft-delete account
 */
import type { Request, Response } from 'express'
import { buildUserExport, eraseUserData } from '../services/export.service.js'
import { log } from '../services/audit.service.js'

export async function exportMyData(req: Request, res: Response) {
  const userId = req.user?.id
  if (!userId) return res.status(401).json({ status: 'error', message: 'Unauthorized', code: 401 })

  await log({ userId, action: 'gdpr.export', resource: 'User', resourceId: userId, meta: { ip: req.ip } })

  try {
    const data = await buildUserExport(userId)
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Content-Disposition', `attachment; filename="bluecollar-data-${userId}.json"`)
    return res.json(data)
  } catch {
    return res.status(500).json({ status: 'error', message: 'Export failed', code: 500 })
  }
}

export async function deleteMyAccount(req: Request, res: Response) {
  const userId = req.user?.id
  if (!userId) return res.status(401).json({ status: 'error', message: 'Unauthorized', code: 401 })

  await log({ userId, action: 'gdpr.delete', resource: 'User', resourceId: userId, meta: { ip: req.ip } })

  try {
    await eraseUserData(userId)
    return res.json({ status: 'success', message: 'Account and off-chain data erased', code: 200 })
  } catch {
    return res.status(500).json({ status: 'error', message: 'Deletion failed', code: 500 })
  }
}
