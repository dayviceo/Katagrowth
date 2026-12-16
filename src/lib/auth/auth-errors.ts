/**
 * auth-errors - traduz erros do Supabase Auth para mensagens especificas
 * e uteis (diagnostico 2026-12-16: o funcionario recebeu so "Nao foi
 * possivel criar a conta" e ninguem soube o motivo). Puro e testavel:
 * recebe mensagem/codigo do provedor, devolve codigo estavel + texto
 * em portugues + proxima acao. Nunca devolve a mensagem crua em ingles
 * como texto principal; o generico so aparece quando nao da para saber.
 */

export type AuthErrorCode =
  | "email_exists"
  | "email_rate_limit"
  | "weak_password"
  | "email_not_confirmed"
  | "invalid_credentials"
  | "provider_disabled"
  | "signup_disabled"
  | "invalid_email"
  | "same_password"
  | "otp_expired"
  | "network"
  | "unknown";

export interface MappedAuthError {
  code: AuthErrorCode;
  /** Mensagem para a pessoa, ja com a proxima acao. */
  message: string;
  /** true quando reenviar e-mail de confirmacao resolve. */
  canResendConfirmation: boolean;
}

interface AuthErrorLike {
  message?: string | null;
  code?: string | null;
  status?: number | null;
}

const RULES: { code: AuthErrorCode; test: RegExp; message: string; canResendConfirmation?: boolean }[] = [
  {
    code: "email_exists",
    test: /already (registered|exists)|user already|email.*already|already been registered/i,
    message:
      "Ja existe uma conta com esse e-mail. Entre pelo login com a sua senha — ou use \"Esqueci minha senha\" se nao lembrar. Nao precisa criar outra conta.",
  },
  {
    code: "email_rate_limit",
    test: /rate limit|too many|over_email_send_rate_limit|email.*limit|429/i,
    message:
      "Muitas tentativas de e-mail em pouco tempo e o envio foi pausado por alguns minutos. Aguarde um pouco e tente de novo; se ja criou a conta, tente entrar pelo login.",
    canResendConfirmation: true,
  },
  {
    code: "weak_password",
    test: /password.*(weak|short|least|characters|strength)|weak_password/i,
    message: "Senha fraca ou curta demais. Use pelo menos 8 caracteres, misturando letras e numeros.",
  },
  {
    code: "email_not_confirmed",
    test: /email not confirmed|not confirmed|confirm your email/i,
    message:
      "Sua conta existe, mas o e-mail ainda nao foi confirmado. Abra o e-mail de confirmacao (confira spam/lixo eletronico) ou peca um novo envio abaixo.",
    canResendConfirmation: true,
  },
  {
    code: "invalid_credentials",
    test: /invalid login credentials|invalid credentials|wrong password/i,
    message:
      "E-mail ou senha nao conferem. Confira a digitacao; se criou a conta agora, talvez falte confirmar o e-mail antes de entrar.",
  },
  {
    code: "provider_disabled",
    test: /provider.*(disabled|not enabled)|unsupported provider|oauth.*disabled/i,
    message:
      "O login com Google ainda nao foi ligado neste restaurante. Entre com e-mail e senha por enquanto e avise o dono para ativar o Google.",
  },
  {
    code: "signup_disabled",
    test: /signups? (are )?disabled|signup.*not allowed/i,
    message:
      "A criacao de contas esta desligada no momento. Avise o dono do restaurante para liberar o cadastro de funcionarios.",
  },
  {
    code: "invalid_email",
    test: /invalid email|unable to validate email|email address.*invalid/i,
    message: "Esse e-mail nao parece valido. Confira se digitou o endereco completo, sem espacos.",
  },
  {
    code: "same_password",
    test: /same password|different from the old/i,
    message: "A senha nova precisa ser diferente da atual.",
  },
  {
    code: "otp_expired",
    test: /otp.*expired|token.*expired|link.*expired|expired.*link/i,
    message: "Esse link expirou. Peca um novo link e tente de novo.",
    canResendConfirmation: true,
  },
  {
    code: "network",
    test: /fetch failed|network|timeout|failed to fetch/i,
    message: "Falha de conexao ao falar com o servidor de contas. Confira sua internet e tente de novo.",
  },
];

export function mapAuthError(error: AuthErrorLike | string | null | undefined): MappedAuthError {
  const raw = typeof error === "string" ? error : `${error?.code ?? ""} ${error?.message ?? ""} ${error?.status ?? ""}`;
  for (const rule of RULES) {
    if (rule.test.test(raw)) {
      return { code: rule.code, message: rule.message, canResendConfirmation: rule.canResendConfirmation ?? false };
    }
  }
  return {
    code: "unknown",
    message:
      "Nao foi possivel concluir agora e o servidor nao disse o motivo. Tente de novo em instantes; se repetir, avise o dono do restaurante com o horario da tentativa.",
    canResendConfirmation: false,
  };
}
