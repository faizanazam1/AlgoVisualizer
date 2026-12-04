class Node:
    def __init__(self, val):
        self.val = val
        self.left = None
        self.right = None


def build():
    shared = Node(3)
    root = Node(1)
    root.left = Node(2)
    root.right = Node(4)
    root.left.left = shared
    root.right.left = shared
    return root


root = build()
print(root.left.left.val)
