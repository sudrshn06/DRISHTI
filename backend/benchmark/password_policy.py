"""Run from backend with python -m benchmark.password_policy. Synthetic input only."""
from secrets import token_urlsafe
from statistics import median
from time import perf_counter

from app.core.security import hash_password, password_needs_rehash, verify_password


def benchmark():
    hashes, checks = [], []
    for _ in range(10):
        sample = token_urlsafe(32)
        start = perf_counter()
        encoded = hash_password(sample)
        middle = perf_counter()
        verified = verify_password(sample, encoded)
        finish = perf_counter()
        if not verified or password_needs_rehash(encoded):
            raise RuntimeError("Password policy self-check failed")
        hashes.append((middle - start) * 1000)
        checks.append((finish - middle) * 1000)
    for operation, timings in (("hash", hashes), ("verify", checks)):
        print(f"{operation} n=10 median_ms={median(timings):.1f} max_ms={max(timings):.1f}")


if __name__ == "__main__":
    benchmark()
