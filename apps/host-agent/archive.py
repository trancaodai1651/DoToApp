"""Build and extract gzip archives in a DotoApp storage workspace."""
import gzip
import os
import pathlib
import re
import shutil
import stat
import sys
import tarfile

MAX_BYTES = 192 * 1024 * 1024
MAX_ENTRIES = 4000
MAX_STREAM_BYTES = MAX_BYTES + 12 * 1024 * 1024


def valid(name):
    return (
        isinstance(name, str)
        and 0 < len(name) <= 220
        and name not in (".", "..")
        and not name.startswith(".dotoapp-")
        and not re.search(r"[\\/\x00-\x1f\x7f]", name)
    )


def pack(source, destination):
    pending = [(source, pathlib.PurePosixPath(source.name))]
    count = total = 0
    with tarfile.open(destination, "w:gz", compresslevel=4) as output:
        while pending:
            entry, name = pending.pop()
            if not valid(entry.name):
                continue
            info = entry.lstat()
            if not (stat.S_ISDIR(info.st_mode) or (stat.S_ISREG(info.st_mode) and info.st_nlink == 1)):
                continue
            count += 1
            total += info.st_size if stat.S_ISREG(info.st_mode) else 0
            if count + len(pending) > MAX_ENTRIES or total > MAX_BYTES:
                raise ValueError("archive bounds exceeded")
            item = output.gettarinfo(str(entry), name.as_posix())
            item.uid = item.gid = 0
            item.uname = item.gname = ""
            item.mode = 0o700 if item.isdir() else 0o600
            if item.isdir():
                output.addfile(item)
                for child in entry.iterdir():
                    if valid(child.name):
                        pending.append((child, name / child.name))
                    if count + len(pending) > MAX_ENTRIES:
                        raise ValueError("archive bounds exceeded")
            else:
                with entry.open("rb") as stream:
                    output.addfile(item, stream)


class BoundedReader:
    def __init__(self, stream):
        self.stream = stream
        self.size = 0

    def read(self, count):
        data = self.stream.read(min(count, MAX_STREAM_BYTES - self.size + 1))
        self.size += len(data)
        if self.size > MAX_STREAM_BYTES:
            raise ValueError("archive stream bounds exceeded")
        return data


def unpack(source, destination):
    count = total = 0
    with gzip.open(source, "rb") as stream, tarfile.open(fileobj=BoundedReader(stream), mode="r|") as container:
        for member in container:
            # Do not normalize away parent or absolute components.
            raw = member.name.removesuffix("/")
            names = raw.split("/")
            if len(names) > 24 or len(raw) > 1500 or not all(valid(name) for name in names):
                raise ValueError("invalid archive path")
            count += 1
            if count > MAX_ENTRIES or member.size < 0 or not (member.isdir() or member.isreg()):
                raise ValueError("invalid archive entry")
            total += member.size
            if total > MAX_BYTES:
                raise ValueError("archive expansion bounds exceeded")
            output = destination.joinpath(*names)
            if member.isdir():
                output.mkdir(mode=0o700, parents=True, exist_ok=True)
                continue
            output.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            stream = container.extractfile(member)
            if stream is None:
                raise ValueError("invalid archive data")
            with stream, output.open("xb") as file:
                shutil.copyfileobj(stream, file, 128 * 1024)


if __name__ == "__main__":
    os.umask(0o077)
    action, source, destination = sys.argv[1:]
    (pack if action == "archive" else unpack)(pathlib.Path(source), pathlib.Path(destination))
