export interface MappedAuthError {
  message: string;
  unverified?: boolean;
  googleOnly?: boolean;
  code: string;
}

export function mapFirebaseAuthError(err: unknown): MappedAuthError {
  const msg = err instanceof Error ? err.message : String(err);
  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
      ? err.code
      : msg;
  const code = rawCode.toLowerCase();

  if (msg === 'AUTH_EMAIL_NOT_VERIFIED') {
    return {
      code: 'AUTH_EMAIL_NOT_VERIFIED',
      unverified: true,
      message:
        'O teu email ainda não foi verificado. Confirma o link enviado para a tua caixa de entrada (ou pasta Spam), ou entra com o teu Gmail abaixo.',
    };
  }

  if (
    msg === 'AUTH_GOOGLE_ONLY_ACCOUNT' ||
    code.includes('auth/account-exists-with-different-credential')
  ) {
    return {
      code: 'AUTH_GOOGLE_ONLY_ACCOUNT',
      googleOnly: true,
      message:
        'Esta conta foi criada com Google. Usa o botão Entrar com Gmail ou define uma palavra-passe em Esqueci a palavra-passe.',
    };
  }

  if (code.includes('auth/operation-not-allowed')) {
    return {
      code: 'auth/operation-not-allowed',
      message:
        'O provedor Email/Palavra-passe precisa de ser activado na Consola Firebase (Authentication → Sign-in method → Email/Password). Enquanto isso, usa o botão "Entrar com Gmail".',
    };
  }

  if (code.includes('auth/unauthorized-domain')) {
    const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'este domínio';
    return {
      code: 'auth/unauthorized-domain',
      message: `O domínio "${currentHost}" ainda não está autorizado no Firebase Authentication. Abre o site no domínio oficial ou adiciona "${currentHost}" em Authentication → Settings → Authorized domains.`,
    };
  }

  if (
    code.includes('auth/invalid-credential') ||
    code.includes('auth/wrong-password') ||
    code.includes('auth/user-not-found')
  ) {
    return {
      code: 'auth/invalid-credential',
      message: 'Email ou palavra-passe incorrectos. Verifica os dados e tenta novamente.',
    };
  }

  if (code.includes('auth/invalid-email') || code.includes('auth/missing-email')) {
    return {
      code: 'auth/invalid-email',
      message: 'Endereço de email inválido. Verifica se escreveste o email correctamente.',
    };
  }

  if (code.includes('auth/missing-password')) {
    return {
      code: 'auth/missing-password',
      message: 'Introduz a tua palavra-passe para continuar.',
    };
  }

  if (code.includes('auth/weak-password')) {
    return {
      code: 'auth/weak-password',
      message: 'A palavra-passe deve ter pelo menos 6 caracteres.',
    };
  }

  if (code.includes('auth/email-already-in-use')) {
    return {
      code: 'auth/email-already-in-use',
      message:
        'Este email já tem conta. Muda para "Já tenho conta" para entrar ou usa o botão Gmail abaixo.',
    };
  }

  if (code.includes('auth/user-disabled')) {
    return {
      code: 'auth/user-disabled',
      message: 'Esta conta foi desactivada. Contacta o suporte do MEGABAZZAR para mais informações.',
    };
  }

  if (code.includes('auth/too-many-requests') || code.includes('auth/quota-exceeded')) {
    return {
      code: 'auth/too-many-requests',
      message:
        'Muitas tentativas seguidas. Aguarda alguns minutos ou entra directamente com Gmail.',
    };
  }

  if (code.includes('auth/network-request-failed')) {
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    return {
      code: 'auth/network-request-failed',
      message: isOffline
        ? 'Sem ligação à internet neste dispositivo. Liga-te à rede e tenta novamente.'
        : 'Falha de rede ao contactar o serviço de autenticação. Verifica a tua ligação, desactiva temporariamente bloqueadores de anúncios/VPN e tenta novamente.',
    };
  }

  if (code.includes('auth/popup-blocked')) {
    return {
      code: 'auth/popup-blocked',
      message:
        'O navegador bloqueou a janela do Gmail/Google. Permite pop-ups para este site e tenta novamente.',
    };
  }

  if (
    code.includes('auth/popup-closed-by-user') ||
    code.includes('auth/cancelled-popup-request')
  ) {
    return {
      code: 'auth/popup-closed-by-user',
      message: 'A janela de acesso com Gmail foi fechada antes de concluir.',
    };
  }

  if (code.includes('auth/operation-not-supported-in-this-environment')) {
    return {
      code: 'auth/operation-not-supported-in-this-environment',
      message:
        'Este navegador não permite login por popup neste contexto (ex.: janela privada restrita ou iframe). Abre o site directamente no navegador ou usa Email e palavra-passe.',
    };
  }

  if (code.includes('auth/web-storage-unsupported')) {
    return {
      code: 'auth/web-storage-unsupported',
      message:
        'Os cookies ou o armazenamento local do navegador estão bloqueados. Activa-os nas definições e tenta novamente.',
    };
  }

  if (
    code.includes('auth/invalid-api-key') ||
    code.includes('auth/api-key-not-valid') ||
    code.includes('auth/app-not-authorized')
  ) {
    return {
      code: 'auth/invalid-api-key',
      message:
        'Configuração de autenticação inválida no servidor Firebase. Contacta o administrador da plataforma.',
    };
  }

  if (code.includes('auth/internal-error')) {
    return {
      code: 'auth/internal-error',
      message:
        'Ocorreu um erro interno no serviço de autenticação. Actualiza a página e tenta novamente.',
    };
  }

  return {
    code: rawCode || 'unknown',
    message: 'Não foi possível concluir o acesso. Tenta novamente ou entra com Gmail.',
  };
}
