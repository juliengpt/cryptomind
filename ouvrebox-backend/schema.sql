-- Schema de la base OuvreBox (Cloudflare D1, base « ouvrebox », region WEUR).
--
-- Applique avec :
--   npx wrangler d1 execute ouvrebox --remote --file=ouvrebox-backend/schema.sql
--
-- Ce fichier vit HORS de sites/boutique-ia/ : tout ce qui se trouve dans ce dossier
-- est publie tel quel par « wrangler pages deploy ». Un schema n'a rien a faire en
-- acces public.
--
-- Choix de conception :
--   * Pas de cookie signe, donc pas de secret a gerer : les jetons sont aleatoires
--     et stockes ici. Consequence utile — une session se revoque en supprimant une
--     ligne, ce qu'un cookie signe ne permet pas.
--   * Les declarations d'eligibilite sont figees telles que cochees, avec leur date.
--     C'est une declaration sur l'honneur : il faut pouvoir prouver ce qui a ete
--     affirme, et quand.
--   * Aucune donnee de document ici. Les pieces iront dans R2 ; cette base ne
--     gardera que leur reference et leur etat de controle.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------- dossiers
CREATE TABLE IF NOT EXISTS dossiers (
  id            TEXT PRIMARY KEY,            -- uuid v4
  email         TEXT NOT NULL UNIQUE,        -- normalise en minuscules
  prenom        TEXT NOT NULL,

  -- nouveau -> documents_attendus -> en_controle -> valide | refuse | abandonne
  statut        TEXT NOT NULL DEFAULT 'nouveau',

  -- Declarations d'eligibilite, telles que cochees a l'inscription.
  d_identite    INTEGER NOT NULL DEFAULT 0,
  d_domicile    INTEGER NOT NULL DEFAULT 0,
  d_carte       INTEGER NOT NULL DEFAULT 0,
  d_dirigeant   INTEGER NOT NULL DEFAULT 0,
  declare_le    TEXT,

  -- Provenance, pour rattacher un dossier a l'annonce qui l'a amene.
  utm           TEXT,                        -- json
  referrer      TEXT,
  locale        TEXT,
  tz            TEXT,

  cree_le       TEXT NOT NULL,
  maj_le        TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_dossiers_statut  ON dossiers(statut);
CREATE INDEX IF NOT EXISTS idx_dossiers_cree_le ON dossiers(cree_le);

-- ------------------------------------------------------- liens de connexion
-- Jeton a usage unique, envoye par e-mail, valable une heure.
CREATE TABLE IF NOT EXISTS jetons (
  jeton       TEXT PRIMARY KEY,
  dossier_id  TEXT NOT NULL,
  expire_le   TEXT NOT NULL,
  utilise_le  TEXT,                          -- non nul = deja consomme
  cree_le     TEXT NOT NULL,
  FOREIGN KEY (dossier_id) REFERENCES dossiers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_jetons_dossier ON jetons(dossier_id);
CREATE INDEX IF NOT EXISTS idx_jetons_expire  ON jetons(expire_le);

-- ------------------------------------------------------------------ sessions
CREATE TABLE IF NOT EXISTS sessions (
  jeton       TEXT PRIMARY KEY,
  dossier_id  TEXT NOT NULL,
  expire_le   TEXT NOT NULL,
  cree_le     TEXT NOT NULL,
  vu_le       TEXT,
  FOREIGN KEY (dossier_id) REFERENCES dossiers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_dossier ON sessions(dossier_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expire  ON sessions(expire_le);

-- ----------------------------------------------------------------- documents
-- Une ligne par piece deposee. Le fichier lui-meme vit dans R2 ; on ne garde ici
-- que sa cle, son type et l'etat du controle.
CREATE TABLE IF NOT EXISTS documents (
  id          TEXT PRIMARY KEY,
  dossier_id  TEXT NOT NULL,
  genre       TEXT NOT NULL,                 -- 'identite' | 'domicile'
  cle_r2      TEXT NOT NULL,
  nom_origine TEXT,
  type_mime   TEXT,
  taille      INTEGER,
  etat        TEXT NOT NULL DEFAULT 'depose',-- depose | accepte | refuse
  motif       TEXT,                          -- renseigne si refuse
  depose_le   TEXT NOT NULL,
  controle_le TEXT,
  FOREIGN KEY (dossier_id) REFERENCES dossiers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_documents_dossier ON documents(dossier_id);

-- ------------------------------------------------------------------ messages
-- Messagerie asynchrone entre le client et l'equipe.
CREATE TABLE IF NOT EXISTS messages (
  id          TEXT PRIMARY KEY,
  dossier_id  TEXT NOT NULL,
  auteur      TEXT NOT NULL,                 -- 'client' | 'equipe'
  corps       TEXT NOT NULL,
  lu_le       TEXT,
  cree_le     TEXT NOT NULL,
  FOREIGN KEY (dossier_id) REFERENCES dossiers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_messages_dossier ON messages(dossier_id, cree_le);

-- ---------------------------------------------------------------- evenements
-- Journal. Sert a deux choses : comprendre un dossier bloque, et prouver ce qui
-- a ete declare et quand. Pas d'adresse IP : on n'en a pas besoin, donc on ne la
-- collecte pas.
CREATE TABLE IF NOT EXISTS evenements (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  dossier_id  TEXT,
  genre       TEXT NOT NULL,
  detail      TEXT,
  cree_le     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_evenements_dossier ON evenements(dossier_id, cree_le);

-- ------------------------------------------------- limitation des envois
-- Empeche qu'on fasse partir cent liens de connexion vers la meme adresse.
CREATE TABLE IF NOT EXISTS envois (
  email       TEXT NOT NULL,
  cree_le     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_envois_email ON envois(email, cree_le);
