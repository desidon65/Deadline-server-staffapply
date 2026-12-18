import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { adminUsers } from '../db/schema.ts';

export interface AdminRecord {
  id: number;
  uid: string | null;
  email: string;
  displayName: string;
  role: string;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  adminRecord?: AdminRecord;
}

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email || decoded.email_verified !== true) {
      res.status(403).json({ error: 'Forbidden: A verified email address is required.' });
      return;
    }

    const normalizedEmail = decoded.email.trim().toLowerCase();
    const matchedAdmins = await db
      .select()
      .from(adminUsers)
      .where(sql`lower(${adminUsers.email}) = ${normalizedEmail}`)
      .limit(1);

    const admin = matchedAdmins[0];
    if (!admin || !admin.isActive) {
      res.status(403).json({
        error: 'Forbidden: Your account is not authorized to access the Deadline | Indian Admin Dashboard.',
      });
      return;
    }

    await db
      .update(adminUsers)
      .set({
        uid: decoded.uid,
        displayName:
          typeof decoded.name === 'string' && decoded.name.trim()
            ? decoded.name.trim()
            : admin.displayName || normalizedEmail.split('@')[0],
        lastLoginAt: new Date(),
      })
      .where(eq(adminUsers.id, admin.id));

    req.user = decoded;
    req.adminRecord = admin;
    next();
  } catch (error) {
    console.error('Admin verification error:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired authentication token' });
  }
};
