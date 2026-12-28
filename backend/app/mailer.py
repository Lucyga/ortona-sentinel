"""SMTP email sender for Magic Link + 6-digit PIN authentication."""

from email.message import EmailMessage
import smtplib
import ssl

from app.config import settings


def send_magic_link_email(to_email: str, magic_link: str, pin_code: str) -> bool:
    """
    Send the Magic Link and 6-digit PIN email via SMTP if SMTP_HOST is configured.
    Returns True if sent via SMTP, False if running in local fallback mode.
    """
    if not settings.SMTP_HOST.strip():
        return False

    msg = EmailMessage()
    msg["Subject"] = f"Ortona Strade — Codice {pin_code} o Magic Link"
    msg["From"] = settings.SMTP_FROM
    msg["To"] = to_email

    text_body = (
        "Ciao,\n\n"
        f"Il tuo codice temporaneo per accedere a Ortona Strade è: {pin_code}\n"
        "(valido per 15 minuti — inseriscilo direttamente nell'app)\n\n"
        "In alternativa, puoi cliccare questo link:\n"
        f"{magic_link}\n\n"
        "Se non hai richiesto tu l'accesso, puoi ignorare questa email.\n"
    )
    html_body = f"""
    <html>
      <body style="font-family: system-ui, -apple-system, sans-serif; background:#0f172a; color:#f8fafc; padding:24px;">
        <div style="max-width:480px; margin:0 auto; background:#1e293b; border-radius:16px; padding:24px;">
          <h2 style="margin-top:0; color:#10b981;">Ortona Strade</h2>
          <p>Inserisci questo <strong>codice temporaneo a 6 cifre</strong> direttamente nell&apos;app (valido 15 minuti):</p>
          <div style="margin:20px 0; text-align:center; background:#0f172a; border-radius:12px; padding:16px; font-size:28px; font-weight:800; letter-spacing:8px; color:#34d399;">
            {pin_code}
          </div>
          <p style="font-size:14px; color:#cbd5e1;">Oppure accedi con un clic dal browser:</p>
          <p style="margin:18px 0;">
            <a href="{magic_link}" style="display:inline-block; background:#10b981; color:#020617; font-weight:700; text-decoration:none; padding:12px 20px; border-radius:10px;">
              Accedi con Magic Link
            </a>
          </p>
          <p style="font-size:12px; color:#94a3b8;">Se non hai richiesto tu l&apos;accesso, ignora questa email.</p>
        </div>
      </body>
    </html>
    """
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    if settings.SMTP_TLS:
        context = ssl.create_default_context()
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
            server.starttls(context=context)
            if settings.SMTP_USER:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
    else:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
            if settings.SMTP_USER:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)

    return True
