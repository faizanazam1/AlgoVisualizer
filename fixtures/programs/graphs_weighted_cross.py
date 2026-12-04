graph = {0: {1: 4, 2: 7}, 1: {3: 2, 2: 5}, 2: {3: 1}, 3: {0: 9}}


def total_weight():
    total = 0
    for node in graph:
        for nxt in graph[node]:
            total += graph[node][nxt]
    return total


print(total_weight())
