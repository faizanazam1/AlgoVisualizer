from collections import deque

grid = [
    [0, 0, 1],
    [1, 0, 0],
    [0, 0, 0],
]
dist = [
    [-1, -1, -1],
    [-1, -1, -1],
    [-1, -1, -1],
]


def bfs(start):
    queue = deque([start])
    visited = {start}
    dist[start[0]][start[1]] = 0
    while queue:
        r, c = queue.popleft()
        for nr, nc in ((r + 1, c), (r, c + 1), (r - 1, c), (r, c - 1)):
            if 0 <= nr < len(grid) and 0 <= nc < len(grid[0]) and grid[nr][nc] == 0 and (nr, nc) not in visited:
                visited.add((nr, nc))
                dist[nr][nc] = dist[r][c] + 1
                queue.append((nr, nc))
    return dist[2][2]


print(bfs((0, 0)))
