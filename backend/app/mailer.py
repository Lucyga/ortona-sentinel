"""SMTP email sender for Magic Link authentication."""

from email.message import EmailMessage
import smtplib
import ssl

from app.config import settings


def send_magic_link_email(to_email: str, magic_link: str) -> bool:
    """
    Send the Magic Link email via SMTP if SMTP_HOST is configured.
    Returns True if sent via SMTP, False if running in local fallback mode.
    """
    if not settings.SMTP_HOST.strip():
        return False

    msg = EmailMessage()
    msg["Subject"] = "Accedi a Ortona Strade — Il tuo Magic Link"
    msg["From"] = settings.SMTP_FROM
    msg["To"] = to_email

    text_body = (
        "Ciao,\n\n"
        "Clicca sul link qui sotto per accedere a Ortona Strade (valido per 15 minuti):\n\n"
        f"{magic_link}\n\n"
        "Se non hai richiesto tu l'accesso, puoi ignorare questa email.\n"
    )
    html_body = f"""
    <html>
      <body style="font-family: system-ui, -apple-system, sans-serif; background:#0f172a; color:#f8fafc; padding:24px;">
        <div style="max-width:480px; margin:0 auto; background:#1e293b; border-radius:16px; padding:24px;">
          <h2 style="margin-top:0; color:#10b981;">Ortona Strade</h2>
          <p>Clicca sul pulsante qui sotto per accedere al tuo account (il link scade tra 15 minuti):</p>
          <p style="margin:24px 0;">
            <a href="{magic_link}" style="display:inline-block; background:#10b981; color:#020617; font-weight:700; text-decoration:none; padding:12px 20px; border-radius:10px;">
              Accedi a Ortona Strade
            </a>
          </p>
          <p style="font-size:12px; color:#94a3b8;">Se il pulsante non funziona, copia questo indirizzo nel browser:<br/>{magic_link}</p>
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
