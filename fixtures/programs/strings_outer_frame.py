def walk(s, n):
    if n == 0:
        return 0
    i = 0
    first = s[i]
    return walk(s[1:], n - 1) + 1


print(walk("abc", 2))
