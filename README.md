# Ortona Strade — Civic-Tech PWA per il Monitoraggio Stradale

**Ortona Strade** è una Progressive Web App (PWA) mobile-first, open-source e completamente self-hostable tramite **Docker Compose**, progettata per mappare lo stato del manto stradale del Comune di **Ortona (CH, Abruzzo)** e delle sue frazioni.

I cittadini possono segnalare buche, avvallamenti o dissesti con foto geolocalizzate (agganciate automaticamente al tratto stradale più vicino tramite **PostGIS**), confermare le segnalazioni altrui e seguire nel tempo i lavori di ripristino con confronti **Prima / Dopo**.

---

## Stack Tecnologico

- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS v4 + `vite-plugin-pwa` + **MapLibre GL JS**
- **Backend:** Python 3.12 + **FastAPI** (asincrono) + SQLAlchemy 2.0 + GeoAlchemy2 + Alembic
- **Database Geospaziale:** **PostgreSQL 16 + PostGIS 3.4** (`LineString` e `Point`, SRID 4326)
- **Privacy & Ottimizzazione Immagini:** `Pillow` (rimozione EXIF/GPS e compressione) + `OpenCV` (sfocatura volti e targhe)
- **Orchestrazione:** Docker Compose + Nginx reverse proxy

---

## Avvio Rapido in Locale

### 1. Configurazione ambiente (`.env`)
```bash
cp .env.example .env
```

Tutte le variabili configurabili nel file `.env`:

| Variabile | Default | Descrizione |
|---|---|---|
| `POSTGRES_USER` | `ortona` | Utente del database PostgreSQL |
| `POSTGRES_PASSWORD` | `ortona_secret` | Password del database PostgreSQL |
| `POSTGRES_DB` | `ortona_strade` | Nome del database PostGIS |
| `JWT_SECRET` | `change-this-super-secret-jwt-key-ortona-2026` | Chiave segreta per la firma dei token JWT (da cambiare in produzione) |
| `ADMIN_EMAIL` | `admin@comune.ortona.ch.it` | Email a cui viene assegnato automaticamente il ruolo `admin` al primo accesso |
| `APP_BASE_URL` | `http://localhost:8080` | URL pubblico dell'app (es. `https://strade.comune.ortona.ch.it`) usato nei Magic Link; se lasciato a `http://localhost:8080`, il backend usa automaticamente l'`Origin` della richiesta |
| `SMTP_HOST` | *(vuoto)* | Host del server SMTP per inviare email con Magic Link e PIN a 6 cifre. Se lasciato vuoto, attiva la modalità fallback locale (mostra link e PIN nell'UI e nei log) |
| `SMTP_PORT` | `587` | Porta SMTP (es. `587` con STARTTLS) |
| `SMTP_USER` | *(vuoto)* | Username/email per l'autenticazione SMTP |
| `SMTP_PASSWORD` | *(vuoto)* | Password o App Password SMTP |
| `SMTP_FROM` | `Ortona Strade <noreply@comune.ortona.ch.it>` | Indirizzo mittente delle email |
| `SMTP_TLS` | `true` | Abilita STARTTLS (`true` / `false`) |

### 2. Avvio dello stack Docker Compose
```bash
docker compose up -d --build
```
Questo comando avvia:
- `db` (PostgreSQL 16 + PostGIS)
- `backend` (esegue automaticamente `alembic upgrade head` e avvia FastAPI su `:8000`)
- `frontend` (build Vite PWA servita da Nginx su `:8080`, con proxy verso `/api` e `/uploads`)

Verifica che i servizi siano attivi:
```bash
docker compose ps
curl http://localhost:8000/api/health
```

### 3. Importazione della Rete Stradale Reale di Ortona (Overpass API)
Popola il database PostGIS con tutte le strade carrabili all'interno dei confini amministrativi del Comune di Ortona:
```bash
docker compose exec backend python /app/scripts/import_ortona_roads.py
```
*(Per verificare prima i dati scaricati senza scrivere su DB: `docker compose exec backend python /app/scripts/import_ortona_roads.py --dry-run`)*

### 4. Accesso all'Applicazione
- **Web App / PWA:** [http://localhost:8080](http://localhost:8080)
- **Documentazione OpenAPI (Swagger):** [http://localhost:8000/docs](http://localhost:8000/docs)

---

## Ruoli e Funzionalità Principali

1. **Consultazione Pubblica:** La mappa è visibile senza login; cliccando su qualsiasi via si apre il *Bottom Sheet* con stato, segnalazioni e timeline Prima/Dopo.
2. **Segnalazione Rapida (`+`):** Rileva il GPS, esegue lo *snap-to-road* PostGIS (`ST_DWithin` entro 25 m + `ST_ClosestPoint`), rimuove i metadati EXIF dalla foto e applica la sfocatura privacy.
3. **Validazione Comunitaria:** Gli utenti autenticati via **Magic Link** (email SMTP o fallback locale) possono inviare nuove segnalazioni e confermare quelle altrui facendo aumentare l'`indice_gravita` della strada.
4. **Ruoli (`citizen`, `moderator`, `admin`):**
   - **Moderatore & Admin** possono aggiornare lo stato dei lavori (`In lavorazione` / `Ripristinato` con foto Prima/Dopo) ed eliminare eventuali segnalazioni spam.
   - **Admin** (`ADMIN_EMAIL`, default `admin@comune.ortona.ch.it`) ha in più il pannello **Utenti** per promuovere/degradare ruoli e bloccare/riattivare account.
5. **Dashboard Progressi:** Vista dedicata con chilometri monitorati, segnalazioni attive, tratti ripristinati e slider interattivo **Prima / Dopo**.

---

## Manutenzione e Reset da Riga di Comando

### Resettare tutte le segnalazioni (ripristinando le strade a `ottimo`)
```bash
docker compose exec db psql -U ortona -d ortona_strade -c "TRUNCATE TABLE report_upvotes, reports, work_updates RESTART IDENTITY CASCADE; UPDATE roads SET stato_attuale = 'ottimo', indice_gravita = 0.0;"
docker compose exec backend sh -c "rm -f /data/uploads/*"
```

### Resettare tutti gli utenti (tranne l'Admin)
```bash
docker compose exec db psql -U ortona -d ortona_strade -c "DELETE FROM magic_link_tokens; DELETE FROM users WHERE role <> 'admin';"
```
*(Le eventuali segnalazioni rimaste sul DB impostano automaticamente `user_id = NULL` grazie a `ON DELETE SET NULL`.)*
