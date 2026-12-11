# Inventaire Mécascope (administration)
 
## Pilote et droit d’accès
Les sources Renew du pilote sont des liens de consultation manuelle. Le nombre « repérées » correspond au compteur du catalogue d’occasion filtré par concession, parfois sur des sites annexes. Ni le stock physique, ni les doublons entre sites, ni l’autorisation d’import ne se déduisent de ce chiffre. Aucun flux Renew n’est actif.
 
Un nouveau garage est enregistré sans accès automatique. Pour le connecter, un opérateur doit vérifier l’autorisation du détenteur du flux pour une réutilisation privée, les formats, le périmètre de la concession, l’URL HTTPS officielle (pas de redirection, accès interne ou jeton dans l’URL) et les limites techniques. Consigner ce justificatif côté serveur dans `authorized_basis`, puis renseigner l’URL approuvée `authorized_url` en base privée. Ne cocher `allow_photo` qu’en présence de droits documentés. Les sources sans flux autorisé ne sont jamais interrogées par le moteur. Le pilote accepte un flux JSON déjà formaté; les flux partenaires dans d’autres formats nécessitent un adaptateur spécifique.
 
## Contrat JSON
Instantané complet par concession : objet avec `catalog_url` (URL exacte de la source enregistrée), `complete: true`, `count` (nombre exact de lignes), et `vehicles` (tableau, 1 000 lignes maximum). Pour chaque ligne : `id` stable chez cette source, `url` HTTPS de l’annonce originale, `make`, `model`; facultatifs `vin`, `trim`, `year`, `mileage` (km), `price` (EUR), `engine`, `fuel`, `transmission`, `power_kw`, `listed_at` (AAAA-MM-JJ), `photo_url`. Pas d’identifiants clients, de cookies ni de données personnelles dans un flux.
 
L’identité est consolidée sur le VIN valide (stocké sous forme d’empreinte) ou l’URL exacte sans fragment, jamais par ressemblance. Sans identifiant commun, une copie sur un autre site peut ne pas être dédupliquée. Les favoris sont privés par administrateur. Les rattachements restent internes au dossier véhicule et n’envoient aucun message au client. Les distances sont approximatives, de centre à centre, pas routières.
 
## Horaires et échecs
Le cycle commence à 6 h Europe/Paris via Supabase Cron et traite par lots pendant la première heure. Le bouton manuel ne contacte que les mêmes sources autorisées, avec une temporisation par source. Une réponse partielle, mal formée ou échouée donne « À vérifier » et ne compte pas comme un retrait. Deux instantanés complets successifs où une annonce manque la marquent « Retirée »; aucune suppression physique. Une annonce active dans le flux n’est pas une garantie de disponibilité confirmée par le vendeur.
