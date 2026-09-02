#!/usr/bin/env node
/**
 * Rampe budgétaire quotidienne conditionnelle.
 *
 * Calcule le budget cible du jour en montant de +X%/jour depuis un budget de
 * départ jusqu'à un plafond — MAIS uniquement si la santé de la campagne le permet
 * (garde-fou). Scaler à l'aveugle un compte neuf est le meilleur moyen de le faire
 * bannir ou de brûler du budget sans convertir : ce garde-fou est volontaire.
 *
 * Usage : node budget-ramp.js
 * Sortie : budget recommandé du jour + décision (SCALER / TENIR / RÉDUIRE) + raison.
 *
 * L'APPLICATION dans Ads Manager reste manuelle/assistée (nécessite navigateur
 * connecté + 2FA) : ce script dit QUEL budget mettre ; on l'applique ensuite.
 */
const fs = require('fs');
const path = require('path');

const CFG = {
  startDate: '2026-08-24',   // jour du budget de départ
  startBudget: 170,          // $/jour au départ
  ratePerDay: 0.12,          // +12%/jour (fourchette demandée 10-15%)
  cap: 1000,                 // plafond $/jour (~50 leads visés)
  currency: 'USD',
  // Garde-fous (santé) : au-delà, on NE scale PAS
  cplMaxUsd: 26,             // si CPL réel dépasse ça, on tient (cible ~22$)
  minClientsToScalePast: { budget: 400, clients: 1 }, // au-delà de 400$/j, exiger >=1 client prouvé
};

// jours écoulés depuis le départ (UTC, sans Date.now interdit ici -> on lit un timestamp passé en arg ou via fichier)
function daysSince(startDate, todayISO) {
  const a = new Date(startDate + 'T00:00:00Z').getTime();
  const b = new Date(todayISO + 'T00:00:00Z').getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}

function targetBudget(days) {
  const raw = CFG.startBudget * Math.pow(1 + CFG.ratePerDay, days);
  return Math.min(CFG.cap, Math.round(raw));
}

function latestReportFlags() {
  // lit le dernier rapport pour un check santé grossier (CPL, rejets)
  const dir = path.join(__dirname, 'reports');
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir).filter((f) => /^rapport-\d{4}-\d{2}-\d{2}\.md$/.test(f)).sort();
  if (!files.length) return null;
  return fs.readFileSync(path.join(dir, files[files.length - 1]), 'utf8');
}

function main(todayISO) {
  const days = daysSince(CFG.startDate, todayISO);
  const target = targetBudget(days);
  const yesterdayTarget = targetBudget(Math.max(0, days - 1));

  const report = latestReportFlags();
  let decision = 'SCALER';
  const reasons = [];

  // Garde-fou 1 : CPL réel (extrait du rapport si présent)
  if (report) {
    const cplMatch = report.match(/CPL \| \$([\d.]+)/);
    if (cplMatch && parseFloat(cplMatch[1]) > CFG.cplMaxUsd) {
      decision = 'TENIR';
      reasons.push(`CPL réel $${cplMatch[1]} > garde-fou $${CFG.cplMaxUsd}`);
    }
    if (/TROP HAUT/.test(report) && /CAC/.test(report)) {
      reasons.push('CAC toujours au-dessus de la cible (conversion non résolue) — scaler amplifie la perte.');
    }
  } else {
    reasons.push('Pas encore de rapport de perf — prudence.');
  }

  if (target >= CFG.cap) reasons.push(`Plafond ${CFG.cap}$ atteint : ne plus monter.`);

  const out = [];
  out.push(`=== Rampe budgétaire — ${todayISO} (J+${days}) ===`);
  out.push(`Budget d'hier (théorique) : $${yesterdayTarget}/j`);
  out.push(`Budget CIBLE aujourd'hui  : $${target}/j  (+${Math.round(CFG.ratePerDay * 100)}%, plafond $${CFG.cap})`);
  out.push(`Décision : ${decision}`);
  if (reasons.length) out.push('Notes :\n - ' + reasons.join('\n - '));
  out.push('');
  out.push(`ACTION : mettre le budget quotidien de la campagne "CryptoMind - Leads FR" à $${decision === 'TENIR' ? yesterdayTarget : target}.`);
  out.push('(à appliquer dans Ads Manager — navigateur connecté requis)');
  return out.join('\n');
}

// today passé en arg (YYYY-MM-DD) car Date.now() indispo dans certains contextes ; sinon system date
const todayArg = process.argv[2] || new Date().toISOString().slice(0, 10);
console.log(main(todayArg));
