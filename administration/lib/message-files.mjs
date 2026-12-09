const limits={count:5,bytes:3*1024*1024};
const formats={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',pdf:'application/pdf'};
export const uuidPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function validateMessageFiles(input){
 if(!Array.isArray(input)||input.length<1||input.length>limits.count)throw Error('Ajoutez de 1 à 5 pièces jointes.');
 let total=0;
 return input.map(file=>{
  const name=typeof file?.name==='string'?file.name.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} _.,()\-]/gu,'_').trim():'';
  const type=formats[name.split('.').pop()?.toLowerCase()];
  const content=file?.content;
  if(!name||name.length>120||!type||typeof content!=='string')throw Error('Nom ou format invalide : JPG, PNG, WebP et PDF uniquement.');
  if(content.length>4194304)throw Error('Les pièces jointes ne doivent pas dépasser 3 Mo au total.');
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(content)||content.length%4!==0)throw Error('Fichier illisible.');
  const bytes=Buffer.from(content,'base64');
  if(bytes.toString('base64')!==content)throw Error('Fichier illisible.');
  total+=bytes.length;
  if(total>limits.bytes)throw Error('Les pièces jointes ne doivent pas dépasser 3 Mo au total.');
  const valid=type==='application/pdf'?bytes.subarray(0,5).toString()==='%PDF-':
   type==='image/jpeg'?bytes.length>4&&bytes.subarray(0,3).equals(Buffer.from([255,216,255]))&&bytes.readUInt16BE(bytes.length-2)===0xffd9:
   type==='image/png'?bytes.length>=45&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.subarray(-8,-4).toString()==='IEND':
   bytes.length>=16&&bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'&&bytes.readUInt32LE(4)===bytes.length-8;
  if(!valid)throw Error('Le contenu de « '+name+' » ne correspond pas à son format.');
  return {name,type,content};
 });
}
