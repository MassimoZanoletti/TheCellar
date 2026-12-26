# TheCellar

Web app per gestire una cantina di vini personale. È pensata prima di tutto per il cellulare e funziona anche da PC.

- **Sito online:** <https://www.webporter.it/code/thecellar/>
- **Frontend:** Angular 19 (componenti standalone, signals, lazy routes), PrimeNG 19
- **Backend:** API PHP 7.4+ in un solo file (`api/index.php`)
- **Database:** MySQL online `Sql1966435_2`, tutte le tabelle hanno il prefisso `cel_`
- **Hosting:** Aruba Hosting Linux

> **Regola fondamentale:** esiste un solo database, quello online. Anche in sviluppo i dati letti e scritti sono quelli reali. Non va creato alcun database locale.

## Funzionalità

- **Home grafica:** l'immagine della rastrelliera (`src/app/assets/cantina.png`) è divisa dall'alto in basso in rossi, rosa, bianchi, spumanti e passiti. Ogni zona mostra il numero di bottiglie e apre il relativo elenco.
- **Una scheda per bottiglia:** due bottiglie uguali sono due record distinti.
- **Vini bevuti:** quando si indica la data di assaggio, il vino esce dalla cantina e resta consultabile nell'archivio. Può essere rimesso in cantina.
- **Ricerca e filtri:** per zona e per produttore, vino, annata, denominazione, vitigno, premi o note.
- **Foto dell'etichetta:** sul cellulare si può aprire direttamente la fotocamera o scegliere un'immagine. La foto viene ridotta nel browser (massimo 1280 px, JPEG, massimo 900 KB).
- **Accesso:** login a utente singolo con sola password.
- **Versione:** nell'header, accanto al titolo, viene mostrato il campo `version` di `package.json`.

## Regole dei dati

### Zona della bottiglia

La zona viene calcolata, non salvata:

1. categoria `spumante` → **Spumanti**
2. categoria `passito` → **Passiti**
3. categoria `fermo` → in base alla tipologia: **Rossi**, **Rosa** o **Bianchi**

Una bottiglia è in cantina quando `tasting_date` è `NULL`, altrimenti è bevuta.

### Campi della scheda, nell'ordine del form

1. Foto etichetta
2. Tipologia (rosso, bianco, rosa) e categoria (fermo, spumante, passito)
3. Denominazione (Da tavola, IGT, DOC, DOCG, IGP, DOP o testo libero)
4. Nome denominazione
5. Produttore
6. Nome del vino
7. Specifiche
8. Annata (testo libero) e gradazione
9. Vitigni
10. Premi
11. Note
12. Data di acquisto e data di assaggio

### Specifiche

Un vino può averne più di una. Vengono sempre mostrate e salvate in quest'ordine:

Classico, Riserva, Superiore, Orange, Nature/Pas Dosé, Extra Brut, Brut, Extra Dry, Dry, Demisec, Abboccato, Amabile, Dolce

Nel database stanno nella colonna `specification`, separate da virgola. Il valore salvato per Nature/Pas Dosé è `nature`.

### Ordinamento degli elenchi

- **Cantina:** tipologia (rossi, rosa, bianchi, spumanti, passiti), nome denominazione, annata, produttore, poi nome del vino. I valori vuoti vanno in fondo.
- **Bevuti:** data di assaggio, dalla più recente. A parità di data vale l'ordine della cantina.

## Struttura del progetto

```text
.bin/                  script npm (production.bat, deploy.js, ...)
api/
  index.php            API
  schema.sql           creazione delle tabelle
  migrate-001-specifiche.sql   migrazione già eseguita sul database online
  config.sample.php    modello della configurazione
  config.php           credenziali reali, solo locale e sul server
src/app/
  core/                modelli, servizio API, autenticazione
  pages/               home, login, elenco, dettaglio, form
  assets/cantina.png   immagine della rastrelliera
proxy.conf.json        collega ng serve all'API online
.deploy.json           credenziali di pubblicazione, solo locale
```

### Tabelle

| Tabella | Contenuto |
| --- | --- |
| `cel_wines` | una riga per bottiglia |
| `cel_wine_photos` | foto delle etichette (MEDIUMBLOB), cancellate insieme al vino |
| `cel_sessions` | hash dei token di sessione |
| `cel_login_attempts` | tentativi di login falliti per IP |

### API

Tutte le chiamate passano da `api/index.php?r=<rotta>`, quindi non servono regole di rewrite. Si usano solo GET e POST.

| Metodo | Rotta | Azione |
| --- | --- | --- |
| POST | `auth/login` | accesso |
| POST | `auth/logout` | uscita |
| GET | `auth/me` | stato dell'accesso |
| GET | `stats` | conteggi per zona |
| GET | `wines` | elenco |
| POST | `wines` | nuovo vino |
| GET | `wines/{id}` | dettaglio |
| POST | `wines/{id}` | modifica |
| POST | `wines/{id}/drink` | segna come bevuto |
| POST | `wines/{id}/restore` | rimette in cantina |
| POST | `wines/{id}/delete` | elimina |
| GET | `wines/{id}/photo` | legge la foto |
| POST | `wines/{id}/photo` | salva la foto |
| POST | `wines/{id}/photo/delete` | elimina la foto |

Ogni POST deve avere l'header `X-Requested-With: TheCellar`. Tutte le rotte tranne quelle `auth/*` richiedono l'accesso.

## Sviluppo

```bash
npm install
npm start
```

Aprire <http://localhost:4200/>. `ng serve` inoltra le chiamate `/api` all'API online tramite `proxy.conf.json`, quindi **ogni modifica fatta in sviluppo cambia i dati reali**.

- Non serve avviare PHP in locale.
- Il database MySQL non è raggiungibile dal PC, solo dal server.
- Per provare il cellulare usare il sito online. Da `http://IP-del-PC:4200` il login non funziona perché il cookie di sessione è `Secure`.

## Pubblicazione

```bash
npm run production
```

Lo script compila il progetto e, se la compilazione riesce, carica tutto sul server con FTPS. In dettaglio:

1. Controlla che la build non contenga file di configurazione, `.deploy*` o `.sql`.
2. Controlla che la cartella remota contenga `api/config.php`, altrimenti si ferma senza caricare nulla.
3. Carica i file, con `index.html` per ultimo, così il sito punta ai nuovi file solo quando sono tutti online.
4. Cancella i vecchi `chunk-*`, `main-*`, `polyfills-*` e `styles-*` generati da Angular nella cartella principale. Se la pulizia fallisce compare un avviso, ma la pubblicazione resta valida.

Per vedere l'elenco dei file senza caricare nulla (serve una build già presente in `dist`):

```bash
node .bin/deploy.js --dry-run
```

### Configurazione di `.deploy.json`

```json
{
  "host": "ftplnx02.aruba.it",
  "port": 990,
  "user": "INSERIRE_UTENTE",
  "password": "INSERIRE_PASSWORD",
  "remoteDir": "/www.webporter.it/code/thecellar",
  "secure": "implicit"
}
```

L'host deve restare `ftplnx02.aruba.it` perché è il nome presente nel certificato TLS. La verifica del certificato non va disattivata. La pubblicazione funziona anche con la VPN accesa.

## Installazione da zero sul server

1. Importare `api/schema.sql` in phpMyAdmin sul database `Sql1966435_2`.
2. Generare l'hash della **password di login**, che deve essere diversa da quella del database:

   ```bash
   php -r "echo password_hash('la-tua-password', PASSWORD_DEFAULT);"
   ```

3. Copiare `api/config.sample.php` in `api/config.php` e inserire utente e password del database e l'hash.
4. Caricare a mano `api/config.php` nella cartella `api` del sito. La pubblicazione automatica non lo carica mai.
5. Compilare `.deploy.json` ed eseguire `npm run production`.

## Sicurezza

- `api/config.php` e `.deploy.json` contengono credenziali: sono esclusi da git e dalla build e non vanno condivisi.
- La password di login è salvata solo come hash.
- La sessione usa un cookie `HttpOnly`, `Secure`, `SameSite=Strict` valido 90 giorni. Nel database resta solo l'hash del token.
- Dopo 5 tentativi falliti il login da quell'IP viene bloccato per 15 minuti.

## Problemi comuni

| Sintomo | Causa e soluzione |
| --- | --- |
| `Unexpected token '<', "<?php decl..."` | `ng serve` sta servendo il PHP come file statico. `api/index.php` deve essere copiato solo nella configurazione `production` di `angular.json`. |
| `SQLSTATE[HY000] [2002]` | PHP è stato avviato sul PC, da cui MySQL non è raggiungibile. Usare `npm start`, che passa dall'API online. |
| `Hostname/IP does not match certificate` | In `.deploy.json` l'host deve essere `ftplnx02.aruba.it`. |
| `non trovo api/config.php` | `remoteDir` è errata oppure `config.php` non è sul server. |
| Il login non funziona dal cellulare in sviluppo | Il cookie `Secure` richiede HTTPS. Provare sul sito online. |

## Script npm

| Comando | Azione |
| --- | --- |
| `npm start` | avvia lo sviluppo |
| `npm run production` | compila e pubblica sul server |
| `npm run build` | cancella `dist` e `node_modules`, reinstalla e compila |
| `npm run clean` | cancella `dist` e `node_modules` |
| `npm run clean-all` | come `clean`, e cancella anche `package-lock.json` |
