const value=(n,max)=>n==null?'':String(n).trim().slice(0,max);
const pick=(...xs)=>xs.find(x=>x!=null&&String(x).trim()!=='');
export function dossierSearchCriteria(source={},zone){
 const d=source.details||{}, original=source.criteres_web||null;
 // Linked Web requests must be comparable to the original public submission.
 const f=original||d;
 const scope=zone==='france'||zone==='monde'?zone:
  f.formule_voulue==='990'?'france':f.formule_voulue==='1990'?'monde':
  ['monde','world','international'].includes(pick(f.searchZone,f.zone))?'monde':'france';
 const criteria={
  vehicleType:value(pick(f.vehicleType,f.type_vehicule,'automobile'),20),
  brand:value(pick(f.brand,f.marque),75),model:value(pick(f.model,f.modele),90),
  year:value(pick(f.year,f.annee),4),part:value(pick(f.part,f.piece),140),
  engine:value(pick(f.engine,f.motorisation),120),gearbox:value(pick(f.gearbox,f.boite),100),
  gearbox_ref:value(pick(f.gearbox_ref,f.reference_boite),100),fuel:value(pick(f.fuel,f.carburant),40),
  ref:value(pick(f.ref,f.reference_piece,f.oem),75),vin:value(pick(f.vin,f.VIN,f.vehicleVin),17).toUpperCase(),
  trim:value(pick(f.trim,f.finition,f.version),120),colourType:value(f.colourType,40),colourCode:value(f.colourCode,40),
  description_precise:value(pick(f.description_precise,f.notes),1800),
  zone:scope,formule_voulue:scope==='france'?'990':'1990',acceptCompatible:f.acceptCompatible==='oui'?'oui':'non'
 };
 return criteria;
}
