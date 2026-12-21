import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const src=root+'vitrine/prestige/',dst=root+'administration/prestige-ui/';
mkdirSync(dst,{recursive:true});
for(const f of ['admin.js','admin-analytics.mjs','admin-workspace.mjs','admin-gazette.mjs','admin-pilot.mjs','pilot-model.mjs','concierge-catalog.mjs','prestige-matching.mjs','admin-pilot.css'])copyFileSync(src+f,dst+f);
const official='https://xn--mcascope-b1a.fr';
const html=readFileSync(src+'administration.html','utf8').replace('<body>','<body data-prestige-api="/api/admin?prestige=manage" data-session-api="/api/admin" data-login-url="/">')
 .replace('href="admin-pilot.css','href="/prestige-ui/admin-pilot.css').replace('src="admin.js','src="/prestige-ui/admin.js')
 .replace('href="administration.html"','href="/prestige.html"').replace('href="espace.html?admin=1"','href="'+official+'/prestige/espace.html?admin=1"')
 .replace('href="https://mecascope-administration.vercel.app/prestige-debug.html"','href="/prestige-debug.html"')
 .replace('<a href="admin-connexion.html">Connexion / déconnexion</a>','<a href="/">Session administrateur Mécascope</a>')
 .replace('href="https://mecascope-administration.vercel.app/"','href="/"').replace('href="/prestige/"','href="'+official+'/prestige/"')
 .replace('<h1 id="workspace-heading">Pilotage</h1>','<h1 id="workspace-heading">Pilotage</h1><p class="side-sub" style="padding:0;margin:3px 0">Tableau de bord administrateur</p>');
writeFileSync(root+'administration/prestige.html',html);
