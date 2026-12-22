const fail=(status,message)=>Object.assign(new Error(message),{status});
export function validateLogo(data,identifyFile){
 if(typeof data!=='string'||!data||data.length>Math.ceil(2621440*4/3)+4||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw fail(400,'Logo invalide ou trop volumineux (2,5 Mio maximum).');
 const bytes=Buffer.from(data,'base64'),mime=identifyFile(bytes);
 if(!['image/png','image/jpeg','image/webp'].includes(mime)||bytes.length>2621440)throw fail(400,'Logo : utilisez PNG, JPG ou WebP, 2,5 Mio maximum.');
 return {mime,data};
}
export function serveLogo(res,logo){
 if(!logo?.data||!['image/png','image/jpeg','image/webp'].includes(logo.mime))throw fail(404,'Logo indisponible.');
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type',logo.mime);
 return res.status(200).send(Buffer.from(logo.data,'base64'));
}
