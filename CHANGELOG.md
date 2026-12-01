# Changelog

## 3.0 — Socle (1er décembre 2026)

Nouvelle version reconstruite de zéro (l'ancienne v2.8 est archivée sur la branche `archive-v2.8`).

- Nouvelle stack : React + TypeScript + Tailwind, Firebase (Firestore, Storage, connexion Google).
- Connexion avec Google : seul le compte de Clément a accès (règles de sécurité `firestore.rules` et `storage.rules`).
- Écran « Accès refusé » pour tout autre compte, avec l'identifiant du compte à copier.
- Cache local hors ligne : l'app continue de fonctionner sans réseau et resynchronise ensuite.
- Indicateur de synchro : « Enregistré », « Enregistrement… », « Hors ligne ».
- Navigation : Dashboard, Scellés, Gradées, Réglages (pages à venir en 3.2 → 3.4).
- Déploiement automatique sur GitHub Pages à chaque push sur `main`.
- L'ancienne version reste accessible sous `/v2/` jusqu'à validation de la migration.
