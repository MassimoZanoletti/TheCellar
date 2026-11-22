// Carica la build sul server via FTP. Uso: node .bin/deploy.js [--dry-run]
// Sul server cancella solo i vecchi file di build di Angular e non carica mai file di configurazione.
const fs = require('fs');
const path = require('path');
const { Client } = require('basic-ftp');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist', 'the-cellar', 'browser');
const CONFIG = process.env.DEPLOY_CONFIG || path.join(ROOT, '.deploy.json');
const FORBIDDEN = /(^|\/)(config[^/]*\.php|\.deploy[^/]*|[^/]*\.sql)$/i;
const OLD_BUILD_FILE = /^(?:(?:chunk|main|polyfills)-[A-Z0-9]{8}\.js|styles-[A-Z0-9]{8}\.css)$/;

function listFiles(dir, prefix = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    return entry.isDirectory() ? listFiles(path.join(dir, entry.name), relative) : [relative];
  });
}

function filesToUpload() {
  if (!fs.existsSync(DIST)) {
    throw new Error(`Build non trovata: ${DIST}`);
  }
  const files = listFiles(DIST);
  const forbidden = files.filter(file => FORBIDDEN.test(file));
  if (forbidden.length) {
    throw new Error(`La build contiene file che non devono andare online: ${forbidden.join(', ')}`);
  }
  for (const required of ['index.html', 'api/index.php']) {
    if (!files.includes(required)) {
      throw new Error(`Manca ${required} nella build`);
    }
  }
  // index.html per ultimo: punta ai nuovi file solo quando sono già tutti online.
  return [...files.filter(file => file !== 'index.html'), 'index.html'];
}

function readConfig() {
  if (!fs.existsSync(CONFIG)) {
    throw new Error(`Configurazione mancante: ${CONFIG}`);
  }
  const config = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
  for (const key of ['host', 'user', 'password', 'remoteDir']) {
    if (typeof config[key] !== 'string' || !config[key] || config[key].startsWith('INSERIRE')) {
      throw new Error(`Compila il campo "${key}" in .deploy.json`);
    }
  }
  return config;
}

// Cancella solo i file generati da Angular nella cartella principale che non fanno parte della build attuale.
async function removeOldBuildFiles(client, base, files) {
  await client.cd(base);
  const current = new Set(files);
  const old = (await client.list())
    .filter(entry => entry.isFile && OLD_BUILD_FILE.test(entry.name) && !current.has(entry.name))
    .map(entry => entry.name);
  for (const name of old) {
    await client.remove(name);
  }
  return old.length;
}

async function deploy(files, config) {
  const client = new Client(30000);
  try {
    await client.access({
      host: config.host,
      port: config.port || 21,
      user: config.user,
      password: config.password,
      // true = TLS esplicito, "implicit" = TLS implicito (porta 990).
      // Di default la connessione è cifrata: non ripiega mai da solo su FTP in chiaro.
      secure: config.secure === undefined ? true : config.secure
    });
    await client.cd(config.remoteDir);
    const base = await client.pwd();

    // Controllo di sicurezza: la cartella giusta contiene già api/config.php.
    const apiFiles = await client.list('api').catch(() => []);
    if (!apiFiles.some(file => file.name === 'config.php')) {
      throw new Error(`In "${config.remoteDir}" non trovo api/config.php: cartella errata, nessun file caricato`);
    }

    for (const [index, file] of files.entries()) {
      await client.cd(base);
      const dir = path.posix.dirname(file);
      if (dir !== '.') {
        await client.ensureDir(dir);
      }
      await client.uploadFrom(path.join(DIST, file), path.posix.basename(file));
      console.log(`[${index + 1}/${files.length}] ${file}`);
    }

    // Il sito è già aggiornato: un errore di pulizia non deve far fallire la pubblicazione.
    try {
      const removed = await removeOldBuildFiles(client, base, files);
      console.log(`Pulizia: ${removed} file vecchi rimossi.`);
    } catch (error) {
      console.warn(`Attenzione: pulizia dei file vecchi non riuscita (${error.message}).`);
    }
  } finally {
    client.close();
  }
}

(async () => {
  const files = filesToUpload();
  if (process.argv.includes('--dry-run')) {
    files.forEach(file => console.log(file));
    console.log(`\nSimulazione: ${files.length} file, nessun caricamento.`);
    return;
  }
  await deploy(files, readConfig());
  console.log(`\nPubblicazione completata: ${files.length} file.`);
})().catch(error => {
  console.error(`\nPUBBLICAZIONE NON RIUSCITA: ${error.message}`);
  process.exit(1);
});
