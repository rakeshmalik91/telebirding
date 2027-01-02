import urllib.request
import urllib.parse
import json
import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
firestoragePath = "https://firebasestorage.googleapis.com/v0/b/telebirding-49623.appspot.com/o/"
dataDir = "data"
resourcesDir = ROOT / "webapp" / "resources"
BUCKET_NAME = "telebirding-49623.appspot.com"
IMAGE_PREFIXES = ("images/", "featured-images/")


def _load_storage_client(credentials_path):
    """Return an authenticated GCS client, or None if unavailable."""
    try:
        from google.cloud import storage
    except ImportError:
        return None
    try:
        if credentials_path and Path(credentials_path).is_file():
            return storage.Client.from_service_account_json(str(credentials_path))
        return storage.Client()
    except Exception:
        return None


def _build_remote_size_map(client):
    """List remote image blobs once; return {blob_name: size}."""
    size_map = {}
    if client is None:
        return size_map
    bucket = client.bucket(BUCKET_NAME)
    for prefix in IMAGE_PREFIXES:
        try:
            for blob in bucket.list_blobs(prefix=prefix):
                if blob.name.endswith("/"):
                    continue
                size_map[blob.name] = blob.size
        except Exception as e:
            print(f"Warning: Could not list remote {prefix}: {e}")
    return size_map


def _remote_size(url):
    """Return the remote Content-Length for a media URL, or None if unknown."""
    try:
        req = urllib.request.Request(url, method="HEAD")
        with urllib.request.urlopen(req, timeout=15) as resp:
            val = resp.headers.get("Content-Length")
            return int(val) if val else None
    except Exception:
        return None


def _download_image(src, dst_path, update_modified, remote_size_map=None):
    """Download an image unless it exists locally and is unchanged."""
    if dst_path.is_file() and not update_modified:
        return
    media_rel = str(dst_path.relative_to(resourcesDir))
    if update_modified and dst_path.is_file():
        remote_size = None
        if remote_size_map is not None:
            remote_size = remote_size_map.get(media_rel)
        else:
            remote_size = _remote_size(src)
        if remote_size is not None:
            local_size = dst_path.stat().st_size
            if remote_size == local_size:
                return
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    print(f"Downloading {dst_path.relative_to(ROOT)} ...")
    try:
        urllib.request.urlretrieve(src, str(dst_path))
    except Exception as e:
        print(f"Warning: Could not download {dst_path.relative_to(ROOT)}: {e}")


print(f'\nBacking up data and images from Firebase Storage ...\n{"-"*50}\n')

parser = argparse.ArgumentParser(description="Backup data and images from Firebase Storage.")
parser.add_argument("--update-modified", "-u", action="store_true",
                    help="Re-download images that exist locally but differ remotely (by size).")
parser.add_argument("--credentials", default="service-account.json",
                    help="Path to GCS service-account JSON (default: service-account.json in project root).")
parser.add_argument("-y", "--yes", action="store_true",
                    help="Non-interactive: delete unused images without prompting.")
args, _ = parser.parse_known_args()
update_modified = args.update_modified
non_interactive = args.yes

remote_size_map = None
if update_modified:
    client = _load_storage_client(args.credentials)
    if client is not None:
        remote_size_map = _build_remote_size_map(client)
        print(f"Got remote sizes for {len(remote_size_map)} image(s).")
    else:
        print("Notice: no GCS credentials available; falling back to per-image HEAD checks.")

for mode in ["bird", "insect", "reptile"]:
	for filename in ["sightings", "species", "families", "likes"]:
		src = firestoragePath + dataDir + "%2F" + mode + "-" + filename + ".json?alt=media"
		dst_path = resourcesDir / dataDir / f"{mode}-{filename}.json"
		print(f"Downloading {dst_path.relative_to(ROOT)} ...")
		dst_path.parent.mkdir(parents=True, exist_ok=True)
		try:
			urllib.request.urlretrieve(src, str(dst_path))
			with open(dst_path, 'r', encoding='utf-8') as f:
				content = json.load(f)
			with open(dst_path, 'w', encoding='utf-8') as f:
				json.dump(content, f, indent=4, ensure_ascii=False)
		except Exception as e:
			print(f"Notice: {dst_path.name} not found or could not be downloaded from storage ({e}); keeping local file.")
	sightings_path = resourcesDir / dataDir / f"{mode}-sightings.json"
	if sightings_path.is_file():
		with open(sightings_path, 'r', encoding='utf-8') as f:
			data = json.load(f)
		for sighting in data.get('sightings', []):
			for media in sighting.get('media', []):
				media_rel = media.get('src') if ('type' not in media or media['type'] == 'image') else media.get('thumbnail')
				if media_rel:
					src = firestoragePath + media_rel.replace('/', '%2F') + "?alt=media"
					dst_path = resourcesDir / media_rel
					_download_image(src, dst_path, update_modified, remote_size_map)

# Download places.json
places_src = firestoragePath + dataDir + "%2Fplaces.json?alt=media"
places_dst = resourcesDir / dataDir / "places.json"
print(f"Downloading {places_dst.relative_to(ROOT)} ...")
places_dst.parent.mkdir(parents=True, exist_ok=True)
countries = set()
try:
	urllib.request.urlretrieve(places_src, str(places_dst))
	with open(places_dst, 'r', encoding='utf-8') as f:
		places_content = json.load(f)
	with open(places_dst, 'w', encoding='utf-8') as f:
		json.dump(places_content, f, indent=4, ensure_ascii=False)
	countries.update(places_content.get('countries', {}).keys())
except Exception as e:
	print(f"Error downloading places.json: {e}")

# Download site-data.json and stories.json
for filename in ["site-data.json", "stories.json"]:
	file_src = firestoragePath + dataDir + "%2F" + filename + "?alt=media"
	file_dst = resourcesDir / dataDir / filename
	print(f"Downloading {file_dst.relative_to(ROOT)} ...")
	file_dst.parent.mkdir(parents=True, exist_ok=True)
	try:
		urllib.request.urlretrieve(file_src, str(file_dst))
		with open(file_dst, 'r', encoding='utf-8') as f:
			content = json.load(f)
		with open(file_dst, 'w', encoding='utf-8') as f:
			json.dump(content, f, indent=4, ensure_ascii=False)
	except Exception as e:
		print(f"Notice: {file_dst.name} not found or could not be downloaded from storage ({e}); keeping local file.")

# Download featured images referenced in site-data.json
site_data_path = resourcesDir / dataDir / "site-data.json"
if site_data_path.is_file():
	try:
		with open(site_data_path, 'r', encoding='utf-8') as f:
			site_data = json.load(f)
		for item in site_data.get('featured', []):
			media_rel = item.get('src')
			if media_rel:
				src = firestoragePath + media_rel.replace('/', '%2F') + "?alt=media"
				dst_path = resourcesDir / media_rel
				_download_image(src, dst_path, update_modified, remote_size_map)
	except Exception as e:
		print(f"Notice: Could not parse site-data.json for media: {e}")

# Download story images referenced in stories.json
stories_path = resourcesDir / dataDir / "stories.json"
if stories_path.is_file():
	try:
		with open(stories_path, 'r', encoding='utf-8') as f:
			stories_data = json.load(f)
		for story in stories_data.get('stories', []):
			for img in story.get('images', []):
				if img:
					src = firestoragePath + img.replace('/', '%2F') + "?alt=media"
					dst_path = resourcesDir / img
					_download_image(src, dst_path, update_modified, remote_size_map)
	except Exception as e:
		print(f"Notice: Could not parse stories.json for media: {e}")

# Also discover any locally known geo countries
geo_dir = resourcesDir / dataDir / "geo"
geo_dir.mkdir(parents=True, exist_ok=True)
if geo_dir.exists():
	for f in geo_dir.glob("*.json"):
		countries.add(f.stem)

# Download geo/{country}.json for all countries
for country in sorted(countries):
	geo_src = firestoragePath + "data%2Fgeo%2F" + urllib.parse.quote(country) + ".json?alt=media"
	dst_path = geo_dir / f"{country}.json"
	print(f"Downloading {dst_path.relative_to(ROOT)} ...")
	try:
		urllib.request.urlretrieve(geo_src, str(dst_path))
		with open(dst_path, 'r', encoding='utf-8') as f:
			content = json.load(f)
		with open(dst_path, 'w', encoding='utf-8') as f:
			json.dump(content, f, indent=4, ensure_ascii=False)
	except Exception as e:
		print(f"Notice: Could not download remote geo/{country}.json: {e}")

# Clean up obsolete monolithic geo files if they exist locally
for legacy_file in ["geo-countries.json", "geo-states.json"]:
	legacy_path = resourcesDir / dataDir / legacy_file
	if legacy_path.exists():
		try:
			legacy_path.unlink()
			print(f"Removed legacy {legacy_file}")
		except Exception:
			pass



print(f'\nChecking for local unused images ...\n{"-"*50}\n')

def _collect_referenced_images(root):
	"""Collect referenced image paths from data JSON and project files.
	Returns a set of resolved absolute Paths."""
	import re
	refs = set()
	# 1) Extract from JSON data files (walk objects looking for any image references)
	for json_path in (root / 'webapp' / 'resources' / 'data').glob('*.json'):
		try:
			obj = json.loads(json_path.read_text(encoding='utf8'))
		except Exception:
			continue
		def walk(o):
			if isinstance(o, str):
				if o.startswith('images/') or o.startswith('featured-images/'):
					refs.add((root / 'webapp' / 'resources' / o).resolve())
				elif 'images/' in o:
					# e.g. resources/images/... or webapp/resources/images/...
					rel = o.split('images/', 1)[1]
					refs.add((root / 'webapp' / 'resources' / 'images' / rel).resolve())
			elif isinstance(o, dict):
				for v in o.values():
					walk(v)
			elif isinstance(o, list):
				for i in o:
					walk(i)
		walk(obj)

	# 2) Search project text files (excluding build/dependency dirs) for occurrences of images/
	skip_dirs = {'node_modules', '.git', '.gradle', 'build', '.idea', '.vscode', 'images', 'featured-images', 'videos'}
	pattern = re.compile(r"(?:images)/[A-Za-z0-9_\-\./()\[\]@,]+?\.(?:jpg|jpeg|png|gif|webp|svg|bmp|tif|tiff|ico|heic)", re.I)
	import os
	for dirpath, dirnames, filenames in os.walk(root):
		dirnames[:] = [d for d in dirnames if d not in skip_dirs]
		for fn in filenames:
			ext = os.path.splitext(fn)[1].lower()
			if ext in {'.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.tif', '.tiff', '.ico', '.heic', '.mp4', '.class', '.jar'}:
				continue
			p = Path(dirpath) / fn
			try:
				text = p.read_text(encoding='utf8', errors='ignore')
			except Exception:
				continue
			for m in pattern.findall(text):
				refs.add((root / 'webapp' / 'resources' / m).resolve())

	return refs


def _find_local_image_files(root, folders=('images',)):
	"""Return list of local image Paths under the specified folders."""
	exts = {'.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.tif', '.tiff', '.ico', '.heic'}
	files = []
	for folder in folders:
		d = root / 'webapp' / 'resources' / folder
		if not d.exists():
			continue
		for p in d.rglob('*'):
			if p.is_file() and p.suffix.lower() in exts:
				files.append(p.resolve())
	return files


def _cleanup_unused_images(root, yes=False, folders=('images',)):
	"""Detect unused local images and optionally delete them after confirmation.
	Returns number of files deleted."""
	refs = _collect_referenced_images(root)
	local = _find_local_image_files(root, folders=folders)
	unused = [p for p in local if p not in refs]
	if not unused:
		print('No unused images found.')
		return 0

	print('\nFound {} unused image(s):'.format(len(unused)))
	for p in sorted(unused):
		print('  -', p.relative_to(root))

	if not yes:
		resp = input('\nDelete these files? [y/N]: ').strip().lower()
		if resp not in ('y', 'yes'):
			print('Aborted: no files were deleted.')
			return 0

	deleted = 0
	for p in unused:
		try:
			p.unlink()
			deleted += 1
		except Exception as e:
			print('Failed to delete', p, ':', e)
	print('\nDeleted {} file(s).'.format(deleted))
	return deleted


if __name__ == '__main__':
	# when run as a script, behave as before (download), then run cleanup prompt
	# run cleanup after downloads (honors -y/--yes set via argparse above)
	_cleanup_unused_images(ROOT, yes=non_interactive)
