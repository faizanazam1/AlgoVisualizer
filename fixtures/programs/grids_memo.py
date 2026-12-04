def paths(r, c, memo):
    if r == 0 or c == 0:
        return 1
    if (r, c) not in memo:
        memo[(r, c)] = paths(r - 1, c, memo) + paths(r, c - 1, memo)
    return memo[(r, c)]


squares = {}
for i in range(3):
    squares[i] = i * i
print(paths(2, 2, {}), squares[2])
