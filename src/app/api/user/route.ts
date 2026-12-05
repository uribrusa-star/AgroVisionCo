import { NextResponse } from 'next/server';
import { getIronSession } from 'iron-session';
import { cookies } from 'next/headers';
import { sessionOptions } from '@/lib/session';
import { adminDb, adminAuth } from '@/lib/firebase-admin';
import { hashPassword } from '@/lib/auth-crypto';

export async function GET() {
  const cookieStore = await cookies();
  const session = await getIronSession(cookieStore, sessionOptions);

  if (!session.user) {
    return NextResponse.json({ user: null, firebaseToken: null });
  }

  let firebaseToken: string | null = null;
  try {
    if (adminAuth && session.user.id) {
      firebaseToken = await adminAuth.createCustomToken(session.user.id);
    }
  } catch (err) {
    console.warn('Could not refresh custom Firebase token on GET /api/user:', err);
  }

  return NextResponse.json({ user: session.user, firebaseToken });
}

export async function PATCH(request: Request) {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession(cookieStore, sessionOptions);

    if (!session.user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const updates = await request.json();

    // Actualizar solo campos livianos en la cookie de Iron Session (evita superar el límite de headers de Nginx)
    if (updates.name !== undefined) session.user.name = updates.name;
    if (updates.establishmentId !== undefined && !session.user.establishmentId) {
      session.user.establishmentId = updates.establishmentId;
    }
    if (updates.notificationEmail !== undefined) session.user.notificationEmail = updates.notificationEmail;
    if (typeof updates.avatar === 'string' && updates.avatar.length < 300) {
      session.user.avatar = updates.avatar;
    }

    await session.save();

    // Sincronizar en Firestore a través de adminDb si está disponible
    if (adminDb && session.user.id) {
      try {
        const firestoreUpdates: Record<string, any> = {
          updatedAt: new Date().toISOString()
        };
        if (updates.name !== undefined) firestoreUpdates.name = updates.name;
        if (updates.phone !== undefined) firestoreUpdates.phone = updates.phone;
        if (updates.dni !== undefined) firestoreUpdates.dni = updates.dni;
        if (updates.establishmentId !== undefined) firestoreUpdates.establishmentId = updates.establishmentId;
        if (updates.notificationEmail !== undefined) firestoreUpdates.notificationEmail = updates.notificationEmail;
        if (updates.avatar !== undefined) firestoreUpdates.avatar = updates.avatar;
        if (updates.bottomNavEnabled !== undefined) firestoreUpdates.bottomNavEnabled = updates.bottomNavEnabled;
        if (updates.bottomNavItems !== undefined) firestoreUpdates.bottomNavItems = updates.bottomNavItems;
        if (typeof updates.password === 'string' && updates.password.trim().length >= 6) {
          firestoreUpdates.passwordHash = hashPassword(updates.password.trim());
          firestoreUpdates.password = updates.password.trim();
        }

        await adminDb.collection('users').doc(session.user.id).set(firestoreUpdates, { merge: true });

        // Si es el productor, asegurar persistencia en el ID canónico 'user-productor'
        if (session.user.id === 'user-productor' || session.user.role === 'Productor') {
          await adminDb.collection('users').doc('user-productor').set(firestoreUpdates, { merge: true }).catch(() => {});
        }
      } catch (dbErr) {
        console.warn('Warning syncing session user patch to adminDb:', dbErr);
      }
    }

    return NextResponse.json({ success: true, user: session.user });
  } catch (error) {
    console.error('Error updating session user:', error);
    return NextResponse.json({ error: 'Error al actualizar usuario' }, { status: 500 });
  }
}
