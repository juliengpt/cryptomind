// ============================================================
// Google Apps Script — webhook unique pour les 5 landing pages
// ============================================================
//
// Schéma de la sheet :
//   A: Date | B: Prénom | C: Nom | D: Email | E: Téléphone
//   F: Expérience | G: Source | H: IP visiteur
//   Colonnes I/J/K/L sont remplies par le script Node CRM Bridge :
//   I: CRM Status | J: Customer ID | K: Sent At | L: Broker Login URL
//
// REDÉPLOIEMENT après modification de ce code :
//   1. Apps Script → Sauvegarder (Ctrl+S)
//   2. Déployer → Gérer les déploiements
//   3. Sur le déploiement existant → icône crayon (Modifier)
//   4. Version → "Nouvelle version" → Description : "Ajout userip"
//   5. Déployer (l'URL reste la même, pas besoin de re-pousser aux LPs)
// ============================================================

function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    var data = e.parameter;

    sheet.appendRow([
      data.date     || new Date().toLocaleString('fr-FR'),
      data.firstName || '',
      data.lastName  || '',
      data.email     || '',
      data.phone     || '',
      data.experience|| '',
      data.source    || '',
      data.userip    || ''   // nouvelle colonne H
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ status: 'ok' }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'error', message: error.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  try {
    var data = e.parameter;
    if (data.email) {
      var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
      sheet.appendRow([
        data.date     || new Date().toLocaleString('fr-FR'),
        data.firstName || '',
        data.lastName  || '',
        data.email     || '',
        data.phone     || '',
        data.experience|| '',
        data.source    || '',
        data.userip    || ''   // nouvelle colonne H
      ]);
      return ContentService
        .createTextOutput(JSON.stringify({ status: 'ok' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService
      .createTextOutput('Lead webhook is active.')
      .setMimeType(ContentService.MimeType.TEXT);
  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'error', message: error.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
