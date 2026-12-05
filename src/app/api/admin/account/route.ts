import { NextResponse } from 'next/server';
import { getIronSession } from 'iron-session';
import { cookies } from 'next/headers';
import { sessionOptions } from '@/lib/session';
import { adminDb, adminAuth } from '@/lib/firebase-admin';
import { hashPassword, verifyPassword } from '@/lib/auth-crypto';
import { users as mockUsers } from '@/lib/data';

export async function PATCH(request: Request) {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession(cookieStore, sessionOptions);

    if (!session.user || session.user.role !== 'SuperAdmin') {
      return NextResponse.json({ error: 'No autorizado. Solo SuperAdmin.' }, { status: 403 });
    }

    const body = await request.json();
    const rawName = typeof body.name === 'string' ? body.name.trim() : undefined;
    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : undefined;
    const rawNotificationEmail =
      typeof body.notificationEmail === 'string' ? body.notificationEmail.trim().toLowerCase() : undefined;
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (rawEmail !== undefined && !emailRegex.test(rawEmail)) {
      return NextResponse.json({ error: 'El correo de acceso no es válido.' }, { status: 400 });
    }
    if (rawNotificationEmail !== undefined && rawNotificationEmail !== '' && !emailRegex.test(rawNotificationEmail)) {
      return NextResponse.json({ error: 'El correo de notificaciones no es válido.' }, { status: 400 });
    }

    const userId = session.user.id || 'user-admin';

    let storedSecret: string | undefined;
    if (adminDb) {
      const existingDoc = await adminDb.collection('users').doc(userId).get();
      if (existingDoc.exists) {
        const data = existingDoc.data();
        storedSecret = data?.passwordHash || data?.password;
      }
    }
    if (!storedSecret) {
      const fallbackAdmin = mockUsers.find((u) => u.id === userId || u.role === 'SuperAdmin');
      storedSecret = fallbackAdmin?.password;
    }

    let updatedPasswordHash: string | undefined;
    if (newPassword.trim().length > 0) {
      if (newPassword.trim().length < 6) {
        return NextResponse.json(
          { error: 'La nueva contraseña debe tener al menos 6 caracteres.' },
          { status: 400 }
        );
      }
      if (!currentPassword || !verifyPassword(currentPassword, storedSecret)) {
        return NextResponse.json(
          { error: 'La contraseña actual es incorrecta.' },
          { status: 400 }
        );
      }
      updatedPasswordHash = hashPassword(newPassword.trim());
    }

    if (rawEmail && rawEmail !== session.user.email?.toLowerCase() && adminDb) {
      const dupSnap = await adminDb.collection('users').where('email', '==', rawEmail).get();
      const conflict = dupSnap.docs.find((d) => d.id !== userId);
      if (conflict) {
        return NextResponse.json(
          { error: 'Ese correo ya está en uso por otra cuenta.' },
          { status: 409 }
        );
      }
    }

    const firestoreUpdates: Record<string, any> = {
      role: 'SuperAdmin',
      updatedAt: new Date().toISOString(),
    };
    if (rawName) {
      firestoreUpdates.name = rawName;
      session.user.name = rawName;
    }
    if (rawEmail) {
      firestoreUpdates.email = rawEmail;
      session.user.email = rawEmail;
    }
    if (rawNotificationEmail !== undefined) {
      const resolvedNotif = rawNotificationEmail || rawEmail || session.user.email;
      firestoreUpdates.notificationEmail = resolvedNotif;
      session.user.notificationEmail = resolvedNotif;
    }
    if (updatedPasswordHash) {
      firestoreUpdates.passwordHash = updatedPasswordHash;
    }

    if (adminDb) {
      await adminDb.collection('users').doc(userId).set(firestoreUpdates, { merge: true });
    }

    if (adminAuth && (rawEmail || updatedPasswordHash || rawName)) {
      try {
        const authUpdates: Record<string, any> = {};
        if (rawName) authUpdates.displayName = rawName;
        if (rawEmail) authUpdates.email = rawEmail;
        if (newPassword.trim().length >= 6) authUpdates.password = newPassword.trim();
        await adminAuth.updateUser(userId, authUpdates);
      } catch (authErr: any) {
        console.warn('Admin Firebase Auth sync skipped:', authErr?.message || authErr);
      }
    }

    await session.save();

    return NextResponse.json({
      success: true,
      user: session.user,
      message: 'Cuenta de administrador actualizada correctamente.',
    });
  } catch (error: any) {
    console.error('Error updating admin account:', error);
    return NextResponse.json(
      { error: error?.message || 'Error interno al actualizar la cuenta.' },
      { status: 500 }
    );
  }
}
