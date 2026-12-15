# Prospection Mécascope

- Source initiale : une recherche Tavily basic par passage (au maximum une par 55 minutes). Environ 720 à 744 recherches par mois pour le cron seul ; la consommation s'ajoute à la recherche de pièces. Vérifier le quota avant activation.
- Aucun accès derrière connexion, aucun contournement Facebook, aucun message automatique. Résultats du moteur indexés et datés à l'heure/minute, âge maximal trois heures, dates indicatives (pas de garantie de publication réelle). Vérification manuelle indispensable. Exclut Leboncoin et enchères.
- SQL : appliquer prospection-schema.sql à mecascope-production après validation, contrôler permissions (aucune lecture anon), confirmer l'API authentifiée. Ne lancer prospection-hourly.sql qu'après validation du déploiement de production. Les alertes utilisent le système de notifications existant.
- Tests : node --test administration/tests/prospecting.test.mjs ; node --check sur les scripts modifiés. Vérifier accès sans cookie (401), secret cron invalide (403), badge, changement de statut, aucun doublon, résultat vide, panne/quota Tavily, réception Push sur un appareil abonné. Aucun faux prospect en production.
- Conversion : le statut converti est déclaratif, pas de création automatique de client. Les utilisateurs doivent respecter les règles des groupes et la confidentialité ; aucun enrichissement d'identité.
- Désactivation : select cron.unschedule('meca-prospection-hourly'); conserver les données existantes.
