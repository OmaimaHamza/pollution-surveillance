
# Surveillance de la pollution et des déchets plastiques dans la rue

Détection automatique des déchets plastiques en temps réel à l'aide de **YOLOv8** et d'une simple caméra de rue.

---

## Contexte

Les déchets plastiques jetés dans les rues polluent l'environnement et dégradent le cadre de vie. Aujourd'hui, la surveillance se fait manuellement : elle est lente, coûteuse et ne permet pas de savoir précisément **où** et **quand** la pollution est la plus importante.

**Question du projet :** peut-on utiliser l'intelligence artificielle et une simple caméra pour détecter automatiquement les déchets dans une rue et mesurer le niveau de pollution en temps réel ?

---

## Objectifs

- Détecter les déchets présents dans les images d'une caméra de rue.
- Les classer en **8 catégories**.
- Faire fonctionner le système **en temps réel** sur un flux vidéo.
- Compter les déchets détectés et enregistrer les résultats pour estimer la pollution.

---

## Approche

Le projet repose sur la **détection d'objets** : le modèle dessine un rectangle autour de chaque déchet et lui attribue une catégorie. **YOLOv8 est le seul modèle d'IA utilisé** — il fait à la fois la détection et la classification en un seul passage.

| Élément | Choix | Pourquoi |
|---|---|---|
| Dataset | TACO | Photos de déchets réels déjà annotées (60+ catégories) |
| Modèle | YOLOv8 | Rapide et précis, adapté au temps réel |
| Classes | 8 classes regroupées | Un modèle plus simple, plus rapide et plus fiable |
| Zone | Rue | Caméra en temps réel placée dans les rues |

### Les 8 classes cibles

| ID | Classe | Description |
|---|---|---|
| 0 | `plastic_bottle` | Bouteilles plastique |
| 1 | `plastic_bag_wrapper` | Sachets, films, emballages plastique |
| 2 | `can` | Canettes, boîtes métalliques |
| 3 | `glass_bottle` | Bouteilles en verre |
| 4 | `paper_carton` | Papier, carton |
| 5 | `plastic_cup_container` | Gobelets, récipients plastique |
| 6 | `plastic_straw_utensil` | Pailles, ustensiles plastique |
| 7 | `plastic_cap_lid` | Bouchons, couvercles plastique |

---

## 🗂️ Structure du projet
