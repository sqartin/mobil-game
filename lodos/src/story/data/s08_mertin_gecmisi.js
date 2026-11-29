// Bölüm 5 · Sahne 12 — "Mert'in Geçmişi": Yasin tails Mert to the Moda café and sees him with Serhat's people, then
// confronts him at the shore. Choice: listen, or walk away angry.
import { YASIN, MERT, SERHAT, mert, serhat, adam, stand, facing, talkShot, yasinShot, sideShot, beat, pose, act, approach } from './_cast.js';

export default {
  id: 'mertin_gecmisi', title: 'Eski Hesaplar', giver: MERT, reward: 0, start: 'cay_bahcesi',
  brief: 'Mert bir şeyler saklıyor. Bu akşam nereye gittiğini görmek istiyorsun.',
  async run(m) {
    const bahce = m.poi('cay_bahcesi'), kafe = m.poi('serhat_kafe');
    m.setTime(18.9, true); m.setWeather('cloudy', 2);
    m.wanted.cap(1);
    const mine = m.spawnVehicle('hatch', m.offset(bahce, 0, -12), { color: 0x8c3b2e, plate: '34 YSN 24' });
    const his = m.spawnVehicle('muscle', m.offset(bahce, 0, 14), { color: 0x1f1f24, plate: '34 MRT 07', mode: 'physics', locked: true, critical: 'Mert\'in arabası yandı. İzini kaybettin.' });
    const dost = mert(m, stand(m, bahce, 3, 14));
    await m.intro([
      { at: dost.character || bahce, from: [-6, 2.2, -12], lookUp: 1.4, fov: 30, move: [0.15, 0, 0], seconds: 3.2,
        lines: [{ who: '', text: 'Mert her akşam aynı saatte bir telefon açıp çay bahçesinden kalkıyor.', seconds: 3.4 }] },
      { at: m.player, from: [0.9, 1.55, 2.0], lookUp: 1.55, fov: 34, seconds: 2,
        lines: [{ who: YASIN, text: 'Bakalım nereye gidiyorsun kardeşim.' }] },
    ]);
    if (dost.character) { dost.enterVehicle(his, 0); }
    await m.wait(1.5);
    if (dost.character && dost.character.vehicle !== his) dost.character.enterVehicle(his, 0);
    await m.enter(mine, 'Arabana bin');
    const drv = m.driver(his);
    drv.goto(kafe, { speed: 13, obey: true, arriveRadius: 10 });
    const mark = m.blip(his, { type: 'enemy', marker: 'arrow', color: 0x46e0a8, height: 2.4 });
    m.music('tension');
    m.objective('Mert\'i fark ettirmeden izle');
    let heat = 0, lost = 0, grace = 5;
    const offTail = m.every((dt) => {
      const d = m.dist(m.player.position, his);
      grace -= dt;
      if (grace < 0) heat += (d < 10 ? 28 : d < 20 ? 9 : -7) * dt;
      heat = Math.max(0, Math.min(100, heat));
      lost = d > 130 ? lost + dt : 0;
      m.counter('Fark edilme', `%${Math.round(heat)}`);
    });
    const offHeat = m.failIf(() => heat >= 100, 'Mert dikiz aynasında seni gördü. Aradı: "Beni mi takip ediyorsun?"');
    const offLost = m.failIf(() => lost > 10, 'Mert\'i kaybettin.');
    await m.until(() => drv.arrived === true || m.dist(his, kafe) < 14, { solve: () => {
      his.teleport(kafe.x, m.groundY(kafe.x, kafe.z) + 0.5, kafe.z, kafe.yaw);
      const b = m.offset(kafe, 0, -45); if (m.player.vehicle) m.player.vehicle.teleport(b.x, m.groundY(b.x, b.z) + 0.5, b.z, b.yaw);
    } });
    offTail(); offHeat(); offLost();
    drv.stop(); mark.remove(); m.counter('Fark edilme', null);
    m.objective(null);

    // ---- Moda Kahvesi: Mert ile Serhat'ın adamları
    if (dost.character && dost.character.vehicle) dost.exitVehicle();
    const s = stand(m, kafe, 4, 1);
    if (dost.character) dost.character.teleport(s.x, m.groundY(s.x, s.z), s.z, s.yaw);
    const boss = serhat(m, stand(m, kafe, 2.6, 3));      // on the café's pavement (5 m in was inside the building)
    const men = [adam(m, stand(m, kafe, 3.1, -0.5), 0), adam(m, stand(m, kafe, 3.3, 5.5), 1)];
    void men;
    await m.cutscene([
      { at: boss.character || kafe, from: [-3, 2.2, -26], lookUp: 1.4, fov: 22, move: [0.2, 0, 0],
        run: () => { approach(m, dost, boss, 0.48); act(m, dost, 'hug'); act(m, boss, 'hug'); }, lines: [
        { who: '', text: 'Moda Kahvesi. Serhat. Mert ona sarılıyor. Eski dostlar gibi.', seconds: 3.6 },
        { who: SERHAT, text: 'Mert\'ciğim. Eski günler gibi. Eski borçlar gibi.', do: () => { act(m, dost, null); act(m, boss, null); } },
        { who: MERT, text: 'Borcumu ödedim Serhat. Ben artık sizden değilim.' },
        { who: SERHAT, text: 'Bizden olan hiç çıkmaz. Sadece uzaklaşır.' },
      ] },
      // from behind Yasin's parked car across the road: the café, Mert and Serhat in the windscreen's line
      { at: m.player, from: [-1.4, 1.75, -4.2], look: boss.character || kafe, lookUp: 1.4, fov: 30, seconds: 2.4,
        lines: [{ who: '', text: 'Yasin direksiyonu sıkar. Yıllardır tanıdığı biri, tanımadığı bir masada.', seconds: 3.4 }] },
    ]);
    boss.remove(); for (const n of men) n.remove();

    // ---- sahilde yüzleşme
    await m.fade(1, 0.7);
    m.setTime(20.4, true);
    const shore = m.poi('viewpoint_3');
    if (m.player.inVehicle) m.player.exitVehicle({ instant: true, silent: true });
    const [pa, pb] = facing(m, shore, 3, 0, 1.6);
    if (dost.character) dost.character.teleport(pa.x, m.groundY(pa.x, pa.z), pa.z, pa.yaw);
    m.putPlayer(pb);
    await m.wait(0.6);
    m.music('calm');
    m.fade(0, 0.9);
    await m.cutscene([
      { at: shore, from: [-10, 3, -12], look: dost.character || shore, lookUp: 1.4, fov: 44, move: [0.3, 0, 0.3], seconds: 3,
        lines: [{ who: '', text: 'Fenerbahçe Burnu. Dalgalar kayalara vuruyor.', seconds: 2.8 }] },
      yasinShot(dost, [{ who: YASIN, text: 'Serhat\'la ne işin var Mert?' }]),
      talkShot(dost, [{ who: MERT, text: 'Ne Serhat\'ı? Arkadaşım oradaydı, uğradım.' }]),
      yasinShot(dost, [{ who: YASIN, text: 'Gördüm. Sarıldınız. "Eski borçlar" dedi.' }], { fov: 34 }),
      beat(dost, 3),
      talkShot(dost, [
        { who: MERT, text: 'Ben de bir zamanlar onlar gibiydim. On yedi yaşında Serhat\'ın arabalarını taşıdım.' },
        { who: MERT, text: 'Sonra bazı şeyler yaşandı. Bir çocuk hastanelik oldu. Ben çıktım, onlar bırakmadı.' },
      ], { fov: 34 }),
      yasinShot(dost, [{ who: YASIN, text: 'Beni neden bu işlere soktun?' }]),
      talkShot(dost, [{ who: MERT, text: 'Sana yardım etmek istedim.' }], { fov: 32 }),
    ]);
    const c = await m.choice('Mert\'e ne diyeceksin?', [
      'Sakin kal: "Anlat. Her şeyi. Baştan."',
      'Patla: "Yardım mı? Beni kendi pisliğinin içine çektin!"',
    ]);
    if (c === 0) {
      m.addFlag('mert', 1);
      await m.cutscene([
        yasinShot(dost, [{ who: YASIN, text: 'Anlat. Her şeyi. Baştan. Bağırmayacağım.' }]),
        talkShot(dost, [
          { who: MERT, text: 'Serhat\'a hâlâ borçluyum. Para değil… iyilik. Volkan abiyle Serhat eskiden ortakmış, sonra bozuşmuşlar.' },
          { who: MERT, text: 'Ben ikisinin arasında bir köprüyüm Yasin. Köprüler de üstünden geçilsin diye var.' },
        ], { fov: 34 }),
        beat(dost, 2.4, { lines: [{ who: '', text: 'Yasin cevap vermez. Ama gitmez de. Bir süre denizi izlerler.', seconds: 3.4 }] }),
      ]);
    } else {
      m.addFlag('mert', -1);
      await m.cutscene([
        yasinShot(dost, [{ who: YASIN, text: 'Yardım mı? Beni kendi pisliğinin içine çektin!' }], { fov: 34 }),
        sideShot(dost, [{ who: '', text: 'Mert sessiz kalır. Başını önüne eğer.', seconds: 3.2 }], { run: () => act(m, dost, 'head_down') }),
        { at: shore, from: [6, 2.6, -14], look: dost.character || shore, lookUp: 1.3, fov: 44, move: [0, 0.05, -0.3], seconds: 3.4, run: () => act(m, dost, null),
          lines: [{ who: '', text: 'Yasin oradan ayrılır. Mert arkasından bakar ama seslenmez.', seconds: 3.4 }] },
      ]);
    }
  },
};
