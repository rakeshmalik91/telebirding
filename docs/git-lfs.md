# Git LFS Usage Guide

Telebirding uses **Git Large File Storage (Git LFS)** to track large binary media assets without bloating the core Git history.

---

## 📦 Tracked Directories

Configured in [`.gitattributes`](../.gitattributes):

- `webapp/resources/images/**` — Bird/wildlife sighting photographs (`*.jpg`)
- `webapp/resources/videos/**` — Sighting videos (`*.mp4`)
- `webapp/resources/featured-images/**` — Home page featured carousel images (`*.jpg`)

---

## 🛠️ One-Time Setup

1. **Install Git LFS** (if not already installed):
   - **Windows (winget)**:
     ```powershell
     winget install GitHub.GitLFS
     ```
   - **macOS (Homebrew)**:
     ```bash
     brew install git-lfs
     ```
   - **Linux (Debian/Ubuntu)**:
     ```bash
     sudo apt-get install git-lfs
     ```

2. **Initialize Git LFS hooks** (once per machine/user):
   ```bash
   git lfs install
   ```

---

## 🔄 Common Workflows

### Cloning the Repository
With Git LFS installed and initialized, a normal clone downloads LFS files automatically:
```bash
git clone https://github.com/rakeshmalik91/telebirding.git
```

If you cloned before installing Git LFS (and see small ~130-byte text pointer files instead of images/videos), pull the actual binary objects:
```bash
git lfs install
git lfs pull
```

### Pulling Updates
`git pull` automatically fetches updated LFS objects for the checked-out branch. To manually sync all LFS objects:
```bash
git lfs pull
```

### Adding or Updating Media Files
Add, edit, or delete files inside `webapp/resources/images/`, `webapp/resources/videos/`, or `webapp/resources/featured-images/` and commit normally:
```bash
git add webapp/resources/images/my-new-photo.jpg
git commit -m "chore: add sighting photo"
```
Git LFS automatically intercepts matching paths via `.gitattributes` and stores only lightweight pointers in Git.

### Inspecting LFS Status & Files
- **List files tracked by LFS**:
  ```bash
  git lfs ls-files
  ```
- **Check pending LFS uploads/modifications**:
  ```bash
  git lfs status
  ```
- **Verify `.gitattributes` rules match a file**:
  ```bash
  git check-attr filter webapp/resources/images/example.jpg
  # Expected: webapp/resources/images/example.jpg: filter: lfs
  ```

### Migrating an Existing Non-LFS File to LFS
If a binary file in a newly added LFS path was previously committed as a regular Git blob, re-index it as an LFS pointer:
```bash
git rm --cached path/to/file
git add path/to/file
git commit -m "chore: move file to git lfs"
```

---

## 🤖 CI/CD (GitHub Actions)

The Firebase Hosting workflows ([`firebase-hosting-merge.yml`](../.github/workflows/firebase-hosting-merge.yml) and [`firebase-hosting-pull-request.yml`](../.github/workflows/firebase-hosting-pull-request.yml)) configure `actions/checkout` with `lfs: true` so real media assets (not pointer files) are available during deployment.
