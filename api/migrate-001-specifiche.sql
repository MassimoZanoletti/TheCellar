-- TheCellar: specifiche multiple. Da eseguire UNA SOLA VOLTA in phpMyAdmin
-- sul database Sql1966435_2, PRIMA di caricare il nuovo api/index.php.
-- I valori esistenti vengono mantenuti; "nessuna" diventa lista vuota.

ALTER TABLE cel_wines MODIFY specification VARCHAR(120) NOT NULL DEFAULT '';
UPDATE cel_wines SET specification = '' WHERE specification = 'nessuna';
