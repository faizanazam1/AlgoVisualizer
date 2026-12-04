graph = {0: [0, 1], 1: [2], 2: [3], 3: [0]}


def visit():
    for node in graph:
        for nxt in graph[node]:
            print(node, nxt)


visit()
