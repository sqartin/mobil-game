// "Son Bir Şans" — the story missions in unlock order. Each: { id, title, giver, brief, reward, start (POI name),
// chapter?: { n, name } (chapter card before the mission), async run(m) }.
import s01 from './s01_siradan_bir_gun.js';
import s02 from './s02_sanayi.js';
import s03 from './s03_eski_dost.js';
import s04 from './s04_galeri.js';
import s05 from './s05_anne.js';
import s06 from './s06_serhat.js';
import s07 from './s07_karanlik_yuz.js';
import s08 from './s08_mertin_gecmisi.js';
import s09 from './s09_eski_fotograf.js';
import s10 from './s10_eski_ev.js';
import s11 from './s11_ihanet.js';
import s12 from './s12_hastane.js';
import s13 from './s13_gercekler.js';
import s14 from './s14_son_kez_mert.js';
import s15 from './s15_son_bir_sans.js';

export const MISSIONS = [s01, s02, s03, s04, s05, s06, s07, s08, s09, s10, s11, s12, s13, s14, s15];
