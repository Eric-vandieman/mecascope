import {copyFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const base=new URL('../',import.meta.url),target=new URL('prestige/vendor/',base);
mkdirSync(fileURLToPath(target),{recursive:true});
copyFileSync(new URL('node_modules/heic2any/dist/heic2any.min.js',base),new URL('heic2any-0.0.4.min.js',target));
copyFileSync(new URL('node_modules/heic2any/LICENSE.md',base),new URL('heic2any-LICENSE.md',target));
