import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyCX1Hw-Gc55AbsBNbap6M9WcUyChmLopV4",
  authDomain: "incluarte-b8987.firebaseapp.com",
  projectId: "incluarte-b8987",
  storageBucket: "incluarte-b8987.firebasestorage.app",
  messagingSenderId: "998210568779",
  appId: "1:998210568779:web:85276036a2256e6cb803ce",
  measurementId: "G-CE1RZVZ3N3"
};

const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    try {
      return initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
    } catch {
      return getFirestore(app);
    }
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
auth.languageCode = 'pt';
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  const rawLower = errInfo.error.toLowerCase();
  if (path?.startsWith('stores/') && operationType === OperationType.GET) {
    throw new Error('Não foi possível verificar o nome da loja. Tenta novamente.');
  }
  if (rawLower.includes('permission-denied') || rawLower.includes('missing or insufficient permissions')) {
    throw new Error('Não tens permissão para concluir esta acção. Verifica a tua sessão e tenta novamente.');
  }
  if (rawLower.includes('unavailable') || rawLower.includes('offline') || rawLower.includes('network')) {
    throw new Error('Sem ligação ao servidor. Verifica a tua internet e tenta novamente.');
  }
  throw new Error('Ocorreu um erro ao processar o pedido. Tenta novamente.');
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Verifique a configuração do Firebase: o cliente está offline.');
      return false;
    }
    return true;
  }
}

