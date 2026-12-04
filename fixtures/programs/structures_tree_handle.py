class Node:
    def __init__(self, val):
        self.val = val
        self.left = None
        self.right = None


class BST:
    def __init__(self):
        self.root = None
        self.size = 0

    def add(self, val):
        self.size += 1
        if self.root is None:
            self.root = Node(val)
            return
        node = self.root
        while True:
            if val < node.val:
                if node.left is None:
                    node.left = Node(val)
                    return
                node = node.left
            else:
                if node.right is None:
                    node.right = Node(val)
                    return
                node = node.right


tree = BST()
tree.add(4)
tree.add(2)
tree.add(6)
