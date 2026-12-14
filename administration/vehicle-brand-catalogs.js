'use strict';

(() => {
  const groups = [
    ['auto','Voitures'],
    ['moto','Motos'],
    ['scooter','Scooters'],
    ['quad','Quads et SSV'],
    ['utilitaire','Utilitaires et pick-up'],
    ['camping','Camping-cars et vans'],
    ['agricole','Véhicules agricoles'],
    ['prestige','Prestige'],
    ['collection','Collection et archives']
  ];
  const entries = [
    ["auto", "Renault", "https://www.renault.fr/configurez-votre-vehicule.html", "range", "https://fr.renew.auto/achat-vehicules-occasions.html?brand.label.raw=RENAULT", "Occasions Renault Renew"],
    ["auto", "Dacia", "https://www.dacia.fr/gamme-vehicules.html", "range", "https://fr.renew.auto/achat-vehicules-occasions.html?brand.label.raw=Dacia", "Occasions Dacia Renew"],
    ["auto", "Peugeot", "https://store.peugeot.fr/configurable", "range", "https://www.spoticar.fr/voitures-occasion/peugeot", "Occasions Peugeot Spoticar"],
    ["auto", "Citroën", "https://www.citroen.fr/citroen-range.html", "range", "https://www.spoticar.fr/voitures-occasion/citroen", "Occasions Citroën Spoticar"],
    ["auto", "DS Automobiles", "https://www.dsautomobiles.fr/gamme-ds.html", "range", "https://www.dscertified.dsautomobiles.fr/acheter-voiture-occasion/ds", "Occasions DS Certified"],
    ["auto", "BMW", "https://www.bmw.fr/fr-fr/sl/stocklocator_uc", "inventory"],
    ["auto", "Mercedes-Benz", "https://occasion.mercedes-benz.fr/vehicles", "inventory"],
    ["auto", "Audi", "https://www.audi.fr/fr/gamme/", "range", "https://www.audi.fr/fr/voitures-occasion/", "Occasions Audi"],
    ["auto", "Volkswagen", "https://www.volkswagen.fr/fr/modeles-et-configurateur.html", "range", "https://www.volkswagen.fr/fr/acheter/voitures-en-stock.html", "Stock Volkswagen"],
    ["auto", "Toyota", "https://www.toyota.fr/vehicules-neufs/gamme-toyota", "range", "https://www.toyota.fr/occasions", "Occasions Toyota"],
    ["auto", "Lexus", "https://www.lexus.fr/occasions", "inventory"],
    ["auto", "Hyundai", "https://occasions.hyundai.fr/search", "inventory"],
    ["auto", "Nissan", "https://occasions.nissan.fr/all-vehicles/inventory?make=nissan", "inventory"],
    ["auto", "Mazda", "https://occasions.mazda.fr/", "inventory"],
    ["auto", "SEAT", "https://www.seat.fr/vehicules-en-stock?t_cartype=used", "inventory"],
    ["auto", "CUPRA", "https://www.cupra.com/fr-fr/services/vehicules-en-stock", "inventory"],
    ["auto", "Škoda", "https://www.skoda.fr/apps/stock/carSearch?CarType=U&Sort=DATE_PRODUCTION&SortDirection=DESC", "inventory"],
    ["auto", "MINI", "https://www.mini.fr/fr_FR/home/range.html", "range"],
    ["auto", "Ford", "https://www.ford.fr/achat-voiture/buy-online/inventory/pv", "inventory", "https://secure.ford.fr/achat/sinformer/ford-selection-privilege/ford-selection-privilege-voitures-occasions", "Occasions Ford Sélection"],
    ["auto", "Fiat", "https://www.fiat.fr/omni/configurateur", "range", "https://www.spoticar.fr/voitures-occasion/fiat", "Occasions Fiat Spoticar"],
    ["auto", "Opel", "https://store.opel.fr/configurable", "range", "https://www.spoticar.fr/voitures-occasion/opel", "Occasions Opel Spoticar"],
    ["auto", "Jeep", "https://www.jeep.fr/omni/configurateur", "range", "https://www.spoticar.fr/voitures-occasion/jeep", "Occasions Jeep Spoticar"],
    ["auto", "Abarth", "https://www.spoticar.fr/voitures-occasion/abarth", "inventory"],
    ["auto", "Alfa Romeo", "https://www.spoticar.fr/voitures-occasion/premium/ALFA%20ROMEO", "inventory"],
    ["auto", "Leapmotor", "https://www.leapmotor.net/fr-fr/modeles", "range", "https://www.spoticar.fr/voitures-occasion/leapmotor", "Occasions Leapmotor Spoticar"],
    ["auto", "Tesla", "https://www.tesla.com/fr_FR/inventory/used/m3", "inventory", "https://www.tesla.com/fr_FR/inventory/used/my", "Occasions Model Y"],
    ["moto", "Honda", "https://moto.honda.fr/motorcycles/range.html", "range"],
    ["moto", "Yamaha", "https://www.yamaha-motor.eu/fr/fr/motorcycles/", "range"],
    ["moto", "Kawasaki", "https://www.kawasaki.fr/fr_fr/Motorcycles.html", "range"],
    ["moto", "Suzuki", "https://presse.suzuki.fr/moto/gamme/?lang=fr", "range"],
    ["moto", "BMW Motorrad", "https://www.bmw-motorrad.fr/fr/modeles/modeloverview.html", "range", "https://www.bmw-motorrad.fr/fr/public-pool/content-pool/motos-disponibles-immediatement.html", "Stock motos BMW"],
    ["moto", "KTM", "https://www.ktm.com/fr-fr/models.html", "range"],
    ["moto", "Ducati", "https://configurator.ducati.com/bikes/fr/fr", "range"],
    ["moto", "Triumph", "https://www.triumphmotorcycles.fr/configure", "range"],
    ["moto", "Aprilia", "https://www.aprilia.com/fr_FR/", "range"],
    ["moto", "CFMOTO", "https://www.cf-moto.fr/moto/gamme-moto/", "range"],
    ["moto", "Harley-Davidson", "https://www.harley-davidson.com/fr/fr/motorcycles/index.html", "range"],
    ["moto", "Royal Enfield", "https://www.royalenfield.com/fr/fr/motorcycles/", "range"],
    ["moto", "Husqvarna", "https://www.husqvarna-motorcycles.com/fr-fr/models.html", "range"],
    ["moto", "GASGAS", "https://www.gasgas.com/fr-fr/models/motorcycles.html", "range"],
    ["moto", "Benelli", "https://www.benellimotos.fr/fr.html", "range"],
    ["scooter", "Honda", "https://moto.honda.fr/motorcycles/range/scooter.html", "range"],
    ["scooter", "Yamaha", "https://www.yamaha-motor.eu/fr/fr/scooters/", "range"],
    ["scooter", "Suzuki", "https://presse.suzuki.fr/moto/section/gamme/scooters/?lang=fr", "range"],
    ["scooter", "BMW Motorrad", "https://www.bmw-motorrad.fr/fr/modeles/urban/overview-urban.html", "range"],
    ["scooter", "Piaggio", "https://www.piaggio.com/fr_FR/", "range"],
    ["scooter", "Vespa", "https://www.vespa.com/fr_FR/models/", "range"],
    ["scooter", "Peugeot Motocycles", "https://www.peugeot-motocycles.fr/brand/peugeot-motocycles", "range"],
    ["scooter", "Kymco", "https://www.kymco.fr/fr/scooters/", "range"],
    ["scooter", "SYM", "https://www.symfrance.com/fr/models.html", "range"],
    ["quad", "Polaris", "https://www.polarisfrance.com/sportsman", "range", "https://www.polarisfrance.com/vehicules-en-stock", "Stock Polaris quads et SSV"],
    ["quad", "Can-Am", "https://can-am.brp.com/off-road/fr/fr/modeles.html", "range"],
    ["quad", "Yamaha", "https://www.yamaha-motor.eu/fr/fr/atv-side-by-side/utility/", "range"],
    ["quad", "Kymco", "https://www.kymco.fr/fr/quads/", "range"],
    ["quad", "Segway Powersports", "https://www.segwaypowersports.fr/", "range"],
    ["quad", "CFMOTO", "https://www.cf-moto.fr/quad-ssv-utv/", "range"],
    ["utilitaire", "Renault", "https://professionnels.renault.fr/configurez-votre-vehicule.html", "range"],
    ["utilitaire", "Peugeot", "https://www.peugeot.fr/nos-vehicules/configurez-vu.html", "range"],
    ["utilitaire", "Citroën", "https://www.citroen.fr/vehicules-utilitaires.html", "range"],
    ["utilitaire", "Ford", "https://www.ford.fr/utilitaires-et-pick-up", "range"],
    ["utilitaire", "Mercedes-Benz", "https://www.mercedes-benz.fr/vans/models.html", "range"],
    ["utilitaire", "Volkswagen", "https://www.volkswagen-utilitaires.fr/fr/modeles.html", "range", "https://www.volkswagen-utilitaires.fr/fr/modeles/vehicules-en-stock.html", "Stock Volkswagen Utilitaires"],
    ["utilitaire", "Toyota", "https://www.toyota.fr/professionnels/gamme-vehicules-professionnels/vehicules-utilitaires", "range"],
    ["utilitaire", "Fiat Professional", "https://www.fiat.fr/professional/configurateur", "range"],
    ["camping", "Pilote", "https://www.pilote.fr/camping-cars/", "range", "https://occasions.pilote.fr/recherche", "Occasions Pilote"],
    ["camping", "Rapido", "https://www.rapido.fr/catalogue-camping-cars-rapido.php", "range"],
    ["camping", "HYMER", "https://www.hymer.com/fr/fr/camping-cars", "range"],
    ["camping", "Carthago", "https://www.carthago.com/fr/camping-cars/", "range"],
    ["camping", "Adria", "https://fr.adria-mobil.com/camping-cars", "range"],
    ["agricole", "CLAAS", "https://www.claas.com/fr-fr/machines-agricoles/tracteurs", "range"],
    ["agricole", "Fendt", "https://www.fendt.com/fr/machines-agricoles/tracteurs", "range"],
    ["agricole", "New Holland", "https://agriculture.newholland.com/fr-fr/europe/produits/tracteurs", "range"],
    ["agricole", "Case IH", "https://www.caseih.com/fr-fr/france/produits/tractors", "range"],
    ["agricole", "Massey Ferguson", "https://www.masseyferguson.com/fr_fr/product.html", "range"],
    ["agricole", "Deutz-Fahr", "https://www.deutz-fahr.com/fr-fr/tracteurs", "range"],
    ["agricole", "John Deere", "https://www.deere.fr/fr-fr/produits-solutions/tracteurs", "range"],
    ["agricole", "Kubota", "https://ke.kubota-eu.com/agriculture/fr/product-category/tracteurs-agricoles/", "range"],
    ["prestige", "Porsche", "https://www.porsche.com/france/models/", "range", "https://finder.porsche.com/fr/fr-FR/search?condition=used", "Occasions Porsche Finder"],
    ["prestige", "Maserati", "https://www.maserati.com/fr/fr/modeles", "range", "https://www.maserati.com/fr/fr/shopping-tools/search-cpo-inventory/search-results", "Occasions Maserati"],
    ["prestige", "Aston Martin", "https://www.astonmartin.com/fr/models", "range"],
    ["prestige", "Lamborghini", "https://www.lamborghini.com/fr-en/mod%C3%A8les", "range", "https://preowned.lamborghini.com/fr_fr/", "Occasions internationales, filtrer France"],
    ["prestige", "Alpine", "https://www.alpinecars.fr/configurator.html", "range", "https://www.alpinecars.fr/certified/vehicule-occasion.html", "Occasions Alpine Certified"],
    ["prestige", "Bentley", "https://preowned.bentleymotors.com/fr_fr/search", "inventory"],
    ["collection", "Porsche", "https://www.porsche.com/france/accessoriesandservice/classic/models/", "history"],
    ["collection", "BMW", "https://www.bmwgroup-classic.com/en/models/bmw-classics.html", "history"],
    ["collection", "Mercedes-Benz", "https://group.mercedes-benz.com/company/tradition/company-history/140-years-vehicle-icons.html", "history"],
    ["auto", "Volvo", "https://selekt.volvocars.fr/fr-FR/store", "inventory"],
    ["auto", "Kia", "https://www.kia.com/fr/occasion/nos-vehicules-occasion/", "inventory"],
    ["auto", "MG Motor", "https://store.mgmotor.fr/", "inventory"],
    ["auto", "smart", "https://fr.smart.com/fr/stock-search/", "inventory"],
    ["auto", "Mitsubishi", "https://www.mitsubishi-motors.fr/voitures/", "range"],
    ["auto", "Honda", "https://auto.honda.fr/cars.html", "range"],
    ["auto", "Suzuki", "https://www.suzuki.fr/", "range"],
    ["auto", "Land Rover", "https://www.landrover.fr/vehicles/index", "range"],
    ["auto", "BYD", "https://media.byd.com/section/models/?lang=fra", "range"],
    ["auto", "Polestar", "https://www.polestar.com/fr/preowned-cars/search-result/polestar-2/", "inventory", "https://www.polestar.com/fr/preowned-cars/search-result/polestar-3/", "Occasions Polestar 3"],
    ["utilitaire", "Iveco", "https://www.iveco.com/france/Missions", "range"],
    ["agricole", "Valtra", "https://www.valtra.fr/produits.html", "range", "https://www.valtra.fr/campaigns/tracteurs-en-stock.html", "Tracteurs Valtra en stock"],
    ["prestige", "Lotus", "https://www.lotuscars.com/fr-FR/available-cars", "inventory"],
    ["prestige", "McLaren", "https://www.mclaren.com/cars/fr_fr/current-models/supercars", "range"],
    ["collection", "Citroën", "https://www.citroen.fr/univers-citroen/histoire.html", "history"],
    ["collection", "Peugeot", "https://laventure-association.com/laventure-peugeot/le-musee-de-laventure-peugeot/", "history"],
    ["collection", "Volkswagen", "https://www.volkswagen-newsroom.com/en/volkswagen-classic-3700", "history"],
    ["collection", "Ford", "https://fordheritagevault.com/", "history"],
  ];
  const groupNames = new Map(groups);
  const scopeNames = { range:'Gamme constructeur', inventory:'Véhicules en vente', history:'Archives constructeur' };
  const clean = s => String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  function el(tag, cls, label) {
    const n = document.createElement(tag);
    if (cls) n.className=cls;
    if (label) n.textContent=label;
    return n;
  }
  function external(url, cls, label) {
    const href = new URL(url);
    if (href.protocol!=='https:' || href.username || href.password) return null;
    const a=el('a',cls,label);
    a.href=href.href; a.target='_blank'; a.rel='noopener noreferrer';
    return a;
  }
  // External marketplace: human navigation only, no import or stock check.
  window.mecaVehicleCarClassic = function () {
    const panel=el('section','panel vs-panel vbc-panel');
    panel.setAttribute('aria-labelledby','meca-car-classic-titre');
    const heading=el('div','vs-section-heading');
    const title=el('h2','', 'Car & Classic');
    title.id='meca-car-classic-titre';
    heading.append(title,el('span','vs-pill','Consultation sur le site'));
    const actions=el('div','vs-actions');
    const links=[
      ['https://www.carandclassic.com/fr/recherche','Annonces internationales','btn orange'],
      ['https://www.carandclassic.com/country/france/','Véhicules en France','btn dark'],
      ['https://www.carandclassic.com/fr/encheres','Enchères en cours','btn dark']
    ];
    for(const [url,label,style] of links) actions.append(external(url,style,label));
    panel.append(heading,el('p','vs-muted','Voitures de prestige, de collection et youngtimers. Les annonces s’ouvrent dans un nouvel onglet et ne sont pas importées dans Mécascope.'),actions);
    return panel;
  };
  window.mecaVehicleBrandCatalogs = function () {
    const panel=el('section','panel vs-panel vbc-panel');
    panel.id='meca-catalogues-officiels';
    const title=el('h2','', 'Catalogues officiels par marque');
    title.id='meca-catalogues-titre';panel.setAttribute('aria-labelledby',title.id);
    const intro=el('p','vs-muted','Clique sur une marque pour ouvrir son catalogue officiel dans un nouvel onglet. Une gamme ou une archive ne signifie pas que le véhicule est en stock.');
    const tools=el('div','vbc-tools');
    const categories=el('div','vbc-categories');
    categories.setAttribute('aria-label','Catégories de véhicules');categories.setAttribute('role','group');
    const filter=el('label','vbc-filter');
    const search=el('input');search.type='search';search.placeholder='Ex. Renault, Honda, John Deere';search.maxLength=80;
    filter.append(el('span','', 'Chercher une marque dans toutes les catégories'),search);
    const status=el('p','vs-status');status.setAttribute('role','status');
    const cards=el('ul','vbc-cards');
    tools.append(categories,filter);
    panel.append(title,intro,tools,status,cards);
    let group='auto';
    const choices=new Map();
    for(const [key,name] of [['all','Toutes'],...groups]){
      const b=el('button','vbc-category',name);
      b.type='button';
      b.onclick=()=>{group=key;search.value='';render();};
      categories.append(b);choices.set(key,b);
    }
    const featured=(a,b)=>a[1]==='Renault'?-1:b[1]==='Renault'?1:a[1].localeCompare(b[1],'fr');
    function render() {
      const term=clean(search.value.trim());
      for(const [key,b] of choices) b.setAttribute('aria-pressed',String(term?key==='all':key===group));
      const rows=entries.filter(([key,name])=>term?clean(name).includes(term):(group==='all'||group===key));
      rows.sort((a,b)=>group!=='all'&&!term?featured(a,b):
        groups.findIndex(([k])=>k===a[0])-groups.findIndex(([k])=>k===b[0])||featured(a,b));
      status.textContent=rows.length?rows.length+' '+(rows.length===1?'référence':'références'):'Aucune marque trouvée.';
      cards.replaceChildren();
      for(const [key,name,url,scope='range',stock,stockLabel] of rows){
        const li=el('li','vbc-card');
        const a=external(url,'vbc-brand',name);
        if(!a)continue;
        a.setAttribute('aria-label',name+' · '+scopeNames[scope]+' (nouvel onglet)');
        li.append(a,el('span','vbc-caption',((group==='all'||term)?groupNames.get(key)+' · ':'')+scopeNames[scope]));
        if(stock){
          const direct=external(stock,'vbc-stock',stockLabel||'Voir les véhicules en vente');
          if(direct)li.append(direct);
        }
        cards.append(li);
      }
    }
    search.addEventListener('input',render);
    render();
    return panel;
  };
})();
