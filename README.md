# Telebirding

<div align="center">
	<img src="webapp/icons/favicon-64x64.png" alt="Telebirding Logo" width="80"/>
	<br/>
	<b>Rakesh's Bird Watching & Photography Blog</b>
</div>
<br/>

**Telebirding** is a personal blog and digital catalogue documenting bird sightings from across the Indian subcontinent. It serves as a visual diary of avian encounters, featuring detailed logs, photography, and stories from various birding expeditions.

## 🌐 Live Site
Explore the catalogue online:
- **Primary**: [telebirding.info](https://telebirding.info)
- **Mirrors**: [Firebase](https://telebirding-49623.web.app) | [Netlify](https://telebirding.netlify.app)

## 📱 Mobile App (Android)
Access the bird database on the go.
- **[Google Play Store](https://play.google.com/store/apps/details?id=com.rakeshmalik.telebirding)**
- **APK Archive**: [Google Drive](https://drive.google.com/drive/folders/1UNogisKp3rtcOnigcibAPiNsQB-gZJpD?usp=drive_link) | [Dropbox](https://www.dropbox.com/scl/fo/5t1zgkn419ctlzkuacu3h/ACC-_MbfOOu151yPRRH25XU?rlkey=3tirqkq5xland2qx3dfa8hrda&st=0aosjy2b&dl=0)

## 📸 Features
- **Bird Feed**: A comprehensive timeline of bird sightings.
- **Interactive Map**: View sightings plotted on a map.
- **Stories**: Detailed blog posts and videos from birding trips (e.g., Ladakh, Uttarakhand, Rajasthan).
- **Insect ID Integration**: Links to the sister project, [Insect ID](https://github.com/rakeshmalik91/insect-id/blob/main/README.md).
- **Filtering & Sorting**: Filter by location, date, species name, and image grade.

## 🛠️ Technical Setup

The project is a static web app hosted on Firebase, using Vanilla JS, HTML, and CSS.

### Prerequisites
- **Node.js** (v20.x recommended)
- **Git LFS** (`git lfs install`)
- **Firebase CLI**
- **gsutil** (Google Cloud Storage utility)

### Local Development
1. **Install Git LFS & Clone the repository**:
   ```bash
   git lfs install
   git clone https://github.com/rakeshmalik91/telebirding.git
   ```
   *(See [Git LFS Usage Guide](docs/git-lfs.md) for pulling and managing tracked media assets.)*
2. **Setup Environment**:
   Run the setup script (Windows PowerShell):
   ```powershell
   ./setup.ps1
   ```
   *Alternatively, install Firebase tools globally: `npm install -g firebase-tools`*

3. **Run Locally**:
   ```bash
   firebase serve --only hosting
   ```
   Access at `http://localhost:5000`
   
### Testing
1. **Run All Tests (Web & Android)**:
   From the repository root:
   ```bash
   .\run_all_tests.bat
   # or via PowerShell
   .\run_all_tests.ps1
   ```

2. **Run Web Application Tests Directly**:
   ```bash
   cd webapp
   npm test
   ```
   *This uses **Vitest** with a **jsdom** environment to verify core utility functions and UI helpers.*

Both suites also run automatically in **GitHub Actions** (`.github/workflows/tests.yml`) on pushes to `dev`/`main` and on pull requests: the webapp job installs with `npm ci` and runs Vitest on Node 22; the Android job sets up JDK 17 + Android SDK 36 and runs `./gradlew test`.

3. **Generate Full Project Coverage**:
   ```bash
   npm run coverage
   ```
   *This generates a comprehensive report for all modules, including both **Public** and **Admin** features. Aim for 90%+ coverage on core application logic.*


### Deployment

Deployments are automated through **GitHub Actions**.

- **Hosting & Storage Rules**: Pushing to the `dev` branch or creating a PR automatically triggers the deployment of both Hosting and `storage.rules`.
- **Netlify**: `.github/workflows/netlify-deploy.yml` deploys to Netlify via the Netlify CLI, but only when manually triggered from the Actions tab (choose `production` to deploy and publish live, or `preview` for a draft URL). It requires the `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID` repository secrets.
- **Permissions Error**: If the GitHub Action fails with a `403 Permission denied` error on `firebasestorage.defaultBucket.get`, the Service Account lacks the required permissions.
  - Fix this by granting the **Firebase Admin** role to the GitHub Actions Service Account in the [Google Cloud IAM Console](https://console.cloud.google.com/iam-admin/iam?project=telebirding-49623).

To deploy manually (not recommended for rules):
```bash
firebase deploy
```

### Data Management
Data and media are stored in **Firebase Storage**, and large local media assets (`images/`, `videos/`, `featured-images/`) are tracked in Git via **Git LFS** (see [Git LFS Usage Guide](docs/git-lfs.md)).

**Local Asset Structure (`webapp/resources/`)**:
- `webapp/resources/data/`: JSON files (`birds.json`, `species.json`, `places.json`, etc.)
- `webapp/resources/images/`: Bird photography (`*.jpg`)
- `webapp/resources/videos/`: Sighting videos (`*.mp4`)
- `webapp/resources/featured-images/`: Highlight thumbnails
- `webapp/resources/dataset/`: Species ingestion staging pipeline

**CORS Configuration**:
To add a new domain for CORS access:
```bash
gsutil cors set cors.json gs://telebirding-49623.appspot.com
```
---
*Developed by Rakesh Malik*