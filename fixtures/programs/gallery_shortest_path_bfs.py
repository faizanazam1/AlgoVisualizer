# gallery: 17 | Shortest Path in an Unweighted Graph | BFS on an adjacency dict | Graphs
# Watch the queue: BFS visits the vertices in rings, so dist holds the fewest edges from the start to each one.
from collections import defaultdict, deque


def shortest_path(edges, start, target):
    graph = defaultdict(list)
    for u, v in edges:
        graph[u].append(v)
        graph[v].append(u)
    dist = {start: 0}
    queue = deque([start])
    while queue:
        node = queue.popleft()
        for nxt in graph[node]:
            if nxt not in dist:
                dist[nxt] = dist[node] + 1
                queue.append(nxt)
    return dist.get(target, -1)


edges = [(0, 1), (0, 2), (1, 3), (2, 4), (3, 5), (4, 5)]
print(shortest_path(edges, 0, 5))
