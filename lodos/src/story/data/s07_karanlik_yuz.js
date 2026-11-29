// Bölüm 5 · Sahne 11 — "İlk Şüphe": a "plain" van delivery for Volkan runs into a police checkpoint; the cops find
// packages Yasin knew nothing about. Lose the police, call Volkan, then decide: finish the job or walk away from it.
import { YASIN, VOLKAN, POLIS, volkan, polis, stand, talkShot, yasinShot, beat, pose, groundProps } from './_cast.js';

const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export default {
  id: 'karanlik_yuz', title: 'Teslimat', giver: VOLKAN, reward: 0, start: 'galeri',
  chapter: { n: 5, name: 'İstanbul\'un Karanlık Yüzü' },
  brief: 'Volkan bir minibüs teslimatı istiyor. "Yedek parça" diyor. Haydarpaşa\'ya.',
  async run(m) {
    const gal = m.poi('galeri'), depot = m.poi('warehouse_13');
    m.setTime(16.4, false); m.setWeather('cloudy', 3);
    m.putPlayer(stand(m, gal, 3.6, 0));
    const boss = volkan(m, stand(m, gal, 5.5, 1.5));
    const van = m.spawnVehicle('van', m.offset(gal, 0, 10), { color: 0xe6e6e2, plate: '34 VLK 88', critical: 'Minibüs yandı. İçindekiyle birlikte.' });
    m.music('tension');
    await m.intro([
      talkShot(boss, [
        { who: VOLKAN, text: 'Beyaz Hamal. Arkasında yedek parça var. Haydarpaşa\'da 13 numaralı depoya.' },
        { who: YASIN, text: 'Yedek parça mı? Kilitli ama.' },
        { who: VOLKAN, text: 'Yedek parça kıymetlidir, Yasin. Kilitlenir. Sen sür, gerisine karışma.' },
      ]),
    ]);
    await m.enter(van, 'Beyaz minibüse bin');
    const cp = m.along(gal, depot, 900);
    const blockA = m.spawnVehicle('police', m.offset(cp, 3.6, 4), { yaw: cp.yaw + Math.PI / 2 });
    const cops = [polis(m, stand(m, cp, 0.5, -1), 0), polis(m, stand(m, cp, -2.2, 2), 1)];
    void blockA;
    m.objective('Minibüsü Haydarpaşa\'daki depoya götür');
    await m.until(() => m.dist(m.player.position, cp) < 38, { solve: () => { if (m.player.vehicle) { const b = m.offset(cp, 0, -30); m.player.vehicle.teleport(b.x, m.groundY(b.x, b.z) + 0.5, b.z, b.yaw); } } });
    m.objective('Polis kontrolü. Dur.');
    await m.reach(m.offset(cp, 0, -6), 6, { inVehicle: van, stop: 2, marker: 'ring' });
    m.objective(null);
    m.freeze(true);
    if (van.controls) { van.controls.throttle = 0; van.controls.handbrake = true; }
    pose(cops[0], 'talk');
    // a spot on the road just behind the van (its back doors)
    const vy = num(van.yaw), half = num(van.def && van.def.length, 5) * 0.5 + 0.9;
    // (a little to the van's right: it tends to stop against the median on the left)
    const rear = { x: van.position.x - Math.sin(vy) * half - Math.cos(vy) * 0.7, z: van.position.z - Math.cos(vy) * half + Math.sin(vy) * 0.7, yaw: vy };
    await m.cutscene([
      { at: cops[0].character || cp, toward: 'player', from: [1.8, 1.6, 3.2], lookUp: 1.5, fov: 40, lines: [
        { who: POLIS, text: 'İyi akşamlar. Rutin kontrol. Ehliyet, ruhsat.' },
        { who: YASIN, text: 'Buyrun memur bey. Araç galerinin, ben şoförüm.' },
        { who: POLIS, text: 'Arkada ne var?' },
        { who: YASIN, text: 'Yedek parça. Öyle dediler.' },
      ] },
      // the van's back doors open; the police pull the parts boxes out onto the road — the taped packages underneath
      { at: rear, from: [0.6, 2.2, -3.0], lookUp: 0.35, fov: 44, move: [0, -0.06, 0.15], seconds: 2.6,
        run: () => { groundProps(m, rear, 'contraband'); if (cops[1] && cops[1].character) { cops[1].character.teleport(rear.x - Math.cos(rear.yaw) * 0.9 - Math.sin(rear.yaw) * 0.9, m.groundY(rear.x, rear.z), rear.z + Math.sin(rear.yaw) * 0.9 - Math.cos(rear.yaw) * 0.9, rear.yaw); } },
        lines: [{ who: '', text: 'Arka kapı açılır. Parça kutularının altında, bantlanmış paketler.', seconds: 3.2 }] },
      talkShot(cops[1], [{ who: POLIS, text: 'Bunlar ne lan? Yere yat! Ellerini göreyim!' }], { fov: 36 }),
      beat(m.player, 1.4, { from: [0.6, 1.5, 1.6], fov: 30, lines: [{ who: '', text: 'Bir saniye. Kalbi kulaklarında atıyor.', seconds: 2 }] }),
    ]);
    m.freeze(false);
    if (van.controls) van.controls.handbrake = false;
    for (const c of cops) if (c.character) c.goTo(m.offset(cp, -6, 4), { run: true });
    m.wanted.set(2);
    m.music('chase');
    m.objective('Polisi atlat');
    await m.wanted.untilClear();
    m.music('tension');
    m.objective(null);
    await m.phone([
      { who: YASIN, text: 'Abi, bu arabada ne var?' },
      { who: VOLKAN, text: 'Sana verilen işi yap. Gerisini düşünme.' },
      { who: YASIN, text: 'Polis durdurdu! Ben böyle bir şeye girmek istemiyorum!' },
      { who: VOLKAN, text: 'O zaman işini bitir, sonra konuşuruz. Telefonda değil.' },
    ]);
    const c = await m.choice('Ne yapacaksın?', [
      'İşi bitir: minibüsü depoya götür.',
      'Minibüsü bir ara sokağa bırak ve yürüyerek uzaklaş.',
    ]);
    if (c === 0) {
      m.addFlag('volkan', 1); m.bonus(1200);
      await m.reach(depot, 8, { inVehicle: van, stop: 3, text: 'Minibüsü 13 numaralı depoya götür', when: () => m.wanted.level === 0, whenText: 'Polisi depoya getirme.' });
      m.objective(null);
      m.player.exitVehicle({ silent: true });
      await m.wait(1.2);
      await m.phone([
        { who: VOLKAN, text: 'Gördün mü? Bitti. Kimse ölmedi, sen de zengin olmasan da biraz daha az fakirsin.' },
        { who: YASIN, text: 'Bir daha bana sormadan böyle bir şey verme abi.' },
        { who: VOLKAN, text: 'Sormak mı? Bu şehirde sormayanlar yaşar, Yasin. Paran yarın hesabında.' },
      ]);
    } else {
      m.addFlag('volkan', -1);
      const p0 = { x: m.player.position.x, z: m.player.position.z };
      m.objective('Minibüsten in ve uzaklaş');
      await m.until(() => !m.player.inVehicle && m.dist(m.player.position, van) > 60, { solve: () => { if (m.player.inVehicle) m.player.exitVehicle({ instant: true, silent: true }); m.putPlayer(m.offset(p0, 0, 70)); } });
      m.objective(null);
      await m.phone([
        { who: VOLKAN, text: 'Minibüsü yolda bırakmışsın.' },
        { who: YASIN, text: 'Ben kaçakçı değilim abi. Araba yıkarım, teslimat yaparım. Bu değil.' },
        { who: VOLKAN, text: 'Bu sefer adamlarım alır. Bir dahaki sefer bu kadar anlayışlı olmam. Bunu da bil.' },
      ]);
    }
    m.music(null);
  },
};
