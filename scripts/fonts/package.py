#!/usr/bin/env python3
"""Maintainer-only packaging of pinned, unchanged original fonts and notices."""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path
import tarfile
import urllib.request
import zipfile

CATALOG = Path(__file__).resolve().parents[2] / 'cli/crates/zellij-core/assets/font-catalog.json'


def verify(data, record):
    if len(data) != record['bytes'] or hashlib.sha256(data).hexdigest() != record['sha256']:
        raise ValueError('Font source/package checksum or size mismatch')


def pack(family, upstream):
    verify(upstream, family['upstream'])
    result = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(upstream)) as original:
        with gzip.GzipFile(fileobj=result, mode='wb', filename='', mtime=0, compresslevel=9) as compressed:
            with tarfile.open(fileobj=compressed, mode='w', format=tarfile.PAX_FORMAT) as archive:
                for record in sorted(family['files'], key=lambda r: r['name']):
                    data = original.read(record['member'])
                    verify(data, record)
                    info = tarfile.TarInfo(f"{family['id']}/{record['name']}")
                    info.size = len(data)
                    info.mode = 0o644
                    info.mtime = 0
                    archive.addfile(info, io.BytesIO(data))
    data = result.getvalue()
    verify(data, family)
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sources', type=Path, required=True, help='Cache of original upstream ZIPs')
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--offline', action='store_true')
    parser.add_argument('--assets', type=Path, help='Optional original-file directory for native/PDF qualification')
    args = parser.parse_args()
    catalog = json.loads(CATALOG.read_text())
    args.sources.mkdir(parents=True, exist_ok=True)
    args.out.mkdir(parents=True, exist_ok=True)
    for family in catalog['families']:
        source = args.sources / (family['id'] + '.zip')
        if not source.exists():
            if args.offline:
                raise ValueError(f'Missing original archive: {source.name}')
            with urllib.request.urlopen(family['upstream']['url'], timeout=120) as response:
                data = response.read(family['upstream']['bytes'] + 1)
            verify(data, family['upstream'])
            source.write_bytes(data)
        data = pack(family, source.read_bytes())
        destination = args.out / family['archive']
        if destination.exists() and destination.read_bytes() != data:
            raise ValueError(f'Refusing different existing bytes: {destination.name}')
        destination.write_bytes(data)
        if args.assets:
            with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
                for record in family['files']:
                    original = archive.extractfile(f"{family['id']}/{record['name']}").read()
                    verify(original, record)
                    target = args.assets / family['id'] / record['name']
                    target.parent.mkdir(parents=True, exist_ok=True)
                    if target.exists() and target.read_bytes() != original:
                        raise ValueError(f'Refusing different existing font: {target.name}')
                    target.write_bytes(original)
        (args.out / (family['archive'] + '.sha256')).write_text(f"{family['sha256']}  {family['archive']}\n")
        print(f"{family['archive']}: {len(data)} bytes, original names and license retained")


if __name__ == '__main__':
    main()
