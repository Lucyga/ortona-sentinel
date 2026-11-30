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

### 1. Configurazione ambiente
```bash
cp .env.example .env
```
*(Opzionale)* Modifica `.env` per personalizzare `JWT_SECRET`, credenziali DB o `ADMIN_EMAIL` (default: `admin@comune.ortona.ch.it`).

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
3. **Validazione Comunitaria:** Gli utenti autenticati (accesso rapido JWT o Magic Link) possono confermare le segnalazioni altrui facendo aumentare l'`indice_gravita` della strada.
4. **Accesso Admin:** Registrandosi o effettuando il login con l'email configurata in `ADMIN_EMAIL` (`admin@comune.ortona.ch.it`), compare nel *Bottom Sheet* il pulsante per aggiornare lo stato dei lavori (`In lavorazione` / `Ripristinato`) e caricare la foto del lavoro completato.
5. **Dashboard Progressi:** Vista dedicata con chilometri monitorati, segnalazioni attive, tratti ripristinati e slider interattivo **Prima / Dopo**.
# ortona-sentinel
