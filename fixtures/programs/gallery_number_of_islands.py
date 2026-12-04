# gallery: 15 | Number of Islands | Grid visited overlay | DP & grids
def dfs(grid, r, c, visited):
    if r < 0 or c < 0 or r >= len(grid) or c >= len(grid[0]):
        return
    if (r, c) in visited or grid[r][c] != "1":
        return
    visited.add((r, c))
    dfs(grid, r + 1, c, visited)
    dfs(grid, r - 1, c, visited)
    dfs(grid, r, c + 1, visited)
    dfs(grid, r, c - 1, visited)


def num_islands(grid):
    visited = set()
    count = 0
    for r in range(len(grid)):
        for c in range(len(grid[0])):
            if grid[r][c] == "1" and (r, c) not in visited:
                count += 1
                dfs(grid, r, c, visited)
    return count


print(num_islands([["1", "1", "0"], ["0", "1", "0"], ["0", "0", "1"]]))
