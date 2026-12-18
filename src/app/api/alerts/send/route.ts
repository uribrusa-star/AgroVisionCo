import { NextResponse } from 'next/server';
import { adminMessaging, adminDb } from '@/lib/firebase-admin';
import { getIronSession } from 'iron-session';
import { cookies } from 'next/headers';
import { sessionOptions } from '@/lib/session';

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession(cookieStore, sessionOptions);
    if (!session.user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const body = await req.json();
    const { title, body: messageBody, severity, targetRoles, targetUserId, targetUserIds } = body;

    if (!title || !messageBody) {
      return NextResponse.json({ error: 'Falta título o mensaje' }, { status: 400 });
    }

    let allTokens: string[] = [];
    const targetUsersMap = new Map<string, string>(); // userId -> establishmentId

    const registerTargetUser = (docId: string, userData: FirebaseFirestore.DocumentData | undefined) => {
      if (userData?.fcmTokens && Array.isArray(userData.fcmTokens)) {
        allTokens = allTokens.concat(userData.fcmTokens);
      }
      const estId = (typeof userData?.establishmentId === 'string' && userData.establishmentId.trim())
        ? userData.establishmentId.trim()
        : 'main';
      targetUsersMap.set(docId, estId);
    };

    if (targetUserId) {
      // Enviar a un usuario individual (por ID o por email)
      const userDoc = await adminDb.collection('users').doc(targetUserId).get();
      if (userDoc.exists) {
        registerTargetUser(userDoc.id, userDoc.data());
      } else {
        const userByEmail = await adminDb.collection('users').where('email', '==', targetUserId).get();
        if (!userByEmail.empty) {
          const docSnap = userByEmail.docs[0];
          registerTargetUser(docSnap.id, docSnap.data());
        }
      }
    } else if (targetUserIds && Array.isArray(targetUserIds) && targetUserIds.length > 0) {
      // Enviar a múltiples usuarios específicos (en lotes de 30 por límite de 'in' en Firestore)
      const uniqueIds = Array.from(new Set(targetUserIds.filter((id: any) => typeof id === 'string' && id.trim())));
      for (let i = 0; i < uniqueIds.length; i += 30) {
        const chunk = uniqueIds.slice(i, i + 30);
        const usersSnapshot = await adminDb.collection('users').where('__name__', 'in', chunk).get();
        usersSnapshot.forEach((doc) => {
          registerTargetUser(doc.id, doc.data());
        });
      }
    } else {
      // Broadcast masivo según roles
      const rolesToTarget = targetRoles || ['Productor', 'Ingeniero Agronomo', 'Encargado'];
      const usersSnapshot = await adminDb.collection('users').where('role', 'in', rolesToTarget).get();
      
      usersSnapshot.forEach((doc) => {
        registerTargetUser(doc.id, doc.data());
      });
    }

    const targetUsersList = Array.from(targetUsersMap.entries()).map(([userId, establishmentId]) => ({
      userId,
      establishmentId,
    }));

    // Guardar notificación en la base de datos interna para cada usuario (con establishmentId para multi-tenant y campanita)
    if (adminDb && targetUsersList.length > 0) {
      const createdAt = new Date().toISOString();
      for (let i = 0; i < targetUsersList.length; i += 400) {
        const chunk = targetUsersList.slice(i, i + 400);
        const batch = adminDb.batch();
        chunk.forEach(({ userId, establishmentId }) => {
          const newNotifRef = adminDb.collection('notifications').doc();
          batch.set(newNotifRef, {
            userId,
            establishmentId,
            title,
            body: messageBody,
            severity: severity || 'info',
            createdAt,
            read: false
          });
        });
        await batch.commit().catch(e => console.error("Error guardando notificaciones en db:", e));
      }
    }

    allTokens = Array.from(new Set(allTokens.filter(t => typeof t === 'string' && t.trim().length > 0)));

    if (allTokens.length === 0) {
      return NextResponse.json({
        success: true,
        count: targetUsersList.length,
        usersCount: targetUsersList.length,
        successCount: 0,
        failureCount: 0,
        message: 'Notificaciones guardadas en la bandeja. No hay dispositivos con token FCM activo registrados.'
      }, { status: 200 });
    }

    let successCount = 0;
    let failureCount = 0;
    let responses: any[] = [];

    try {
      if (adminMessaging) {
        // Enviamos mensaje data-only para que el Service Worker (worker/index.ts) muestre UNA sola notificación
        // con el ícono de AgroVista y tag anti-duplicados (evita la doble notificación del SDK de FCM en Android).
        const notifTag = `agrovista-${Date.now()}`;
        const message = {
          data: {
            title: String(title),
            body: String(messageBody),
            severity: String(severity || 'info'),
            tag: notifTag,
            url: '/dashboard',
          },
          tokens: allTokens,
        };

        const response = await adminMessaging.sendEachForMulticast(message);
        successCount = response.successCount;
        failureCount = response.failureCount;
        responses = response.responses;
      }
    } catch (pushErr: any) {
      console.error('Error enviando push vía FCM:', pushErr);
    }
    
    return NextResponse.json({
      success: true,
      count: targetUsersList.length,
      usersCount: targetUsersList.length,
      successCount,
      failureCount,
      responses
    });

  } catch (error: any) {
    console.error('Error en ruta de alertas:', error);
    return NextResponse.json({ error: error.message || 'Error interno del servidor' }, { status: 500 });
  }
}
