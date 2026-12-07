// Robot Pilote — réception des demandes du formulaire de robotpilote.com
// À coller dans la feuille « Leads Robot Pilote » : Extensions > Apps Script.
// Chaque demande valide ajoute une ligne, rangée selon les en-têtes de la ligne 1.

function doPost(e) {
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!valide_(d)) return reponse_('ignoré');
    const feuille = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    const entetes = feuille.getRange(1, 1, 1, feuille.getLastColumn()).getValues()[0];
    d.recu_le = new Date();
    feuille.appendRow(entetes.map(function (cle) { return propre_(d[cle]); }));
    return reponse_('ok');
  } catch (err) {
    console.error(err);
    return reponse_('erreur');
  } finally {
    verrou.releaseLock();
  }
}

// Ouvrir l'adresse du script dans un navigateur affiche ce message : utile pour vérifier qu'il tourne.
function doGet() {
  return reponse_('Réception des demandes Robot Pilote : active.');
}

// Refuse les robots (champ piège rempli) et les envois incomplets.
function valide_(d) {
  return !!d && !d.site_web
    && typeof d.prenom === 'string' && d.prenom.trim() !== '' && d.prenom.length <= 80
    && typeof d.nom === 'string' && d.nom.trim() !== '' && d.nom.length <= 80
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(d.email || '')) && String(d.email).length <= 160
    && /^\+\d{8,15}$/.test(String(d.telephone || ''))
    && d.consentement === true;
}

// Coupe les textes trop longs et empêche Sheets de lire une valeur comme une formule
// (un numéro « +33… » resterait sinon un nombre sans son « + »).
function propre_(v) {
  if (v === undefined || v === null) return '';
  if (v instanceof Date) return v;
  let s = String(v).slice(0, 500);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function reponse_(texte) {
  return ContentService.createTextOutput(texte);
}
