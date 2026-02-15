# Installation - Mail Connector

Guide d'installation pour **Mail Connector** (connecteur Email uniquement, sans Audit).

## 1. Prérequis

- **Python** 3.10 ou supérieur
- **Node.js** 18+
- **PostgreSQL** (serveur local ou distant)
- **Redis** (pour Celery)

## 2. Base de données PostgreSQL

Créer la base et l’utilisateur si besoin :

```sql
CREATE DATABASE mail_connector_db;
-- Utilisateur par défaut : postgres
-- Mot de passe : postgres (à modifier en production)
```

Sous Windows (psql ou pgAdmin), créer la base `mail_connector_db` et noter l’utilisateur/mot de passe.

## 3. Configuration (.env)

À la racine du projet (`Mail-Connector`) :

```bash
cp env.example .env
```

Éditer `.env` et renseigner au minimum :

- **DB_NAME** = `mail_connector_db`
- **DB_USER** = `postgres`
- **DB_PASSWORD** = `postgres`
- **DB_HOST** = `localhost` (ou l’hôte de votre PostgreSQL)
- **FERNET_KEY** : clé pour le chiffrement des credentials (voir ci-dessous)

Générer une clé Fernet :

```bash
cd backend
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Copier le résultat dans `FERNET_KEY` dans `.env`.

## 4. Backend Django

```bash
cd backend
python -m venv .venv
```

Activer l’environnement virtuel :

- **Windows (PowerShell)** : `.\.venv\Scripts\Activate.ps1`
- **Windows (cmd)** : `.venv\Scripts\activate.bat`
- **Linux/macOS** : `source .venv/bin/activate`

Puis :

```bash
pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

Le serveur API tourne sur http://localhost:8000.

## 5. Celery (tâches asynchrones et planification)

Dans un **second terminal**, même répertoire `backend` et venv activé :

```bash
celery -A connectors worker -l info --pool=solo
```

Sous Windows, `--pool=solo` est recommandé.

Pour exécuter les connecteurs planifiés (Cron) :

```bash
celery -A connectors beat -l info
```

(Redis doit être démarré et configuré dans `.env` : REDIS_HOST, REDIS_PORT, REDIS_DB.)

## 6. Frontend

Dans un **troisième terminal** :

```bash
cd frontend
npm install
npm run dev
```

Le frontend est disponible sur http://localhost:5173.

## 7. Premier lancement

1. Ouvrir http://localhost:5173
2. Se connecter avec le compte créé via `createsuperuser`
3. Créer un connecteur Email (Marketplace → Nouveau connecteur)
4. Renseigner :
   - Nom, serveur IMAP (ex. `imap.gmail.com`), port (993 pour SSL)
   - Boîte (ex. INBOX), critères de recherche (ex. ALL), limite d’emails
   - Credentials en JSON : `{"host":"imap.gmail.com","port":993,"username":"...","password":"..."}`
5. Tester la connexion puis enregistrer
6. Exécuter manuellement ou activer une planification Cron

## Dépannage

- **Erreur de connexion PostgreSQL** : vérifier DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD dans `.env`.
- **Credentials invalides** : vérifier que FERNET_KEY est défini et que le JSON des credentials contient bien `host`, `port`, `username`, `password`.
- **Celery ne démarre pas** : vérifier que Redis est lancé et que REDIS_HOST/REDIS_PORT sont corrects.
- **CORS** : en dev, FRONTEND_URL=http://localhost:5173 suffit ; en production, mettre l’URL réelle du frontend.
