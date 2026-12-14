#!/usr/bin/env python3
"""
Validate a Kavita username/password against Kavita's SQLite DB.
Supports ASP.NET Core Identity password hash v2/v3 (PBKDF2).
Usage:
  python3 auth_kavita.py /path/to/kavita.db username password
Exits 0 and prints JSON on success, exits 1 on failure.
"""
import base64
import hashlib
import hmac
import json
import os
import shutil
import sqlite3
import sys
import tempfile


def verify_identity_v3(decoded: bytes, password: str) -> bool:
    # Format: 0x01 | prf(4, big endian) | iterCount(4, big endian) | saltLen(4, big endian) | salt | subkey
    if len(decoded) < 13 or decoded[0] != 0x01:
        return False
    prf = int.from_bytes(decoded[1:5], "big")
    iter_count = int.from_bytes(decoded[5:9], "big")
    salt_len = int.from_bytes(decoded[9:13], "big")
    if prf == 0:  # HMACSHA1
        algo = "sha1"
    elif prf == 1:  # HMACSHA256
        algo = "sha256"
    elif prf == 2:  # HMACSHA512
        algo = "sha512"
    else:
        return False
    salt = decoded[13:13 + salt_len]
    subkey = decoded[13 + salt_len:]
    if not salt or not subkey:
        return False
    dk = hashlib.pbkdf2_hmac(algo, password.encode("utf-8"), salt, iter_count, dklen=len(subkey))
    return hmac.compare_digest(dk, subkey)


def verify_identity_v2(decoded: bytes, password: str) -> bool:
    # Format: 0x00 | salt(16) | subkey(32) using PBKDF2-HMAC-SHA1, 1000 iterations
    if len(decoded) != 49 or decoded[0] != 0x00:
        return False
    salt = decoded[1:17]
    subkey = decoded[17:]
    dk = hashlib.pbkdf2_hmac("sha1", password.encode("utf-8"), salt, 1000, dklen=32)
    return hmac.compare_digest(dk, subkey)


def verify_password_hash(stored: str, password: str) -> bool:
    if not stored:
        return False
    # ASP.NET Identity hashes are base64.
    # Some systems may prefix; handle plain base64.
    try:
        decoded = base64.b64decode(stored)
    except Exception:
        return False
    if len(decoded) > 0 and decoded[0] == 0x01:
        return verify_identity_v3(decoded, password)
    if len(decoded) > 0 and decoded[0] == 0x00:
        return verify_identity_v2(decoded, password)
    # Fallback: try v3 parse even without marker (unlikely)
    return False


def find_user(conn, username: str):
    cur = conn.cursor()
    # Kavita has used different schemas across versions. Try common ones.
    queries = [
        # ASP.NET Identity default
        ("SELECT Id, UserName, PasswordHash FROM AspNetUsers WHERE NormalizedUserName = ? OR UserName = ?",),
        # Kavita custom Users table (older/newer variants)
        ("SELECT Id, UserName, PasswordHash FROM Users WHERE NormalizedUserName = ? OR UserName = ?",),
        ("SELECT Id, Username, PasswordHash FROM User WHERE NormalizedUserName = ? OR Username = ?",),
    ]
    norm = username.upper()
    for (q,) in queries:
        try:
            cur.execute(q, (norm, username))
            row = cur.fetchone()
            if row:
                return {"id": row[0], "username": row[1], "password_hash": row[2]}
        except Exception:
            continue

    # Fallback: discover table with PasswordHash column
    try:
        cur.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = [r[0] for r in cur.fetchall()]
        for t in tables:
            try:
                cur.execute(f"PRAGMA table_info('{t}')")
                cols = [c[1] for c in cur.fetchall()]
                if "PasswordHash" in cols and ("UserName" in cols or "Username" in cols):
                    uname_col = "UserName" if "UserName" in cols else "Username"
                    norm_col = "NormalizedUserName" if "NormalizedUserName" in cols else uname_col
                    cur.execute(
                        f"SELECT Id, {uname_col}, PasswordHash FROM '{t}' WHERE {norm_col} = ? OR {uname_col} = ? LIMIT 1",
                        (norm, username),
                    )
                    row = cur.fetchone()
                    if row:
                        return {"id": row[0], "username": row[1], "password_hash": row[2]}
            except Exception:
                continue
    except Exception:
        pass
    return None


def open_db(db_path):
    """Open a private writable copy of the Kavita DB.

    The config volume is mounted read-only and Kavita keeps the DB in WAL
    mode, so SQLite cannot even read it in place (it needs to create the
    -shm/-wal files). Copy the DB (plus WAL/SHM when present) to a temp dir
    and open that instead. Returns (connection, temp_dir).
    """
    try:
        tmp = tempfile.mkdtemp(prefix="kavita-auth-")
        dst = os.path.join(tmp, "kavita.db")
        for suffix in ("", "-wal", "-shm"):
            src = db_path + suffix
            if os.path.exists(src):
                shutil.copy2(src, dst + suffix)
        return sqlite3.connect(dst), tmp
    except Exception:
        return sqlite3.connect(f"file:{db_path}?mode=ro", uri=True), None


def main():
    if len(sys.argv) != 4:
        print(json.dumps({"ok": False, "error": "usage"}))
        sys.exit(1)
    db_path, username, password = sys.argv[1], sys.argv[2], sys.argv[3]
    if not os.path.exists(db_path):
        print(json.dumps({"ok": False, "error": "db_not_found"}))
        sys.exit(1)
    try:
        conn, tmp = open_db(db_path)
    except Exception as e:
        print(json.dumps({"ok": False, "error": f"db_open:{e}"}))
        sys.exit(1)
    try:
        user = find_user(conn, username)
        if not user or not user.get("password_hash"):
            print(json.dumps({"ok": False, "error": "invalid_credentials"}))
            sys.exit(1)
        if verify_password_hash(user["password_hash"], password):
            print(json.dumps({"ok": True, "user": {"id": user["id"], "username": user["username"]}}))
            sys.exit(0)
        print(json.dumps({"ok": False, "error": "invalid_credentials"}))
        sys.exit(1)
    finally:
        conn.close()
        if tmp:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
