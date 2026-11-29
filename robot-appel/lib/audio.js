// Conversions audio, utilisables dans le navigateur comme dans Node.

export function floatVersPcm16(entree) {
  const sortie = new Int16Array(entree.length);
  for (let i = 0; i < entree.length; i++) {
    const v = Math.max(-1, Math.min(1, entree[i]));
    sortie[i] = Math.round(v < 0 ? v * 32768 : v * 32767);
  }
  return sortie;
}

export function pcm16VersBase64(pcm) {
  const octets = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let s = '';
  for (const o of octets) s += String.fromCharCode(o);
  return btoa(s);
}

export function base64VersFloat(b64) {
  const s = atob(b64);
  const vue = new DataView(Uint8Array.from(s, (c) => c.charCodeAt(0)).buffer);
  const sortie = new Float32Array(Math.floor(s.length / 2));
  for (let i = 0; i < sortie.length; i++) sortie[i] = vue.getInt16(i * 2, true) / 32768;
  return sortie;
}

export function frequence(format) {
  const m = /^pcm_(\d+)$/.exec(format);
  if (!m) throw new Error(`Format audio non pris en charge : ${format}`);
  return Number(m[1]);
}

export function reechantillonner(entree, de, vers) {
  if (de === vers) return entree;
  const rapport = de / vers;
  const sortie = new Float32Array(Math.round(entree.length / rapport));
  for (let i = 0; i < sortie.length; i++) {
    const x = i * rapport;
    const g = Math.floor(x);
    const a = entree[Math.min(g, entree.length - 1)];
    const b = entree[Math.min(g + 1, entree.length - 1)];
    sortie[i] = a + (b - a) * (x - g);
  }
  return sortie;
}
