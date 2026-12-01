#!/usr/bin/env python3
"""
Prépare le « pack de migration » v2.8 → v3 (reproductible).

Entrée  : l'export JSON de l'ancienne Realtime Database (fichier de Clément).
Sortie  : migration/pack-migration-AAAA-MM-JJ.zip contenant
          - manifest.json : fiches nettoyées + totaux de contrôle + avertissements
          - images/<id>.webp et images/<id>_thumb.webp

Rien n'est écrit en ligne : le pack est ensuite importé par Clément depuis
l'app (Réglages → Migration), avec essai à blanc avant écriture.

Usage : python3 -I scripts/build-migration-pack.py <export.json> [dossier_sortie]
"""
import base64
import io
import json
import os
import ssl
import sys
import urllib.request
import zipfile
from datetime import datetime, timezone

from PIL import Image, ImageOps

FULL_MAX = 1200  # px, côté le plus long
THUMB_MAX = 400
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

SEALED_TYPES = ['ETB', 'Display', 'Booster', 'Coffret', 'Coffret Ultra Premium', 'Bundle', 'Tinbox',
                'Pokebox', 'Duo pack', 'Tri pack', 'Produit dérivé']
LANGUES = ['FR', 'JAP', 'EN', 'CHI', 'KOR']
NOTES = ['10', '9.5', '9', '8.5', '8', '7', 'En cours']


def ssl_ctx():
    ca = '/root/.ccr/ca-bundle.crt'
    return ssl.create_default_context(cafile=ca) if os.path.exists(ca) else ssl.create_default_context()


def download(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'image/*,*/*;q=0.8'})
    with urllib.request.urlopen(req, timeout=30, context=ssl_ctx()) as r:
        return r.read()


def to_webp(raw, max_side, quality):
    img = Image.open(io.BytesIO(raw))
    img = ImageOps.exif_transpose(img)
    if img.mode not in ('RGB', 'RGBA'):
        img = img.convert('RGBA' if 'A' in img.getbands() or img.mode == 'P' else 'RGB')
    img.thumbnail((max_side, max_side), Image.LANCZOS)
    out = io.BytesIO()
    img.save(out, 'WEBP', quality=quality, method=6)
    return out.getvalue(), img.size


def num(v):
    if v is None or v == '':
        return None
    try:
        return round(float(v), 2)
    except (TypeError, ValueError):
        return None


def clean_list(v):
    if isinstance(v, dict):
        v = list(v.values())
    return [x for x in (v or []) if x]


def main():
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else 'migration'
    raw = json.load(open(src, encoding='utf-8'))
    coll = raw.get('collection', raw)
    sealed_raw = clean_list(coll.get('sealed'))
    graded_raw = clean_list(coll.get('graded'))
    exported_at = coll.get('lastUpdated')
    price_date = (exported_at or datetime.now(timezone.utc).isoformat())[:10]

    warnings = []
    images = {}  # chemin dans le zip -> octets
    image_report = {'copiees': 0, 'echecs': []}

    def process_image(item_id, nom, source):
        """Retourne le bloc image du manifeste (ou None)."""
        if not source:
            return None
        try:
            if source.startswith('data:'):
                data = base64.b64decode(source.split(',', 1)[1])
                origin = 'photo intégrée (base64)'
            else:
                data = download(source)
                origin = source
            full, size = to_webp(data, FULL_MAX, 82)
            thumb, _ = to_webp(data, THUMB_MAX, 75)
            images[f'images/{item_id}.webp'] = full
            images[f'images/{item_id}_thumb.webp'] = thumb
            image_report['copiees'] += 1
            return {'file': f'images/{item_id}.webp', 'thumb': f'images/{item_id}_thumb.webp',
                    'width': size[0], 'height': size[1], 'origin': origin}
        except Exception as e:  # noqa: BLE001
            image_report['echecs'].append({'id': item_id, 'nom': nom, 'source': source[:120], 'erreur': str(e)[:120]})
            # On garde le lien d'origine pour ne rien perdre.
            return {'externalUrl': source} if not source.startswith('data:') else None

    sealed = []
    for x in sealed_raw:
        stock = int(num(x.get('stock')) or 0)
        qte = int(num(x.get('qteRevente')) or 0)
        invest = bool(x.get('invest'))
        if qte > stock:
            warnings.append(f"Scellé « {x['nom']} » : quantité à vendre ({qte}) plafonnée au stock ({stock}).")
            qte = stock
        if not invest:
            qte = 0
        if x.get('type') not in SEALED_TYPES:
            warnings.append(f"Scellé « {x['nom']} » : type inconnu « {x.get('type')} ».")
        if x.get('langue') not in LANGUES:
            warnings.append(f"Scellé « {x['nom']} » : langue inconnue « {x.get('langue')} ».")
        pm = num(x.get('prixMarche'))
        if pm is None:
            warnings.append(f"Scellé « {x['nom']} » : prix marché manquant (restera « manquant »).")
        sealed.append({
            'id': str(x['id']),
            'nom': (x.get('nom') or '').strip(),
            'type': x.get('type'),
            'langue': x.get('langue'),
            'prixAchat': num(x.get('prixAchat')) or 0,
            'stock': stock,
            'prixMarche': pm,
            'prixMarcheMaj': price_date if pm is not None else None,
            'prixMarcheSource': 'manuel' if pm is not None else None,
            'revente': invest,
            'qteRevente': qte,
            'notes': x.get('notes') or '',
            'dateAjout': x.get('dateAjout') or price_date,
            'image': process_image(str(x['id']), x.get('nom'), x.get('image')),
        })

    graded = []
    for x in graded_raw:
        note = (x.get('note') or '').strip()
        if note not in NOTES:
            warnings.append(f"Carte « {x['nom']} » : note « {note or 'vide'} » non reconnue → laissée vide, à compléter.")
            note = None
        pm = num(x.get('prixMarche'))
        if pm is None:
            warnings.append(f"Carte « {x['nom']} » : prix marché manquant (restera « manquant »).")
        graded.append({
            'id': str(x['id']),
            'nom': (x.get('nom') or '').strip(),
            'note': note,
            'gradeur': x.get('gradeur'),
            'langue': x.get('langue'),
            'numero': (x.get('numero') or '').strip(),
            'prixAchat': num(x.get('prixAchat')) or 0,
            'prixMarche': pm,
            'prixMarcheMaj': price_date if pm is not None else None,
            'prixMarcheSource': 'manuel' if pm is not None else None,
            'notes': x.get('notes') or '',
            'dateAjout': x.get('dateAjout') or price_date,
            'image': process_image(str(x['id']), x.get('nom'), x.get('photo') or x.get('image')),
        })

    # Totaux de contrôle calculés sur les données D'ORIGINE (avant nettoyage)
    def totals(s, g, key_stock='stock'):
        return {
            'scelles': len(s),
            'scellesUnites': sum(int(num(i.get(key_stock)) or 0) for i in s),
            'scellesInvesti': round(sum((num(i.get('prixAchat')) or 0) * (int(num(i.get(key_stock)) or 0)) for i in s), 2),
            'scellesMarche': round(sum((num(i.get('prixMarche')) or 0) * (int(num(i.get(key_stock)) or 0))
                                       for i in s if num(i.get('prixMarche')) is not None), 2),
            'scellesPrixManquants': sum(1 for i in s if num(i.get('prixMarche')) is None),
            'gradees': len(g),
            'gradeesInvesti': round(sum(num(i.get('prixAchat')) or 0 for i in g), 2),
            'gradeesMarche': round(sum(num(i.get('prixMarche')) or 0 for i in g if num(i.get('prixMarche')) is not None), 2),
            'gradeesPrixManquants': sum(1 for i in g if num(i.get('prixMarche')) is None),
        }

    before = totals(sealed_raw, graded_raw)
    after = totals(sealed, graded)
    if before != after:
        print('ATTENTION : les totaux ont changé pendant le nettoyage', before, after)
        sys.exit(1)

    manifest = {
        'format': 'poketracker-migration',
        'formatVersion': 1,
        'createdAt': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'source': {'file': os.path.basename(src), 'lastUpdated': exported_at},
        'controle': before,
        'images': image_report,
        'avertissements': warnings,
        'sealed': sealed,
        'graded': graded,
    }

    os.makedirs(out_dir, exist_ok=True)
    zip_path = os.path.join(out_dir, f'pack-migration-{price_date}.zip')
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_STORED) as z:
        z.writestr('manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2))
        for path, data in images.items():
            z.writestr(path, data)

    print(json.dumps(before, ensure_ascii=False, indent=2))
    print(f"Images copiées : {image_report['copiees']} — échecs : {len(image_report['echecs'])}")
    for e in image_report['echecs']:
        print('  ✗', e['nom'], '—', e['erreur'])
    print('Avertissements :')
    for w in warnings:
        print('  •', w)
    print(f'Pack : {zip_path} ({os.path.getsize(zip_path) / 1e6:.1f} Mo)')


if __name__ == '__main__':
    main()
