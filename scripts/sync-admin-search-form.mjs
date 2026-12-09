import {readFileSync,writeFileSync} from 'node:fs';
const path=new URL('../administration/formulaire-champs.html',import.meta.url);
const source=readFileSync(new URL('../vitrine/demande-recherche.html',import.meta.url),'utf8');
const form=source.match(/<form[^>]*id="intake-form"[^>]*>([\s\S]*?)<fieldset><legend>Pour vous répondre<\/legend>/)?.[1];
if(!form)throw Error('Champs publics introuvables');
const output='<!-- Champs générés depuis vitrine/demande-recherche.html : node scripts/sync-admin-search-form.mjs -->\n'+form
 .replace(/<p class="intake-small">Le dépôt est gratuit\.[^<]+<\/p>/,'')
 .replace('Renseignez au moins un identifiant :','Si vous en disposez, renseignez un identifiant :')
 .replace('Année du véhicule *','Année du véhicule')
 .replace('max="2099" step="1" required','max="2099" step="1"')
 .replace('maxlength="2500" required','maxlength="2500"');
if(process.argv.includes('--check')){
 if(readFileSync(path,'utf8')!==output)throw Error('Resynchronisez les champs de recherche admin.');
}else writeFileSync(path,output);

for(const extension of ['js','css']){
 const asset='intake-vehicle-suggest.'+extension;
 const target=new URL('../administration/'+asset,import.meta.url);
 const content=readFileSync(new URL('../vitrine/'+asset,import.meta.url),'utf8');
 if(process.argv.includes('--check')){
  if(readFileSync(target,'utf8')!==content)throw Error('Resynchronisez '+asset+' pour l’administration.');
 }else writeFileSync(target,content);
}
