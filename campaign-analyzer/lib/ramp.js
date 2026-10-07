'use strict';
/**
 * Paramètres de pilotage — source de vérité unique.
 *
 * ⚠️ CHANGEMENT DE POLITIQUE le 09/09/2026, décidé par l'utilisateur : on ne cherche
 * plus des leads qualifiés mais du **volume à bas coût**. Cible CPL 7-8 $, budget
 * plafonné à 500 $/jour, du lundi au jeudi uniquement.
 *
 * Ce que ça implique, et qui ne se règle PAS ici : le CPL de 21-22 $ venait surtout
 * de la question filtrante sur le capital et du formulaire « Higher intent ». Sans
 * retirer cette friction côté formulaire, aucun réglage d'enchère n'amènera à 7-8 $.
 *
 * Historique : objectif « 50 leads/jour » (25/08), avant ça budget fixe 1000 $/j.
 */

const CFG = {
  campaignName: 'CryptoMind - Leads FR',

  // ── Objectif : coût par lead ──
  targetCplUsd: 7.5, // fourchette visée 7-8 $
  // Jours de diffusion : 1 = lundi … 4 = jeudi. Vendredi à dimanche : pas de dépense.
  activeWeekdays: [1, 2, 3, 4],

  // ── Rampe HEBDOMADAIRE (et non plus quotidienne) ──
  // Décidée le 09/09 : départ à 700 $/semaine, +30 % chaque semaine, plafond 2000 $.
  // Une marche par semaine plutôt qu'une hausse quotidienne : la campagne garde des
  // budgets stables sur 4 jours consécutifs, ce dont l'algorithme a besoin pour sortir
  // de sa phase d'apprentissage. Monter tous les jours l'y renvoie en permanence.
  startDate: '2026-09-09',
  startWeeklyUsd: 700,
  ratePerWeek: 0.3,
  capWeeklyUsd: 2000,
  currency: 'USD',

  // ── Garde-fous : au-delà, on ne scale pas ──
  // Cible 7,50 $ ; on tolère jusqu'à 10 $ avant de bloquer la montée. Au-delà,
  // monter le budget ne ferait qu'acheter plus cher le même mauvais lead.
  cplMaxUsd: 10,
  // Volume assumé, qualité non : on ne conditionne plus le scaling à un client prouvé.
  provenClient: null,

  // Règle absolue : une campagne qui n'a produit AUCUN lead ne se scale pas, quel que
  // soit le montant dépensé. Sans ça, un CPL à `null` (division par zéro lead) traverse
  // tous les seuils numériques et le pilote monte le budget d'une campagne qui ne
  // convertit rien. C'est exactement ce qui s'est produit le 25/08 en simulation.
  requireAtLeastOneLead: true,
  zeroLeadAlertUsd: 60,

  // ── Arbitrage entre annonces ──
  minSpendToJudge: 50, // en dessous, c'est du bruit statistique
  cplRatioToPause: 1.5, // pause si CPL > 1,5× le meilleur CPL du lot
  minActiveAds: 1, // ne jamais tout mettre en pause

  // ── Fatigue créative ──
  // Une créa qui sature son audience coûte de plus en plus cher pour le même résultat.
  fatigue: {
    maxFrequency: 2.5, // au-delà, l'audience revoit trop souvent la même chose
    ctrDropPct: 30, // baisse de CTR récente vs période précédente
    minSpendToJudge: 40, // pas de verdict sous ce montant
    minAdsBeforeRefresh: 3, // viser au moins 3 créas actives en rotation
    // Une tendance a besoin de matière : sous ce nombre de jours COMPLETS, on ne
    // conclut rien. Sinon, couper 2 jours en deux moitiés donne un « CTR -100 % »
    // qui n'est qu'un artefact de la journée en cours, encore vide.
    minDaysForTrend: 6,
  },
};

function daysSince(startDate, todayISO) {
  const a = new Date(`${startDate}T00:00:00Z`).getTime();
  const b = new Date(`${todayISO}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}

/** Numéro de la semaine de diffusion : 0 la première, 1 la suivante… */
function weekIndex(days) {
  return Math.floor(days / 7);
}

/** Budget hebdomadaire de la semaine n, plafonné. */
function weeklyBudget(days) {
  const raw = CFG.startWeeklyUsd * Math.pow(1 + CFG.ratePerWeek, weekIndex(days));
  return Math.min(CFG.capWeeklyUsd, Math.round(raw));
}

/**
 * Budget QUOTIDIEN à appliquer, = budget hebdomadaire réparti sur les seuls jours
 * de diffusion. Avec 4 jours actifs, 700 $/semaine donne 175 $/jour — et non 100 $,
 * ce que donnerait une division par 7 alors qu'on ne diffuse pas le week-end.
 */
function targetBudget(days) {
  const jours = CFG.activeWeekdays ? CFG.activeWeekdays.length : 7;
  return Math.round(weeklyBudget(days) / jours);
}

/** Nombre de leads attendus pour un budget et un CPL donnés. */
function expectedLeadsPerDay(budgetUsd, cplUsd) {
  if (!cplUsd || cplUsd <= 0) return null;
  return budgetUsd / cplUsd;
}

/** Plafond absolu quotidien, pour les garde-fous. */
function dailyCap() {
  const jours = CFG.activeWeekdays ? CFG.activeWeekdays.length : 7;
  return Math.round(CFG.capWeeklyUsd / jours);
}

module.exports = { CFG, daysSince, weekIndex, weeklyBudget, targetBudget, expectedLeadsPerDay, dailyCap };
