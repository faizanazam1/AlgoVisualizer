f = lambda n: f(n - 1) + 1 if n else 0
try:
    x = f(5000)
except RecursionError:
    pass
y = 2
