from collections import defaultdict, deque


def bfs(edges, start):
    graph = defaultdict(list)
    for u, v in edges:
        graph[u].append(v)
        graph[v].append(u)
    seen = {start}
    queue = deque([start])
    order = []
    while queue:
        node = queue.popleft()
        order.append(node)
        for nxt in graph[node]:
            if nxt not in seen:
                seen.add(nxt)
                queue.append(nxt)
    return order


def group_anagrams(words):
    groups = defaultdict(list)
    for w in words:
        groups["".join(sorted(w))].append(w)
    return groups


dist_to = {0: {1: 4, 2: 1}, 1: {3: 2}, 2: {3: 5}, 3: {}}
print(bfs([(0, 1), (0, 2), (1, 3), (2, 3)], 0))
print(group_anagrams(["eat", "tea", "tan", "ate", "nat", "bat"]))
