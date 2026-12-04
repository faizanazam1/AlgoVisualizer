def unique_paths(m, n):
    dp = []
    for i in range(m):
        dp.append([1] * n)
        for j in range(1, n):
            if i > 0:
                dp[i][j] = dp[i - 1][j] + dp[i][j - 1]
    return dp[m - 1][n - 1]


print(unique_paths(2, 3))
