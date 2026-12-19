export const MAX_AVATAR_FILE=15000000;
export const avatarAccept='image/*,.jpg,.jpeg,.jfif,.png,.webp,.heic,.heif,.avif,.gif,.bmp,.tif,.tiff';
let decoderPromise;
const heicFile=f=>/\.(heic|heif|hif)$/i.test(f.name||'')||/^image\/hei[cf](?:-sequence)?$/i.test(f.type||'');
async function loadHeic(){
 if(typeof window.heic2any==='function')return window.heic2any;
 if(!decoderPromise)decoderPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('./vendor/heic2any-0.0.4.min.js',import.meta.url).href;script.onload=()=>typeof window.heic2any==='function'?resolve(window.heic2any):reject(Error('Convertisseur indisponible.'));script.onerror=()=>reject(Error('Convertisseur HEIC temporairement indisponible.'));document.head.append(script);}).catch(e=>{decoderPromise=null;throw e;});
 return decoderPromise;
}
async function decode(blob){
 if(typeof createImageBitmap==='function'){try{return await createImageBitmap(blob,{imageOrientation:'from-image'});}catch{}}
 const url=URL.createObjectURL(blob);try{return await new Promise((resolve,reject)=>{let img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Format non décodable'));img.src=url;});}finally{URL.revokeObjectURL(url);}
}
export async function encodeAvatar(file){
 if(!file)throw Error('Choisissez une photo.');if(file.size>MAX_AVATAR_FILE)throw Error('La photo dépasse 15 Mo. Choisissez un fichier plus léger.');
 if(!/^image\/(?:jpeg|jpg|pjpeg|png|x-png|webp|heic|heif|heic-sequence|heif-sequence|avif|gif|bmp|x-ms-bmp|tiff)$/i.test(file.type||'')&&!/\.(jpe?g|jfif|png|webp|heic|heif|hif|avif|gif|bmp|tiff?)$/i.test(file.name||''))throw Error('Choisissez une photo JPG, PNG, WebP, HEIC, HEIF, AVIF, GIF ou BMP.');
 let decoded;try{decoded=await decode(file);}catch{if(!heicFile(file))throw Error('Cette photo ne peut pas être lue par votre navigateur. Essayez JPG, PNG ou WebP.');try{const converter=await loadHeic();let converted=await converter({blob:file,toType:'image/jpeg',quality:.9});if(Array.isArray(converted))converted=converted[0];decoded=await decode(converted);}catch{throw Error('Cette photo HEIC/HEIF n’a pas pu être convertie. Essayez une autre photo ou exportez-la en JPEG depuis votre téléphone.');}}
 const width=decoded.naturalWidth||decoded.width,height=decoded.naturalHeight||decoded.height,size=Math.min(width,height);if(!size){decoded.close?.();throw Error('Photo vide ou endommagée.');}
 const cv=document.createElement('canvas');cv.width=cv.height=Math.min(512,size);const ctx=cv.getContext('2d',{alpha:false});ctx.fillStyle='#242424';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(decoded,(width-size)/2,(height-size)/2,size,size,0,0,cv.width,cv.height);decoded.close?.();
 let blob=await new Promise(r=>cv.toBlob(r,'image/jpeg',.9));if(blob?.size>512000)blob=await new Promise(r=>cv.toBlob(r,'image/jpeg',.75));if(!blob||blob.type!=='image/jpeg'||blob.size>512000)throw Error('Impossible de compresser cette image. Essayez une autre photo.');
 return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(Error('Impossible de lire la photo convertie.'));r.readAsDataURL(blob);});
}
