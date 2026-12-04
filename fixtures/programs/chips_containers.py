# Chips: nodes held by containers and records (ticket 17).
from collections import deque


class TreeNode:
    def __init__(self, val):
        self.val = val
        self.left = None
        self.right = None


class Link:
    def __init__(self, val):
        self.val = val
        self.next = None


class Cursor:
    def __init__(self, node):
        self.node = node
        self.moves = 0


root = TreeNode(1)
root.left = TreeNode(2)
root.right = TreeNode(3)

stack = [root]
stack.append(root.left)
top = stack.pop()

queue = deque([(root, 0)])
queue.append((root.right, 1))
item, depth = queue.popleft()

seen = {root.left}
seen.add(root.right)
by_val = {3: root.right}

nodes = [root.left, root.right]

head = Link(7)
head.next = Link(8)
cursor = Cursor(head)
cursor.moves = 1
print(top.val, item.val, depth, len(seen), by_val[3].val, nodes[0].val, cursor.node.val)
