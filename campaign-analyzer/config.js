// Configuration du système d'analyse de campagne.
// Mets à jour les métriques publicitaires (bloc `ads`) à chaque analyse :
// elles se lisent dans Ads Manager (fenêtre 30 jours) sur la ligne de la publicité.
// Le funnel CRM (leads -> clients) est, lui, récupéré automatiquement depuis la Google Sheet.

module.exports = {
  // --- Objectifs / seuils (source : brief business) ---
  targets: {
    cplMinEur: 10,          // coût par lead cible (bas)
    cplMaxEur: 20,          // coût par lead cible (haut)
    cacMinUsd: 400,         // coût par client cible (bas)
    cacMaxUsd: 600,         // coût par client cible (haut)
    leadsPerDayGoal: 60,    // objectif de volume quotidien
    maxFrequency: 2.5,      // fatigue créative au-delà
    minLinkCtr: 1.0,        // % CTR lien plancher
    eurUsd: 1.09,           // taux de conversion EUR->USD pour comparer les cibles
  },

  // --- Source CRM (Google Sheet exportée en CSV via la session du navigateur) ---
  crm: {
    sheetId: '1jilm-EgHPuPErOfw_KLSYMNXSMKGsCxC8jqIJOouQkQ',
    gid: '1807587018',
    cdp: process.env.CDP_URL || 'http://[::1]:9222', // navigateur piloté (proxy)
    budgetField: 'quel_montant_souhaitez-vous_consacrer_à_cette_solution_?',
    objectiveField: 'quel_est_votre_principal_objectif_?',
    timingField: 'quand_souhaitez-vous_commencer_?',
    experienceField: 'avez-vous_déjà_une_expérience_du_trading_?',
    // motifs pour repérer un client converti
    clientMatchers: { leadStatus: /client/i, metaStage: /converted|^4$/i },
    noFundsMatcher: /pas_les_fonds/i,
    justInfoMatcher: /simplement_des_informations/i,
  },

  // --- Métriques publicitaires (À METTRE À JOUR depuis Ads Manager : Exporter → CSV) ---
  // Dernière lecture : 2026-08-17 (export CSV), fenêtre 18 juil–16 août 2026.
  // NB : totaux = ancienne pub (désactivée le 17/08). Les 3 angles Remotion publiés le
  // 17/08 étaient à 0 diffusion au moment de l'export — à re-lire dans 2-3 jours.
  ads: {
    // ⚙️ Bloc généré automatiquement par sync-metrics.js — ne pas éditer à la main.
    windowLabel: "depuis le début",
    syncedAt: "2026-08-26T07:00:02.993Z",
    spendUsd: 180.54,
    leads: 0,
    cplUsd: 0,
    impressions: 4454,
    reach: 3195,
    frequency: 1.39,
    cpmUsd: 40.53,
    linkClicks: 52,
    linkCtr: 1.17,
    linkCpcUsd: 3.47,
    allClicks: 84,
    allCtr: 1.89,
    qualityRanking: 'via API — voir ads.perAd',
    firstLeadDate: "2026-08-26",

    // Détail par annonce. Imbriqué ici volontairement : un seul bloc à remplacer,
    // donc une synchro quotidienne strictement idempotente. Utilisé par autopilot.js
    // pour arbitrer entre les angles A, B et C.
    perAd: [
          {
                "id": "120248754474430318",
                "name": "CryptoMind - Angle C pro",
                "status": "ACTIVE",
                "spendUsd": 73.32,
                "leads": 0,
                "cplUsd": null,
                "impressions": 1202,
                "linkClicks": 26,
                "linkCtr": 2.16
          },
          {
                "id": "120248708011540318",
                "name": "CryptoMind - Angle A pro",
                "status": "ACTIVE",
                "spendUsd": 56.19,
                "leads": 0,
                "cplUsd": null,
                "impressions": 2044,
                "linkClicks": 13,
                "linkCtr": 0.64
          },
          {
                "id": "120248754165460318",
                "name": "CryptoMind - Angle B pro",
                "status": "ACTIVE",
                "spendUsd": 51.03,
                "leads": 0,
                "cplUsd": null,
                "impressions": 1208,
                "linkClicks": 13,
                "linkCtr": 1.08
          }
    ],
  },
};
