# Studia_beta1

Les cours, l'horaire et les examens des étudiants de la **Haute École Léonard de Vinci**, dans une app Windows.

> App faite par un étudiant. Ce n'est **pas** une app officielle de l'école. C'est une première beta : elle a été testée avec une fausse école et avec les pages publiques de Vinci, pas encore avec un vrai compte.

![Accueil](docs/accueil.png)

| Horaire | Cours |
|---|---|
| ![Horaire](docs/horaire.png) | ![Cours](docs/cours.png) |

## Installer

1. Dans **Releases**, télécharge `Studia_beta1-0.1.0-installation.exe` (Windows 10 ou 11, 64 bits).
2. Lance-le. L'app n'est pas signée : si Windows affiche un avertissement, choisis « Informations complémentaires », puis « Exécuter quand même ».
3. Connecte-toi avec ton adresse `@student.vinci.be`. À « Rester connecté ? », réponds « Oui ».
4. Choisis ton groupe précis, par exemple `1BIN2` plutôt que `1BIN`.

## Ce que fait l'app

- Cours de MooVin' : fichiers, devoirs, forums, notes, nouveautés, échéances, signets, recherche.
- Horaire et examens, lus dans l'horaire public de l'école et mis à jour tout seuls.
- Fichiers rangés par cours dans `Téléchargements\Studia Vinci`. Une copie annotée n'est jamais écrasée.
- Six couleurs, mode clair et mode sombre.

## Tes données

- La connexion se fait sur la page officielle de Microsoft : l'app ne voit pas ton mot de passe.
- Les cours, l'horaire et la clé d'accès restent sur ton PC. La clé est chiffrée par Windows.
- L'app ne parle qu'au Moodle et à l'horaire de l'école, et aux sites que tu ouvres toi-même.

## Pour les développeurs

Electron, sans autre bibliothèque. Il faut Node.js 24 ou plus.

```bash
npm install
npm start          # lance l'app
npm test           # tests des calculs
npm run dist       # fabrique l'installateur dans dist/
```

- `src/main/schools.js` : une entrée par école. Une autre école sous Moodle s'ajoute là, avec un lecteur d'horaire si elle n'utilise pas CELCAT.
- `src/main` : connexion, synchronisation, téléchargements. `src/ui` : les écrans. `src/commun` : les calculs partagés.
- `tests/app/lancer.sh` (macOS) : essaie l'app entière avec une fausse école.
