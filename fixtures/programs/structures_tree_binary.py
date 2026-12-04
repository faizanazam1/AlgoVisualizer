class Node:
    def __init__(self, val, parent=None):
        self.val = val
        self.left = None
        self.right = None
        self.parent = parent


def insert(root, val):
    node = root
    while True:
        if val < node.val:
            if node.left is None:
                node.left = Node(val, node)
                return
            node = node.left
        else:
            if node.right is None:
                node.right = Node(val, node)
                return
            node = node.right


root = Node(5)
insert(root, 3)
insert(root, 8)
insert(root, 1)
insert(root, 4)
root.left.left.val = [1, 2]
