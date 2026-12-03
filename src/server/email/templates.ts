/**
 * Plantillas de correo (HTML sencillo + texto plano). Sin imágenes remotas ni
 * seguimiento. Los enlaces llevan a páginas que piden pulsar un botón.
 */

export type EmailContent = { subject: string; html: string; text: string };

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function layout(title: string, paragraphs: string[], button?: { label: string; href: string }, footer?: string) {
  const ps = paragraphs.map((p) => `<p style="margin:0 0 16px;line-height:1.5">${escapeHtml(p)}</p>`).join("");
  const btn = button
    ? `<p style="margin:24px 0"><a href="${escapeHtml(button.href)}" style="background:#0f766e;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">${escapeHtml(button.label)}</a></p>
       <p style="margin:0 0 16px;font-size:13px;color:#555;line-height:1.5">Si el botón no funciona, copia esta dirección en tu navegador:<br><span style="word-break:break-all">${escapeHtml(button.href)}</span></p>`
    : "";
  const foot = footer ? `<p style="margin:24px 0 0;font-size:13px;color:#555;line-height:1.5">${escapeHtml(footer)}</p>` : "";
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px">
<p style="margin:0 0 24px;font-weight:700;font-size:18px;color:#0f766e">AUTOMATIWORK</p>
<h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(title)}</h1>${ps}${btn}${foot}
</div></body></html>`;
}

export function verificationEmail(link: string): EmailContent {
  const title = "Confirma tu correo";
  const body = ["Gracias por registrarte en AUTOMATIWORK.", "Pulsa el botón para confirmar tu dirección de correo. El enlace caduca en 24 horas."];
  const footer = "Si no has creado ninguna cuenta, ignora este mensaje.";
  return {
    subject: "Confirma tu correo en AUTOMATIWORK",
    html: layout(title, body, { label: "Confirmar correo", href: link }, footer),
    text: `${title}\n\n${body.join("\n")}\n\n${link}\n\n${footer}`,
  };
}

export function passwordResetEmail(link: string): EmailContent {
  const title = "Restablece tu contraseña";
  const body = ["Hemos recibido una solicitud para cambiar la contraseña de tu cuenta.", "Pulsa el botón para elegir una nueva. El enlace caduca en 1 hora y solo sirve una vez."];
  const footer = "Si no lo has pedido tú, ignora este mensaje: tu contraseña no cambiará.";
  return {
    subject: "Restablece tu contraseña de AUTOMATIWORK",
    html: layout(title, body, { label: "Elegir nueva contraseña", href: link }, footer),
    text: `${title}\n\n${body.join("\n")}\n\n${link}\n\n${footer}`,
  };
}

export function signUpAttemptEmail(loginLink: string): EmailContent {
  const title = "Ya tienes una cuenta";
  const body = [
    "Alguien (quizá tú) ha intentado registrarse en AUTOMATIWORK con este correo, pero ya tienes una cuenta.",
    "Si has olvidado la contraseña, puedes restablecerla desde la página de acceso.",
  ];
  const footer = "Si no has sido tú, no tienes que hacer nada.";
  return {
    subject: "Intento de registro en AUTOMATIWORK",
    html: layout(title, body, { label: "Ir a la página de acceso", href: loginLink }, footer),
    text: `${title}\n\n${body.join("\n")}\n\n${loginLink}\n\n${footer}`,
  };
}
