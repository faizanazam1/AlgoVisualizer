# gallery: 14 | Climbing Stairs | One-dimensional DP | DP & grids
def climb_stairs(n):
    ways = [0] * (n + 1)
    ways[0] = 1
    ways[1] = 1
    for i in range(2, n + 1):
        ways[i] = ways[i - 1] + ways[i - 2]
    return ways[n]


print(climb_stairs(5))
