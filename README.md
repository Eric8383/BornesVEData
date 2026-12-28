# Liste des bornes de recharge de France

Liste fabriquée automatiquement chaque jeudi pour l'appli « Bornes VE », à partir de la base nationale des bornes de recharge (IRVE) publiée sur [data.gouv.fr](https://www.data.gouv.fr/fr/datasets/base-nationale-des-irve-infrastructures-de-recharge-pour-vehicules-electriques/), Licence Ouverte 2.0.

- Branche `liste` : `france.zip` (la liste, en carrés d'un demi-degré), `version.json` (date, nombre de stations, empreinte) et `noyau.json` (les stations déjà rangées dans l'appli, complétées par la base nationale).
- Quand la base ne donne pas de rue, l'adresse connue la plus proche est prise dans la [Base Adresse Nationale](https://adresse.data.gouv.fr/) (Licence Ouverte), avec sa distance.
- `outils/` : les scripts qui la fabriquent et la contrôlent. `outils/assets/bornes.json` sert seulement à ne pas répéter les stations déjà rangées dans l'appli ; quelques-unes viennent d'Open Charge Map (CC BY 4.0) et d'OpenStreetMap (© contributeurs, ODbL).
- Refaire la liste tout de suite : Actions > « Liste des bornes de France » > Run workflow.
