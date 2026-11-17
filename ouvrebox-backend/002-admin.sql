-- Migration 002 — sessions d'administration.
--
--   npx wrangler d1 execute ouvrebox --remote --file=ouvrebox-backend/002-admin.sql
--
-- Table separee des sessions clientes : celles-ci sont rattachees a un dossier
-- par cle etrangere, ce qu'une session d'equipe n'est pas. Les melanger
-- obligerait a relacher cette contrainte, donc a perdre la garantie qu'une
-- session cliente pointe toujours vers un dossier existant.
--
-- Les tentatives de connexion sont journalisees pour permettre de ralentir
-- une attaque par essais successifs : le mot de passe d'administration est le
-- seul secret qui ouvre l'ensemble des dossiers.

CREATE TABLE IF NOT EXISTS admin_sessions (
  jeton      TEXT PRIMARY KEY,
  expire_le  TEXT NOT NULL,
  cree_le    TEXT NOT NULL,
  vu_le      TEXT
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expire ON admin_sessions(expire_le);

CREATE TABLE IF NOT EXISTS admin_essais (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  reussi   INTEGER NOT NULL DEFAULT 0,
  cree_le  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_essais_cree ON admin_essais(cree_le);
