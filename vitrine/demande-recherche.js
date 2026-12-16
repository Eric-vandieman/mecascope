(() => {
  'use strict';
  const form = document.querySelector('#intake-form');
  const nonce = globalThis.crypto?.randomUUID?.();
  const feedback = document.querySelector('#intake-feedback');
  const confirmation = document.querySelector('#intake-confirmation');
  if (!form || !feedback || !confirmation) return;
  const fields = form.elements;
  const title = document.querySelector('#intake-title');
  const lead = document.querySelector('#intake-lead');
  const radius = document.querySelector('#intake-radius');
  const confirmMessage = document.querySelector('#intake-confirmation-message');
  const submit = form.querySelector('button[type=submit]');
  const idFields = ['vin','oem','reference'];
  const query = new URLSearchParams(location.search);
  const requestedType = query.get('type') || document.body.dataset.mecaIntakeDefaultKind || 'part';
  const kind = ['vehicule','vehicle'].includes(requestedType) ? 'vehicle' : 'part';
  const isPart = kind === 'part';
  fields.kind.value = kind;
  const text = (name) => String(fields[name]?.value || '').trim();
  const options = ['vehicleTrim','vehicleEngine','budgetMin','mileageMax','yearMin','fuel','transmission','location','deadline','bodyStyle','seats','condition','constraints','tradeoffs','repatriation','inspectionRequired','registrationRequired','serviceHistoryRequired','converted','requiredOptions'];
  const hasInt = (name) => text(name) !== '' && Number.isInteger(Number(text(name)));
  const setText = (selector, value) => {document.querySelector(selector).textContent = value;};
  function showZone() {
    const local = !isPart && fields.zone.value === 'radius';
    radius.hidden = !local;
    for (const name of ['postalCode','radiusKm']) {
      const field=fields[name];
      field.disabled=!local;
      field.required=local;
    }
  }
  function showMode() {
    const localOption=fields.zone.querySelector('option[value="radius"]');
    localOption.hidden=localOption.disabled=isPart;
    showZone();
    form.querySelectorAll('[data-mode]').forEach((node) => {
      const show = node.dataset.mode === kind;
      node.hidden = !show;
      if (node instanceof HTMLFieldSetElement) node.disabled = !show;
      else node.querySelectorAll('input, select, textarea').forEach((field) => {field.disabled = !show;});
    });
    [...fields.category.options].filter((option) => option.hasAttribute('data-vehicle-only')).forEach((option) => {
      if (isPart && option.selected) fields.category.value = '';
      option.disabled = option.hidden = isPart;
    });
    fields.make.required = fields.model.required = false;
    title.textContent = isPart ? 'Demander une pièce' : 'Demander un véhicule';
    lead.textContent = isPart
      ? 'Décrivez la pièce recherchée : nous examinons les caractéristiques techniques du véhicule, les références et les variantes possibles. Notre objectif est de filtrer les pistes incertaines et de vérifier les informations utiles avant de vous les présenter. Dépôt gratuit, sans paiement à cette étape.'
      : 'Confiez votre recherche à un interlocuteur qui étudie les points mécaniques connus du modèle, filtre les annonces, contrôle les historiques accessibles et contacte les vendeurs. Si nécessaire, une inspection indépendante peut être organisée sur devis. Nous vous accompagnons jusqu’à votre décision d’achat. Le dépôt est gratuit, avant échange et devis.';
    if (!isPart) {
      fields.make.placeholder='Ex. Renault, Peugeot, Toyota';
      fields.model.placeholder='Ex. Clio, 208, Yaris';
    }
    setText('#intake-make-label', isPart ? 'Marque' : 'Marque(s) souhaitée(s)');
    setText('#intake-model-label', isPart ? 'Modèle' : 'Modèle(s) souhaité(s)');
    setText('#intake-details-label', isPart ? 'Décrivez la pièce et le besoin *' : 'Décrivez votre besoin et vos critères *');
    setText('#intake-details-hint', isPart ? 'Par exemple : côté gauche/droit, version, montage ou points à vérifier.' : 'Par exemple : usage quotidien, 7 places, attelage, impératifs ou compromis possibles.');
    idFields.forEach((name) => fields[name].setCustomValidity(''));
    fields.phone.setCustomValidity('');
    fields.budgetMin.setCustomValidity('');
    feedback.textContent = '';
  }
  function report(field, message) {
    feedback.textContent = message;
    if (field) {
      field.setCustomValidity(message);
      if (field.closest('details')) field.closest('details').open = true;
      field.reportValidity();
      field.focus();
    }
  }
  fields.zone.addEventListener('change', showZone);
  [...form.querySelectorAll('input, textarea, select')].forEach((field) => field.addEventListener('input', () => {
    field.setCustomValidity('');
    if (idFields.includes(field.name)) idFields.forEach((name) => fields[name].setCustomValidity(''));
    if (field.name === 'budgetMax') fields.budgetMin.setCustomValidity('');
    fields.make.setCustomValidity('');
    fields.model.setCustomValidity('');
    feedback.textContent = '';
  }));
  function prefills() {
    if (!isPart) return;
    for (const [q, field] of [['meca_piece','partName'],['meca_marque','make'],['meca_modele','model'],['meca_oem','oem']]) {
      const value = query.get(q);
      if (value) fields[field].value = value.slice(0, fields[field].maxLength);
    }
    const resume = query.get('reprise');
    if (!['passive','alerte'].includes(resume)) return;
    try {
      const storageKey = 'meca2_home_prefill_v1';
      const stored = sessionStorage.getItem(storageKey);
      sessionStorage.removeItem(storageKey);
      const item = JSON.parse(stored || 'null');
      const recent = Date.now() - item?.createdAt;
      if (!Number.isFinite(recent) || recent < 0 || recent > 15 * 60 * 1000 || !item.fields) return;
      if (resume === 'passive' ? item.source !== 'recherche-passive' : item.fromAlert !== true) return;
      const saved = item.fields;
      const assign = (key, value, max) => {
        if (typeof value === 'string' && value.trim()) fields[key].value = value.trim().slice(0,max);
      };
      const category = saved.vehicleType || saved.category;
      if (['automobile','moto','scooter','quad','agricole','collection'].includes(category)) fields.category.value = category;
      const zone = saved.searchZone || saved.zone;
      if (['monde','international','france'].includes(zone)) fields.zone.value = zone === 'france' ? 'france' : 'international';
      assign('make', saved.brand || saved.make, 80);
      assign('model', saved.model, 100);
      if (/^(18|19|20)\d{2}$/.test(String(saved.year || ''))) fields.year.value = String(saved.year);
      assign('partName', saved.part || saved.partName, 160);
      assign('vin', saved.vin, 24);
      assign('oem', saved.oem || saved.ref, 80);
      assign('reference', saved.reference || saved.gearbox_ref, 100);
      assign('engine', saved.engine, 120);
      assign('partTransmission', saved.gearbox || saved.transmission, 100);
      assign('details', saved.notes || saved.description_precise || saved.details, 2500);
      if (resume === 'passive') {
        assign('firstName',saved.firstName,70);
        assign('lastName',saved.lastName,70);
        assign('email',saved.email,254);
        assign('phone',saved.phone,30);
      }
    } catch { /* No prefill if unavailable; manual intake remains usable. */ }
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.dataset.ok = 'false';
    const phone = text('phone');
    if (!/^[+\d\s().-]+$/.test(phone) || phone.replace(/\D/g,'').length < 9 || phone.replace(/\D/g,'').length > 15) {
      return report(fields.phone, 'Vérifiez votre numéro de téléphone.');
    }
    for (const name of ['firstName','lastName','details', ...(isPart?['partName']:[])]) {
      if (!text(name)) return report(fields[name], 'Renseignez ce champ pour que nous puissions traiter votre demande.');
    }
    if(isPart&&(!text('make')||!text('model'))&&!['oem','reference'].some(name=>{
      const code=text(name).normalize('NFD').replace(/[^a-zA-Z0-9]/g,'');
      return code.length>=5&&code.length<=24&&/\d/.test(code);
    })) return report(!text('make')?fields.make:fields.model,'Indiquez la marque et le modèle, ou une référence de pièce précise.');
    if (isPart && !idFields.some((name) => text(name).length >= 3)) return report(fields.vin, 'Indiquez un VIN, une référence OEM ou une autre référence de la pièce.');
    if (!isPart && hasInt('budgetMin') && Number(text('budgetMin')) > Number(text('budgetMax'))) {
      return report(fields.budgetMin, 'Le budget minimal ne peut pas dépasser le budget maximal.');
    }
    const data = Object.fromEntries(['kind','zone','firstName','lastName','email','phone','category','make','model','year','details'].map(name => [name,text(name)]));
    if (nonce) data.nonce = nonce;
    if (!isPart && data.zone === 'radius') {
      data.postalCode=text('postalCode');
      data.radiusKm=text('radiusKm');
    }
    if (isPart) {
      for (const name of ['partName','engine',...idFields]) data[name] = text(name);
      data.transmission = text('partTransmission');
    } else {
      data.criteriaVersion = 2;
      data.make ||= 'Sans préférence';
      data.model ||= 'Sans préférence';
      data.year = hasInt('yearMin') ? text('yearMin') : 'Sans préférence';
      data.budgetMax = Number(text('budgetMax'));
      Object.assign(data,window.mecaIntakeExtraValues?.(new FormData(form)));
      for (const name of options) {
        if (!fields[name]?.disabled && text(name)) data[name] = ['budgetMin','mileageMax','yearMin'].includes(name) ? Number(text(name)) : text(name);
      }
    }
    submit.disabled = true;
    feedback.textContent = 'Envoi en cours…';
    feedback.dataset.ok = 'true';
    try {
      const res = await fetch('/api/demande-piece?action=intake', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)});
      const output = await res.json().catch(() => ({}));
      if (!res.ok || output.sent !== true) throw new Error(typeof output.message === 'string' ? output.message : 'La demande n’a pas pu être confirmée. Réessayez dans quelques instants.');
      const reference = output.reference || output.id;
      if (confirmMessage && typeof output.message === 'string') confirmMessage.textContent = output.message;
      if (confirmMessage && typeof reference === 'string' && /^[A-Za-z0-9-]{4,80}$/.test(reference)) confirmMessage.textContent += ' Référence de votre demande : '+reference+'.';
      form.hidden = true;
      confirmation.hidden = false;
      confirmation.focus();
    } catch (error) {
      feedback.textContent = error instanceof TypeError ? 'Le site n’a pas pu confirmer l’envoi. Vérifiez votre connexion et réessayez.' : error.message;
      feedback.dataset.ok = 'false';
    } finally {submit.disabled = false;}
  });
  prefills();
  showMode();
  if(!isPart&&query.get('categorie')==='camping-car'&&[...fields.category.options].some(o=>o.value==='camping'))fields.category.value='camping';
  window.mecaIntakeVehicleOptions?.(form);
  window.mecaVehicleSuggest?.(form);
  form.hidden = false;
})();
