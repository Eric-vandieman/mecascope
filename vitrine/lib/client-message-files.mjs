const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const mimes=new Set(['image/jpeg','image/png','image/webp','application/pdf']);
export async function listClientMessageFiles(query,dossierId){
 if(!uuid.test(dossierId))return [];
 const items=await query('rpc/meca_service_liste_fichiers_conversation',{method:'POST',body:JSON.stringify({p_dossier:dossierId})});
 return Array.isArray(items)?items.filter(f=>uuid.test(f.id)&&mimes.has(f.mime)):[];
}
export async function downloadClientMessageFile(query,res,dossierId,id){
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('Referrer-Policy','no-referrer');
 if(!uuid.test(dossierId)||!uuid.test(id))return res.status(404).json({message:'Pièce jointe introuvable.'});
 const files=await query('rpc/meca_service_fichier_conversation',{method:'POST',body:JSON.stringify({p_dossier:dossierId,p_fichier:id})});
 const file=files?.[0];
 if(!file||!mimes.has(file.mime)||typeof file.contenu!=='string'||file.contenu.length>4194304)return res.status(404).json({message:'Pièce jointe introuvable.'});
 const bytes=Buffer.from(file.contenu,'base64');
 if(!bytes.length||bytes.length>3145728)return res.status(404).json({message:'Pièce jointe introuvable.'});
 const name=String(file.nom||'piece-jointe').replace(/[\x00-\x1f\x7f/\\]/g,'-').slice(0,120);
 const encoded=encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
 res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox");
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Type',file.mime);
 res.setHeader('Content-Disposition',"attachment; filename=\"piece-jointe\"; filename*=UTF-8''"+encoded);
 res.setHeader('Content-Length',String(bytes.length));
 return res.status(200).end(bytes);
}
