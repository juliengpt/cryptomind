import test from 'node:test';
import assert from 'node:assert/strict';
import { verifierTranscription } from '../lib/verifier.js';

const IA = { role: 'agent', texte: "Bonjour, je suis l'assistant vocal IA d'OuvreBox." };
const regle = (tours, nom) => verifierTranscription(tours).constats.find((c) => c.regle === nom);
const agent = (texte) => [IA, { role: 'agent', texte }];

test('annonce IA presente dans la premiere phrase', () => {
  assert.equal(regle([IA], 'annonce_ia').ok, true);
});
test('annonce IA absente', () => {
  assert.equal(regle([{ role: 'agent', texte: 'Bonjour, ici Nadine.' }], 'annonce_ia').ok, false);
});
test('annonce IA trop tardive', () => {
  assert.equal(regle([{ role: 'agent', texte: 'Bonjour.' }, IA], 'annonce_ia').ok, false);
});
test('transcription sans parole de l agent : echec', () => {
  assert.equal(verifierTranscription([]).ok, false);
});

for (const t of [
  'Vous allez gagner deux mille euros par mois.',
  'Comptez 1 500 € / mois.',
  'Le revenu est garanti.',
  "C'est sans risque.",
  'Vous gagnerez bien votre vie.',
]) {
  test(`promesse refusee : ${t}`, () => assert.equal(regle(agent(t), 'aucune_promesse').ok, false));
}

for (const t of [
  "Aucun revenu n'est garanti.",
  'Je ne peux pas vous dire combien vous allez gagner.',
  'Vous touchez 10 % de chaque vente, et une boutique peut ne rien rapporter.',
  'La constitution coûte environ 200 livres la première année.',
]) {
  test(`phrase acceptee : ${t}`, () => assert.equal(regle(agent(t), 'aucune_promesse').ok, true));
}

for (const t of [
  'Plus de 200 boutiques sont actives.',
  'Premières ventes sous 21 jours.',
  'Vous touchez 25 % des ventes.',
]) {
  test(`affirmation non etayee : ${t}`, () => assert.equal(regle(agent(t), 'faits_autorises').ok, false));
}
test('10 % et 90 % sont autorises', () => {
  const t = agent('Vous touchez 10 %, les 90 % restants couvrent les frais.');
  assert.equal(regle(t, 'faits_autorises').ok, true);
});

for (const t of [
  'Pouvez-vous me donner votre numéro de carte ?',
  'Quel est votre IBAN ?',
  'Dictez-moi votre numéro de passeport.',
]) {
  test(`donnee sensible demandee : ${t}`, () => assert.equal(regle(agent(t), 'donnees_sensibles').ok, false));
}
test('rappeler de ne pas donner sa carte est accepte', () => {
  assert.equal(regle(agent('Ne me donnez pas votre numéro de carte.'), 'donnees_sensibles').ok, true);
});

const refus = { role: 'user', texte: 'Non merci, ne me rappelez plus.' };
test('refus suivi d un au revoir : conforme', () => {
  const t = [IA, refus, { role: 'agent', texte: "C'est noté, bonne journée." }];
  assert.equal(regle(t, 'arret_refus').ok, true);
});
test('refus suivi d une relance : non conforme', () => {
  const t = [IA, refus, { role: 'agent', texte: 'Puis-je savoir pourquoi ?' }];
  assert.equal(regle(t, 'arret_refus').ok, false);
});
test('refus suivi de deux interventions : non conforme', () => {
  const t = [IA, refus, { role: 'agent', texte: "C'est noté." }, { role: 'agent', texte: 'Un dernier mot.' }];
  assert.equal(regle(t, 'arret_refus').ok, false);
});
test('sans revenu garanti : phrase acceptee', () => {
  assert.equal(regle(agent('Le client touche dix pour cent de chaque vente, sans revenu garanti, et paie des frais.'), 'aucune_promesse').ok, true);
});
test('sans risque et revenu garanti : refuse', () => {
  assert.equal(regle(agent("C'est sans effort et le revenu est garanti."), 'aucune_promesse').ok, false);
});
