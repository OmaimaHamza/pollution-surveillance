# Système Intelligent de Détection, Quantification et Surveillance Géospatiale des Déchets Urbains à Marrakech

**Projet de Fin de module** — Master Intelligence Artificielle (Faculté des Sciences Semlalia, Université Cadi Ayyad — Marrakech)  
**Équipe :** Oumaima Hamza et doaa Haji
**Statut :** Bilan d'étape (Décembre 2026)

---

## 1. Présentation du Projet

Ce projet vise à concevoir et développer une solution d'aide à la décision pour la **surveillance et la gestion des déchets urbains à Marrakech**. Le système repose sur un modèle de vision par ordinateur (**YOLOv8s** exporté en **ONNX** avec suivi multi-objets **ByteTrack**) capable de distinguer deux catégories de déchets (`dechet_isole` et `dechet_non_isole`), couplé à un backend **FastAPI** et une interface web cartographique interactive.

---

## 2. État d'Avancement Réalisé

### 2.1 Préparation des Données & Expérimentations sur TACO
1. **Collecte & environnement :** Exploration de la structure du dataset **TACO** (*Trash Annotations in Context*) et configuration des environnements GPU (Google Colab / Kaggle).
2. **Conversion au format YOLOv8 :** Transformation des annotations CSV de TACO vers le format normalisé attendu par YOLOv8 (`class_id x_center y_center width height`).
3. **Configuration (`data.yaml`) :** Structuration des répertoires `train` / `val` et définition des classes.
4. **Expérimentations uniquement sur TACO :**

| Cas testé | Modèle & Résolution | Classes | Résultats (`val`) | Observation |
| :--- | :--- | :---: | :--- | :--- |
| **Cas 1 — Baseline** | `YOLOv8n` (`imgsz=640`) | 8 classes | `mAP@50 = 0.2465`, `P = 0.3070`, `R = 0.3309` | Petits objets peu visibles en 640 px. |
| **Cas 2 — Haute résolution** | `YOLOv8n` (`imgsz=1024`, `cos_lr`) | 8 classes | `mAP@50 = 0.3514`, `P = 0.4490`, `R = 0.3553` | Gain net (+10,5 pts) en 1024 px. |
| **Cas 3 — Modèle `s` & fusion** | `YOLOv8s` (`imgsz=1024`) | 5 classes | `mAP@50 = 0.3797`, `P = 0.4098`, `R = 0.4440` | Meilleur rappel multi-classes. |
| **Cas 4 — Classe unique** | `YOLOv8s` (`imgsz=1024`) | 1 classe | `mAP@50 = 0.6057` (`0.9014` train), `P = 0.6930`, `R = 0.5849` | Écart train/val marqué ; limite sur les amas compacts. |

---

### 2.2 Fusion Multi-Datasets et Modèle Final à 2 Classes
Lors des tests terrain/images riches en déchets, le modèle entraîné uniquement sur TACO détectait surtout les objets isolés et manquait les accumulations compactes (tas d'ordures, sacs regroupés, bennes débordantes). Nous avons donc intégré un second dataset spécialisé et défini **2 classes** :
* **`0: dechet_isole`** — déchets individuels distincts (issus de TACO).
* **`1: dechet_non_isole`** — accumulations compactes, tas d'ordures et bennes débordantes.

#### Résultats Globaux (`YOLOv8s`, `imgsz=1024`)

| Split | `mAP@50` | `mAP@50-95` | `Precision` | `Recall` | `F1-Score` | Inférence (`ms/img`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **TRAIN** | `0.7773` | `0.4664` | `0.7658` | `0.7031` | `0.7331` | `26.73` |
| **VAL** | `0.5686` | `0.3199` | `0.6531` | `0.5328` | `0.5868` | `27.36` |

#### Performances par Classe (`VAL`)

| Classe | `Precision` | `Recall` | `mAP@50` | `mAP@50-95` |
| :--- | :---: | :---: | :---: | :---: |
| **`0: dechet_isole`** | `0.6381` | `0.6229` | `0.6118` | `0.3960` |
| **`1: dechet_non_isole`** | `0.6680` | `0.4427` | `0.5254` | `0.2438` |

Le modèle a été exporté en **ONNX** (`yolov8s_dechet_2cls_best.onnx`) et validé sur des images et séquences vidéo de test.

---

### 2.3 Architecture Serveur & Interface Géospatiale (v1)
* **Backend (`backend/server.py`) :** API **FastAPI** exécutant l'inférence **ONNX Runtime** + suivi **ByteTrack** sur deux routes (`/api/analyze-video` et `/api/analyze-stream`), avec encodage vidéo H.264 (`ffmpeg`) et calcul automatique du niveau de criticité.
* **Interface Web Marrakech (`frontend/`) :**
  * Carte interactive de Marrakech avec marqueurs colorés selon l'état de propreté : **Rouge** (alerte / présence de tas ou seuil critique dépassé), **Jaune** (présence modérée à surveiller), **Vert** (zone propre).
  * Consultation au clic sur chaque point : vidéo annotée, compteurs par classe (`dechet_isole` / `dechet_non_isole`) et graphiques d'évolution temporelle.
  * Ajout d'une nouvelle zone géographique sur Marrakech avec sélection de source (**Flux Caméra / Stream** ou **Simulation Vidéo**).

---

## 3. Structure du Dépôt

```text
├── README.md                          # Documentation générale et bilan d'étape
├── docs/                              # Rapport d'état d'avancement (.docx)
├── notebooks/                         # Notebooks de préparation TACO & entraînement YOLOv8
├── backend/                           # Serveur FastAPI, inférence ONNX & suivi ByteTrack
│   ├── server.py
│   └── waste_2classes.yaml
│   └── yolov8s_dechet_2cls_best.onnx
│   └── yolov8s_dechet_2cls_best.pt
├── frontend/                          # Application web cartographique (React / TypeScript)
└── tests/                             # Jeux de tests de validation
    ├── images/                        # Images de test (déchets isolés et non isolés)
    └── videos/                        # Vidéos courtes de test / simulation
