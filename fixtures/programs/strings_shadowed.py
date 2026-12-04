def walk(s, n):
    if n == 0:
        return 0
    i = 0
    if n == 2:
        first = s[i]
    return walk(n - 1, n - 1) + 1


print(walk("abc", 2))
