# gallery: 16 | Fibonacci with lru_cache | Memoized recursion | Recursion
from functools import lru_cache


# A cache hit returns without running fib again, so a hit is not a call and does not appear in the recursion tree.
@lru_cache(maxsize=None)
def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)


print(fib(10))
