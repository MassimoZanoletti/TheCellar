-- TheCellar: da importare in phpMyAdmin sul database Sql1966435_2
-- Una riga di cel_wines = una bottiglia.
-- tasting_date NULL = in cantina; valorizzata = bevuta.

CREATE TABLE IF NOT EXISTS cel_wines (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  purchase_date DATE NULL,
  tasting_date DATE NULL,
  producer VARCHAR(190) NOT NULL,
  name VARCHAR(190) NOT NULL,
  vintage VARCHAR(50) NULL,
  type ENUM('rosso','bianco','rosa') NOT NULL,
  category ENUM('fermo','spumante','passito') NOT NULL,
  denomination VARCHAR(60) NULL,
  denomination_name VARCHAR(190) NULL,
  alcohol DECIMAL(4,2) NULL,
  specification VARCHAR(120) NOT NULL DEFAULT '', -- valori separati da virgola, vuoto = nessuna
  grapes TEXT NULL,
  awards TEXT NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_cel_wines_tasting (tasting_date),
  KEY idx_cel_wines_zone (category, type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cel_wine_photos (
  wine_id INT UNSIGNED NOT NULL,
  mime VARCHAR(30) NOT NULL,
  data MEDIUMBLOB NOT NULL,
  PRIMARY KEY (wine_id),
  CONSTRAINT fk_cel_wine_photos_wine FOREIGN KEY (wine_id) REFERENCES cel_wines (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cel_sessions (
  token_hash CHAR(64) CHARACTER SET ascii NOT NULL,
  expires_at DATETIME NOT NULL,
  PRIMARY KEY (token_hash),
  KEY idx_cel_sessions_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cel_login_attempts (
  ip VARCHAR(45) CHARACTER SET ascii NOT NULL,
  failures INT UNSIGNED NOT NULL,
  last_failure DATETIME NOT NULL,
  PRIMARY KEY (ip)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
