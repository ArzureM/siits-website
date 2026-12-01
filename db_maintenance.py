"""Create consistent, private SQLite copies for backup and staged restoration."""
import argparse
from contextlib import closing
import os
from pathlib import Path
import sqlite3
import tempfile


REQUIRED_TABLES = {'entries', 'poster_files', 'submission_keys'}


def copy_database(source, destination):
    source = Path(source).resolve(strict=True)
    destination = Path(destination).absolute()
    if destination.exists() or destination.is_symlink():
        raise FileExistsError('Destination already exists. Use a new filename.')
    fd, temporary = tempfile.mkstemp(prefix='.siits-copy-', dir=destination.parent)
    os.close(fd)
    try:
        with closing(sqlite3.connect(source.as_uri() + '?mode=ro', uri=True, timeout=5)) as source_db, \
                closing(sqlite3.connect(temporary)) as copy:
            source_db.backup(copy, pages=128)
            if copy.execute('PRAGMA quick_check').fetchall() != [('ok',)]:
                raise ValueError('The SQLite copy did not pass its integrity check.')
            tables = {row[0] for row in copy.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if not REQUIRED_TABLES <= tables:
                raise ValueError('The copy is missing the required SIITS tables.')
        with open(temporary, 'r+b') as snapshot:
            os.fsync(snapshot.fileno())
        # Publish atomically without overwriting an existing file, including a live database.
        os.link(temporary, destination)
    finally:
        os.unlink(temporary)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('operation', choices=('backup', 'restore'))
    parser.add_argument('source')
    parser.add_argument('destination')
    args = parser.parse_args()
    try:
        copy_database(args.source, args.destination)
    except (OSError, sqlite3.Error, ValueError) as error:
        parser.exit(1, f'{args.operation} failed: {error}\n')
    print(f'{args.operation} complete. SQLite integrity and SIITS tables verified.')


if __name__ == '__main__':
    main()
