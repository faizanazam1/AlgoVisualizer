from collections import deque


def flood(grid, start):
    queue = deque([start])  # viz: queue as overlay
    seen = {start}  # viz: seen as set
    while queue:
        r, c = queue.popleft()
        for nr, nc in ((r + 1, c), (r, c + 1)):
            if nr < len(grid) and nc < len(grid[0]) and grid[nr][nc] == 1 and (nr, nc) not in seen:
                seen.add((nr, nc))
                queue.append((nr, nc))
    return len(seen)


print(flood([[1, 1], [0, 1]], (0, 0)))
