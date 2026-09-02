#!/usr/bin/env node
'use strict';
/**
 * Le pilote : décide ET applique. Budget, pause, scale.
 *
 * Remplace budget-ramp.js, qui se contentait d'écrire « mettre le budget à $190 »
 * dans un log que personne ne relisait.
 *
 * Rien n'est appliqué sans avoir été journalisé d'abord : en cas de doute sur ce
 * qui s'est passé, state/autopilot-journal.jsonl fait foi.
 *
 * Usage :
 *   node autopilot.js           décide et applique
 *   node autopilot.js --dry     décide, n'applique rien
 */
const fs = require('fs');
const path = require('path');
const api = require('./lib/meta-api');
const { CFG, daysSince, targetBudget, budgetForGoal, expectedLeadsPerDay } = require('./lib/ramp');

const CONFIG = path.join(__dirname, 'config.js');
const REPORTS = path.join(__dirname, 'reports');
const JOURNAL = path.join(__dirname, 'state', 'autopilot-journal.jsonl');

const DRY = process.argv.includes('--dry');
const TODAY = new Date().toISOString().slice(0, 10);

const out = [];
const say = (...m) => {
  const line = m.join(' ');
  out.push(line);
  console.log(line);
};

function journal(entry) {
  fs.mkdirSync(path.dirname(JOURNAL), { recursive: true });
  fs.appendFileSync(JOURNAL, `${JSON.stringify({ at: new Date().toISOString(), dry: DRY, ...entry })}\n`);
}

function latestReport() {
  if (!fs.existsSync(REPORTS)) return null;
  const files = fs
    .readdirSync(REPORTS)
    .filter((f) => /^rapport-\d{4}-\d{2}-\d{2}\.md$/.test(f))
    .sort();
  if (!files.length) return null;
  return fs.readFileSync(path.join(REPORTS, files[files.length - 1]), 'utf8');
}

/** Nombre de clients réellement convertis, d'après le dernier rapport CRM. */
function clientsFromReport(report) {
  if (!report) return null;
  const m = report.match(/\|\s*Clients\s*\|\s*(\d+)\s*\|/);
  return m ? Number(m[1]) : null;
}

(async () => {
  say(`=== Autopilot — ${TODAY}${DRY ? ' (SIMULATION)' : ''} ===\n`);

  // ── 1. Le compte est-il en état de recevoir des ordres ? ──
  const health = await api.healthCheck();
  const accountOk = Number(health.account.account_status) === 1;
  say(`Compte : ${health.account.name} | statut ${health.account.account_status}${accountOk ? ' (actif)' : ' ⚠️'}`);
  if (!accountOk) {
    say('\n🛑 ARRÊT : compte publicitaire non actif. Aucune action.');
    journal({ action: 'abort', reason: `account_status=${health.account.account_status}` });
    process.exit(3);
  }

  // ── 2. État des annonces ──
  const [campaigns, ads] = await Promise.all([api.getCampaigns(), api.getAds()]);
  const campaign =
    campaigns.find((c) => c.name === CFG.campaignName) ||
    campaigns.find((c) => c.name.includes('CryptoMind')) ||
    campaigns[0];
  if (!campaign) throw new Error('Aucune campagne trouvée sur le compte.');

  const currentBudget = campaign.daily_budget ? Number(campaign.daily_budget) / 100 : null;
  say(`Campagne : ${campaign.name} | ${campaign.effective_status} | budget actuel $${currentBudget ?? '?'}/j`);

  const rejected = ads.filter((a) => /DISAPPROVED|WITH_ISSUES/i.test(a.effective_status || ''));
  const active = ads.filter((a) => a.effective_status === 'ACTIVE');
  say(`Annonces : ${active.length} active(s), ${rejected.length} en problème, ${ads.length} au total`);
  for (const a of rejected) say(`  ⚠️ ${a.name} → ${a.effective_status}`);

  // ── 3. Performance (écrite par sync-metrics.js) ──
  delete require.cache[require.resolve(CONFIG)];
  const cfg = require(CONFIG);
  const perAd = (cfg.ads && cfg.ads.perAd) || [];
  const spend = cfg.ads ? Number(cfg.ads.spendUsd) || 0 : 0;
  const leads = cfg.ads ? Number(cfg.ads.leads) || 0 : 0;
  const cpl = leads ? spend / leads : null;
  const syncedAt = (cfg.ads && cfg.ads.syncedAt) || null;

  say(`\nPerf (${cfg.ads ? cfg.ads.windowLabel : '?'}) : $${spend} dépensés, ${leads} lead(s), CPL ${cpl ? `$${cpl.toFixed(2)}` : '—'}`);
  if (!syncedAt) say('  ⚠️ config.js ne contient pas de synchro API — lance sync-metrics.js avant.');

  const report = latestReport();
  const clients = clientsFromReport(report);
  // ⚠️ Ce compteur vient de la Sheet CRM, qui contient encore l'historique de
  // l'ANCIEN compte (TL 3). Il ne prouve rien sur la campagne courante et ne doit
  // jamais, à lui seul, autoriser une montée en budget.
  say(`Clients CRM (historique, tous comptes confondus) : ${clients === null ? 'inconnu' : clients}`);

  // ── 4. Décision budgétaire, pilotée par l'objectif de volume ──
  const days = daysSince(CFG.startDate, TODAY);
  const target = targetBudget(days, cpl);
  const needed = budgetForGoal(cpl);
  const holds = [];

  say(`\n--- Objectif : ${CFG.leadsPerDayGoal} leads/jour ---`);
  if (cpl === null) {
    say(`  CPL non mesurable (0 lead) — budget nécessaire inconnu. C'est le préalable à tout.`);
  } else {
    const nowPerDay = expectedLeadsPerDay(currentBudget || 0, cpl);
    say(`  CPL mesuré       : $${cpl.toFixed(2)}`);
    say(`  Budget nécessaire: $${needed}/j pour ${CFG.leadsPerDayGoal} leads/j`);
    say(`  Au budget actuel : ~${nowPerDay ? nowPerDay.toFixed(1) : '?'} leads/j ($${currentBudget}/j)`);
    const pct = nowPerDay ? Math.round((nowPerDay / CFG.leadsPerDayGoal) * 100) : 0;
    say(`  Avancement       : ${pct}% de l'objectif`);
  }

  // Règle absolue, évaluée en premier : pas un seul lead = rien à scaler.
  // Un CPL nul (0 lead) vaut `null` et traverserait sinon tous les seuils chiffrés.
  if (CFG.requireAtLeastOneLead && leads === 0) {
    holds.push(`aucun lead produit ($${spend} dépensés) — une campagne qui ne convertit pas ne se scale pas`);
    if (spend >= CFG.zeroLeadAlertUsd) {
      holds.push(
        `🚨 $${spend} dépensés sans le moindre lead : ce n'est plus de la variance. ` +
          `Vérifier le formulaire, le ciblage et la créa avant de remettre du budget.`
      );
    }
  }
  if (cpl !== null && cpl > CFG.cplMaxUsd) holds.push(`CPL $${cpl.toFixed(2)} > garde-fou $${CFG.cplMaxUsd}`);
  if (rejected.length) holds.push(`${rejected.length} annonce(s) en problème`);
  if (target > CFG.provenClient.aboveBudget && (clients ?? 0) < CFG.provenClient.minClients) {
    holds.push(
      `budget cible $${target} > $${CFG.provenClient.aboveBudget} sans client prouvé (${clients ?? 0})`
    );
  }
  if (!syncedAt) holds.push('aucune donnée de perf fraîche');
  // Une campagne qui n'a encore rien dépensé n'a rien prouvé : on ne monte pas à l'aveugle.
  if (spend === 0 && days > 0) holds.push('aucune dépense enregistrée sur la fenêtre');

  const decision = holds.length ? 'TENIR' : 'SCALER';
  const newBudget = decision === 'SCALER' ? target : currentBudget;

  say(`\n--- Budget ---`);
  say(
    `Jour J+${days} | cible du jour $${target}/j (+${Math.round(CFG.ratePerDay * 100)}%/j, ` +
      `plafonné par l'objectif${needed ? ` à $${needed}` : ''}, filet absolu $${CFG.absoluteCapUsd})`
  );
  say(`Décision : ${decision}`);
  for (const h of holds) say(`  · ${h}`);

  if (decision === 'SCALER' && currentBudget !== null && Math.abs(newBudget - currentBudget) >= 1) {
    journal({ action: 'set_budget', campaign: campaign.id, from: currentBudget, to: newBudget });
    if (DRY) {
      say(`  (simulation) budget $${currentBudget} → $${newBudget}`);
    } else {
      await api.setCampaignDailyBudget(campaign.id, newBudget);
      say(`  ✅ budget appliqué : $${currentBudget} → $${newBudget}`);
    }
  } else if (decision === 'SCALER') {
    say(`  budget déjà à la cible ($${currentBudget}) — rien à faire`);
  } else {
    say(`  budget maintenu à $${currentBudget}`);
  }

  // ── 5. Arbitrage entre annonces ──
  say(`\n--- Arbitrage annonces ---`);
  const judgeable = perAd.filter((a) => a.spendUsd >= CFG.minSpendToJudge && a.cplUsd !== null);
  if (judgeable.length < 2) {
    say(
      `Pas d'arbitrage : ${judgeable.length} annonce(s) au-dessus de $${CFG.minSpendToJudge} de dépense. ` +
        `En dessous, l'écart de CPL est du bruit.`
    );
  } else {
    const best = Math.min(...judgeable.map((a) => a.cplUsd));
    say(`Meilleur CPL du lot : $${best.toFixed(2)}`);
    const losers = judgeable.filter(
      (a) => a.cplUsd > best * CFG.cplRatioToPause && a.status === 'ACTIVE'
    );
    const wouldRemain = active.length - losers.length;

    for (const a of judgeable) {
      const ratio = (a.cplUsd / best).toFixed(2);
      say(`  ${a.name} : $${a.spendUsd} | ${a.leads} lead(s) | CPL $${a.cplUsd} (×${ratio})`);
    }

    if (!losers.length) {
      say('  aucune annonce au-delà du seuil — on garde tout');
    } else if (wouldRemain < CFG.minActiveAds) {
      say(`  ⚠️ pause refusée : il ne resterait que ${wouldRemain} annonce active. On ne coupe pas tout.`);
    } else {
      for (const a of losers) {
        journal({ action: 'pause_ad', ad: a.id, name: a.name, cpl: a.cplUsd, best });
        if (DRY) {
          say(`  (simulation) pause de ${a.name} (CPL ×${(a.cplUsd / best).toFixed(2)})`);
        } else {
          await api.setAdStatus(a.id, 'PAUSED');
          say(`  ⏸️ ${a.name} mise en pause (CPL ×${(a.cplUsd / best).toFixed(2)})`);
        }
      }
    }
  }

  // ── 6. Besoin de créas fraîches (lu depuis creative-watch.js) ──
  say(`\n--- Créas ---`);
  const watchPath = path.join(__dirname, 'state', 'creative-watch.json');
  if (!fs.existsSync(watchPath)) {
    say('  (pas encore de surveillance — lance creative-watch.js)');
  } else {
    const watch = JSON.parse(fs.readFileSync(watchPath, 'utf8'));
    const tired = watch.ads.filter((a) => a.verdict === 'FATIGUE' || a.verdict === 'SOUS-PERF');
    say(`  ${watch.activeAds} active(s) | ${tired.length} à remplacer | rotation visée : ${CFG.fatigue.minAdsBeforeRefresh}`);
    for (const a of tired) say(`  · ${a.name} → ${a.verdict} (${a.reasons.join(' ; ')})`);
    if (watch.shortOfRotation > 0) {
      say(
        `  ⚠️ Il manque ${watch.shortOfRotation} créa(s) saine(s) pour tenir la rotation.` +
          `\n     → produire de nouvelles créas : node creative-factory.js`
      );
      journal({ action: 'need_creatives', missing: watch.shortOfRotation });
    }
  }

  // ── 7. Trace ──
  const logPath = path.join(REPORTS, `autopilot-${TODAY}.md`);
  fs.mkdirSync(REPORTS, { recursive: true });
  fs.writeFileSync(logPath, `# Autopilot — ${TODAY}\n\n\`\`\`\n${out.join('\n')}\n\`\`\`\n`, 'utf8');
  say(`\nTrace : ${logPath}`);
  journal({ action: 'run_complete', decision, budget: newBudget, holds });
})().catch((err) => {
  if (err.name === 'GraphError' && err.isAuthProblem) {
    console.error(`\n❌ Token Meta invalide ou expiré (code ${err.code}) — aucune action appliquée.`);
    journal({ action: 'abort', reason: 'token_invalid', code: err.code });
    process.exit(2);
  }
  console.error(`\n❌ ${err.message}`);
  journal({ action: 'abort', reason: err.message });
  process.exit(1);
});
