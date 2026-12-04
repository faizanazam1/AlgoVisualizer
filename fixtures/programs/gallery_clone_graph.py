# gallery: 19 | Clone Graph | Node graph | Graphs
# Watch clone: each original node gets one copy, and the copies' neighbours point at copies, never at the originals.
from collections import deque


class Node:
    def __init__(self, val=0, neighbors=None):
        self.val = val
        self.neighbors = neighbors if neighbors is not None else []


def clone_graph(node):
    clones = {node: Node(node.val)}
    queue = deque([node])
    while queue:
        cur = queue.popleft()
        for nb in cur.neighbors:
            if nb not in clones:
                clones[nb] = Node(nb.val)
                queue.append(nb)
            clones[cur].neighbors.append(clones[nb])
    return clones[node]


a = Node(1)
b = Node(2)
c = Node(3)
d = Node(4)
a.neighbors = [b, d]
b.neighbors = [a, c]
c.neighbors = [b, d]
d.neighbors = [a, c]
clone = clone_graph(a)
print(clone.val, clone.neighbors[0].val, clone.neighbors[1].val)
