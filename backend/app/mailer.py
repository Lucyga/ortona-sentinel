"""SMTP email sender for Magic Link + 6-digit PIN authentication with diagnostic error codes."""

from email.message import EmailMessage
import smtplib
import socket
import ssl

from app.config import settings


class SmtpDeliveryError(Exception):
    def __init__(self, code: str, hint: str, raw: Exception):
        self.code = code
        self.hint = hint
        self.raw = raw
        super().__init__(f"[{code}] {hint}: {raw}")


def send_magic_link_email(to_email: str, magic_link: str, pin_code: str) -> bool:
    """
    Send the Magic Link and 6-digit PIN email via SMTP if SMTP_HOST is configured.
    Returns True if sent via SMTP, False if running in local fallback mode.
    Raises SmtpDeliveryError with a diagnostic code on failure.
    """
    host = settings.SMTP_HOST.strip()
    if not host:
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

    port = settings.SMTP_PORT
    user = settings.SMTP_USER.strip()
    password = settings.SMTP_PASSWORD

    try:
        if port == 465:
            context = ssl.create_default_context()
            with smtplib.SMTP_SSL(host, port, context=context, timeout=15) as server:
                if user:
                    server.login(user, password)
                server.send_message(msg)
        elif settings.SMTP_TLS:
            context = ssl.create_default_context()
            with smtplib.SMTP(host, port, timeout=15) as server:
                server.ehlo()
                server.starttls(context=context)
                server.ehlo()
                if user:
                    server.login(user, password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=15) as server:
                if user:
                    server.login(user, password)
                server.send_message(msg)
    except smtplib.SMTPAuthenticationError as exc:
        raise SmtpDeliveryError(
            "SMTP_AUTH_FAILED",
            "Autenticazione rifiutata: verifica SMTP_USER e SMTP_PASSWORD (es. App Password).",
            exc,
        ) from exc
    except smtplib.SMTPSenderRefused as exc:
        raise SmtpDeliveryError(
            "SMTP_SENDER_REJECTED",
            "Mittente SMTP_FROM rifiutato dal server.",
            exc,
        ) from exc
    except smtplib.SMTPRecipientsRefused as exc:
        raise SmtpDeliveryError(
            "SMTP_RECIPIENT_REJECTED",
            "Indirizzo email destinatario rifiutato dal server SMTP.",
            exc,
        ) from exc
    except smtplib.SMTPServerDisconnected as exc:
        raise SmtpDeliveryError(
            "SMTP_DISCONNECTED",
            f"Connessione chiusa dal server su {host}:{port} (verifica porta 465 SSL vs 587 STARTTLS).",
            exc,
        ) from exc
    except (ssl.SSLError, smtplib.SMTPNotSupportedError) as exc:
        raise SmtpDeliveryError(
            "SMTP_TLS_ERROR",
            f"Errore TLS/SSL su {host}:{port} (verifica SMTP_PORT e SMTP_TLS).",
            exc,
        ) from exc
    except socket.gaierror as exc:
        raise SmtpDeliveryError(
            "SMTP_DNS_ERROR",
            f"Host SMTP_HOST '{host}' non raggiungibile o inesistente.",
            exc,
        ) from exc
    except (TimeoutError, socket.timeout) as exc:
        raise SmtpDeliveryError(
            "SMTP_TIMEOUT",
            f"Timeout connessione verso {host}:{port} (controlla porta o firewall).",
            exc,
        ) from exc
    except ConnectionRefusedError as exc:
        raise SmtpDeliveryError(
            "SMTP_CONN_REFUSED",
            f"Connessione rifiutata da {host}:{port}.",
            exc,
        ) from exc
    except Exception as exc:
        raise SmtpDeliveryError(
            "SMTP_UNKNOWN",
            f"Errore SMTP imprevisto ({type(exc).__name__}).",
            exc,
        ) from exc

    return True
