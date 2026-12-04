graph = {
    0: [1, 2],
    1: [3],
    2: [3],
    3: [],
}


def bfs(start):
    seen = [start]
    queue = [start]
    while queue:
        node = queue.pop(0)
        for nxt in graph[node]:
            if nxt not in seen:
                seen.append(nxt)
                queue.append(nxt)
    return seen


print(bfs(0))
