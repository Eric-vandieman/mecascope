// President-only, non-persistent prelaunch preview. No network mutations.
const opening = Date.parse('2027-01-01T00:00:00+01:00');
export function countdown(now = Date.now()) {
  const total = Math.max(0, Math.floor((opening - now) / 1000));
  return [Math.floor(total / 86400), Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60];
}
const css = `
.prestige-prelaunch{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#101114;color:#f5f2ea;overflow:auto;box-sizing:border-box;font-family:inherit}
.prestige-prelaunch::backdrop{background:#101114}
.prestige-prelaunch a,.prestige-prelaunch button{font:inherit}
.prelaunch-debug{position:sticky;top:0;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px clamp(18px,4vw,60px);background:#262321;border-bottom:1px solid #6c5838;color:#f5e5c4;font-size:14px}
.prelaunch-exit{cursor:pointer;background:transparent;color:#f5e5c4;border:1px solid #bba273;border-radius:4px;padding:9px 14px}
.prelaunch-cover{min-height: min(660px,78vh);display:grid;place-items:center;text-align:center;padding:64px 24px;background:linear-gradient(90deg,rgba(8,10,13,.87),rgba(8,10,13,.55)),url("assets/clubhouse-desktop.webp") center/cover}
.prelaunch-inner{width:min(870px,100%);margin:auto}.prelaunch-brand{color:#d8b979;font-size:15px;letter-spacing:.22em;font-weight:700}
.prestige-prelaunch h1{font-size:clamp(36px,6vw,78px);line-height:1.04;font-family:Georgia,serif;font-weight:400;color:#fff;margin:21px 0}
.prestige-prelaunch h2{color:#f3dec0;font:400 clamp(25px,3vw,42px)/1.15 Georgia,serif;margin:0 0 16px}
.prestige-prelaunch p{font-size:17px;line-height:1.65;color:#e4e0db;margin:12px auto;max-width:680px}
.prelaunch-date{color:#e6c88e!important;font-weight:700}.prelaunch-clock{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;max-width:570px;margin:28px auto}
.prelaunch-clock div{padding:16px 8px;background:#15171bd9;border:1px solid #8b744b;border-radius:5px}.prelaunch-clock strong{display:block;color:#f1d398;font-size:clamp(27px,4vw,48px);font-variant-numeric:tabular-nums;line-height:1.1}.prelaunch-clock small{font-size:12px;letter-spacing:.07em;color:#e4e0db}
.prelaunch-action{display:inline-block;background:#d1b278;color:#141310!important;text-decoration:none;padding:15px 26px;border-radius:4px;border:1px solid #d1b278;font-weight:700!important;cursor:pointer;margin:8px 4px}.prelaunch-secondary{background:transparent;color:#e7d0a6!important}
.prelaunch-section{max-width:1200px;margin:auto;padding:52px clamp(20px,4vw,56px);text-align:center}.prelaunch-video{min-height:240px;background:linear-gradient(#05070ac7,#05070ac7),url("hero.jpg") center/cover;border:1px solid #655331;display:grid;place-items:center;padding:30px;border-radius:8px}.prelaunch-video b{display:block;font-size:20px;color:#e2c48a}
.prelaunch-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin:24px 0}.prelaunch-grid article{border:1px solid #4f4636;background:#1a1b1e;padding:22px;border-radius:5px;text-align:left}.prelaunch-grid h3{margin:0 0 8px;color:#e9cb94;font-size:19px}.prelaunch-grid p{font-size:15px;margin:0}.prelaunch-foot{border-top:1px solid #544733;padding:26px;text-align:center;color:#c2b9a7}
.prelaunch-preview-return{display:inline-flex!important;margin:6px 12px;color:#f5e5c4!important;border:1px solid #c9ab72;padding:7px 12px;text-decoration:none;border-radius:4px}
@media(max-width:640px){.prelaunch-grid{grid-template-columns:1fr}.prelaunch-debug{font-size:12px}.prelaunch-cover{min-height:unset;padding:52px 16px}.prelaunch-clock{gap:5px}.prelaunch-clock div{padding:14px 3px}.prelaunch-clock small{font-size:10px}}
`;
export function openPrelaunchPreview({member, adminMode = false} = {}) {
  if (member?.status !== 'approved' || member.president !== true) return;
  if (document.querySelector('.prestige-prelaunch')) return;
  const dialog = document.createElement('dialog');
  dialog.className='prestige-prelaunch';
  dialog.setAttribute('aria-label','Aperçu de Mécascope Prestige avant lancement');
  const style = document.createElement('style'); style.textContent=css;
  dialog.innerHTML = `
    <div class="prelaunch-debug"><span>MODE DEBUG · AVANT LANCEMENT · Visible uniquement dans votre aperçu</span><button type="button" class="prelaunch-exit">Quitter l’aperçu</button></div>
    <section class="prelaunch-cover"><div class="prelaunch-inner">
      <div class="prelaunch-brand">MÉCASCOPE PRESTIGE</div>
      <h1>Votre passion.<br>Votre cercle.</h1>
      <p>Un nouveau cercle automobile privé, exclusivement réservé aux propriétaires de véhicules de prestige vérifiés et sélectionnés.</p>
      <p class="prelaunch-date">Ouverture officielle le 1er janvier 2027 à minuit (heure de Paris)</p>
      <div class="prelaunch-clock" aria-label="Compte à rebours avant l’ouverture">${['Jours','Heures','Minutes','Secondes'].map(label=>'<div><strong>00</strong><small>'+label+'</small></div>').join('')}</div>
      <a class="prelaunch-action prelaunch-join" href="#">Devenir membre fondateur</a>
      <button class="prelaunch-action prelaunch-secondary" type="button" data-discover>Découvrir le club</button>
      <p>Adhésion classique gratuite · Admission sur dossier · Véhicule d’une valeur d’au moins 50 000 €</p>
    </div></section>
    <section class="prelaunch-section" id="prelaunch-video"><h2>Découvrez Mécascope Prestige</h2><div class="prelaunch-video"><div><b>Vidéo de présentation</b><p>La vidéo du président sera disponible ici avant l’ouverture.</p></div></div></section>
    <section class="prelaunch-section"><h2>Un univers réservé aux passionnés</h2><div class="prelaunch-grid">
      <article><h3>Cercle privé</h3><p>Des échanges entre propriétaires vérifiés, des rencontres et des événements automobiles.</p></article>
      <article><h3>Garage virtuel</h3><p>Préparez votre profil et votre collection pour l’ouverture du Cercle.</p></article>
      <article><h3>Conciergerie automobile</h3><p>28 prestations et un interlocuteur dédié pour vos projets automobiles.</p></article>
      <article><h3>Marché Prestige</h3><p>Sélection de véhicules et opportunités exclusives Off Market.</p></article>
      <article><h3>Paddock des passionnés</h3><p>Jeux, défis, concours photo et classements dès l’ouverture.</p></article>
      <article><h3>Cartes Privilège</h3><p>Découvrez les avantages Black, Gold, VIP et Signature.</p></article>
    </div><h2>Devenez l’un des premiers membres</h2><p>Créez votre compte, déposez votre candidature puis attendez sa validation. Le Cercle et les interactions entre membres ouvriront le 1er janvier.</p><a class="prelaunch-action prelaunch-join" href="#">Déposer ma candidature</a></section>
    <footer class="prelaunch-foot">Mécascope Prestige · Le Mans · France</footer>`;
  dialog.prepend(style);document.body.append(dialog);
  const links=dialog.querySelectorAll('.prelaunch-join');
  for(const a of links) a.href='espace.html?preview=member&prelaunch=1'+(adminMode?'&returnAdmin=1':'');
  const tick=()=>dialog.querySelectorAll('.prelaunch-clock strong').forEach((el,i)=>{el.textContent=String(countdown()[i]).padStart(2,'0')});
  tick();const timer=setInterval(tick,1000);
  dialog.querySelector('.prelaunch-exit').onclick=()=>dialog.close();
  dialog.querySelector('[data-discover]').onclick=()=>dialog.querySelector('#prelaunch-video').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  dialog.addEventListener('close',()=>{clearInterval(timer);dialog.remove()},{once:true});
  dialog.showModal();
}
export function attachPrelaunchReturn(banner) {
  const params=new URLSearchParams(location.search);
  if(params.get('prelaunch')!=='1'&&params.get('preview')!=='approved')return;
  const style=document.createElement('style');style.textContent=css;document.head.append(style);
  banner.textContent=params.get('preview')==='approved'?'AVANT LANCEMENT · DOSSIER VALIDÉ · Simulation uniquement':'AVANT LANCEMENT · Simulation d’une candidature · aucune donnée envoyée';
  const a=document.createElement('a');a.textContent='Quitter l’aperçu';a.className='prelaunch-preview-return';
  a.href='espace.html'+(params.get('returnAdmin')==='1'?'?admin=1':'');
  banner.append(a);
}
