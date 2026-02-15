# Mail Connector

Application dédiée à la **récupération d'emails via IMAP**. Projet dérivé du framework Connectors, limité au connecteur Email et sans fonctionnalité Audit.

## Stack

- **Backend:** Django 5, Django REST Framework, JWT (Simple JWT), Celery, Redis, PostgreSQL
- **Frontend:** React 18, Vite, Tailwind CSS, Zustand, Axios
- **Connecteur:** IMAP (SSL/non-SSL), credentials chiffrés (Fernet)

## Prérequis

- Python 3.10+
- Node.js 18+
- PostgreSQL (base `mail_connector_db`)
- Redis

## Installation rapide

1. **Cloner / aller dans le projet**
   ```bash
   cd C:\Users\Augustin\Documents\GitHub\Mail-Connector
   ```

2. **Base de données**
   - Créer la base PostgreSQL : `mail_connector_db`
   - Utilisateur : `postgres`, mot de passe : `postgres` (ou configurer dans `.env`)

3. **Backend**
   ```bash
   cd backend
   python -m venv .venv
   .venv\Scripts\activate   # Windows
   pip install -r requirements.txt
   cp ../env.example ../.env   # puis éditer .env (FERNET_KEY, etc.)
   python manage.py migrate
   python manage.py createsuperuser
   python manage.py runserver
   ```

4. **Celery** (autre terminal)
   Worker 1 principal
   ```bash
   cd backend
   .venv\Scripts\activate
   celery -A connectors worker -l info --pool=solo
   ```

   Worker 2 secondaire (For planification)
   ```bash
   cd backend
   .venv\Scripts\activate
   celery -A connectors beat -l info
   ```
   

5. **Frontend**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

6. **Accès**
   - Frontend : http://localhost:5173  
   - API : http://localhost:8000/api/  
   - Connexion avec le compte créé via `createsuperuser`.

## Configuration

- Fichier **`.env`** à la racine (voir `env.example`).
- **DB_NAME** : `mail_connector_db`
- **DB_PASSWORD** : `postgres`
- **FERNET_KEY** : obligatoire pour le chiffrement des credentials. Générer avec :
  ```bash
  python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
  ```

## Fonctionnalités

- Création / édition / suppression de connecteurs Email (IMAP)
- Test de connexion, exécution manuelle ou planifiée (Cron)
- Logs d'exécution avec données récupérées (affichage, export CSV/JSON)
- Credentials chiffrés (Fernet)
- Pas d’audit (module Audit retiré)

## Documentation

Voir `docs/INSTALL.md` pour un guide d’installation détaillé.
