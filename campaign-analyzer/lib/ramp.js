'use strict';
/**
 * Paramètres de pilotage — source de vérité unique.
 *
 * ⚠️ Changement d'orientation le 25/08/2026 : l'objectif n'est plus un budget cible
 * ($1000/j en dur) mais un **volume de leads** — 50 leads/jour. Le budget devient une
 * conséquence : budget nécessaire = 50 × CPL réel. Viser un budget quand on veut du
 * volume, c'est confondre le moyen et la fin ; si le CPL s'améliore, il faut dépenser
 * MOINS pour le même résultat, et l'ancienne rampe ne savait pas le voir.
 */

const CFG = {
  campaignName: 'CryptoMind - Leads FR',

  // ── Objectif ──
  leadsPerDayGoal: 50,

  // ── Rampe ──
  startDate: '2026-08-24',
  startBudget: 170, // $/jour au départ
  ratePerDay: 0.12, // +12 %/jour : au-delà, Meta relance sa phase d'apprentissage
  // Filet absolu : même si le CPL mesuré est aberrant, on ne dépasse jamais ce montant.
  // 50 leads à $21 (CPL historique) ≈ $1050 ; on garde une marge, pas un blanc-seing.
  absoluteCapUsd: 1200,
  currency: 'USD',

  // ── Garde-fous : au-delà, on ne scale pas ──
  cplMaxUsd: 26, // CPL réel plafond (cible ~$22)
  provenClient: { aboveBudget: 400, minClients: 1 }, // au-delà de $400/j, exiger un client prouvé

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

/**
 * Budget nécessaire pour atteindre l'objectif de volume au CPL observé.
 * Renvoie null tant qu'aucun CPL n'est mesurable — on ne devine pas.
 */
function budgetForGoal(cplUsd) {
  if (!cplUsd || !Number.isFinite(cplUsd) || cplUsd <= 0) return null;
  return Math.min(CFG.absoluteCapUsd, Math.round(CFG.leadsPerDayGoal * cplUsd));
}

/**
 * Budget théorique du jour J+n, plafonné par l'objectif s'il est connu.
 * Sans CPL mesuré, on retombe sur le filet absolu.
 */
function targetBudget(days, cplUsd = null) {
  const raw = CFG.startBudget * Math.pow(1 + CFG.ratePerDay, days);
  const goalCap = budgetForGoal(cplUsd) ?? CFG.absoluteCapUsd;
  return Math.min(goalCap, CFG.absoluteCapUsd, Math.round(raw));
}

/** Leads/jour attendus au budget et au CPL donnés. */
function expectedLeadsPerDay(budgetUsd, cplUsd) {
  if (!cplUsd || cplUsd <= 0) return null;
  return budgetUsd / cplUsd;
}

module.exports = { CFG, daysSince, targetBudget, budgetForGoal, expectedLeadsPerDay };
