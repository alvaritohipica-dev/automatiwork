/**
 * Envío de correo con Resend (API HTTP). Sin dependencias extra.
 *
 * En desarrollo, si no hay clave de Resend, el enlace se muestra SOLO en la
 * consola del servidor (nunca en producción: allí la clave es obligatoria).
 */
import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { isProduction, serverEnv } from "@/server/env";
import type { AuthMailer } from "@/server/auth/options";
import { passwordResetEmail, signUpAttemptEmail, verificationEmail, type EmailContent } from "./templates";

async function send(to: string, content: EmailContent, devLink: string): Promise<void> {
  const env = serverEnv();
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    if (isProduction) throw new Error("Correo no configurado");
    // Solo desarrollo y pruebas automáticas: guarda el correo en una carpeta.
    const outbox = process.env.DEV_MAIL_DIR;
    if (outbox) {
      await mkdir(outbox, { recursive: true });
      const file = path.join(outbox, `${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
      await writeFile(file, JSON.stringify({ to, subject: content.subject, link: devLink }));
      return;
    }
    console.info(`[correo de desarrollo] "${content.subject}" → enlace: ${devLink}`);
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject: content.subject, html: content.html, text: content.text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    // No se registra el destinatario ni el contenido (datos personales).
    console.error(`Fallo al enviar correo: HTTP ${res.status}`);
    throw new Error("No se pudo enviar el correo");
  }
}

export const mailer: AuthMailer = {
  sendVerification: (to, link) => send(to, verificationEmail(link), link),
  sendPasswordReset: (to, link) => send(to, passwordResetEmail(link), link),
  sendSignUpAttemptOnExisting: (to, link) => send(to, signUpAttemptEmail(link), link),
};
